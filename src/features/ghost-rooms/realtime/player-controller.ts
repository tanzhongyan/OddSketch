import type { UserId } from "@repo/shared/contract";
import { electHost } from "../lib/election";
import { type FuseTimer, fuseMs } from "../lib/fuse";
import { createGraceTracker, GRACE_MS } from "../lib/grace";
import { applyEvent, type MarkedGuess, markGuesses, validateTurnStart } from "../lib/match-state";
import { filterText, prepareChat } from "../lib/profanity";
import { shouldLeaveFullRoom } from "../lib/slots";
import { parseSyncStrokes } from "../lib/sync-strokes";
import { createRateGate, createReceiveGate, GATES } from "../lib/throttle";
import type {
  AnswerMsg,
  ChatMsg,
  GuessesMsg,
  MatchEndMsg,
  MatchState,
  RoomPresence,
  StrokeMsg,
  SyncReplyMsg,
  TurnResultMsg,
  TurnStartMsg,
} from "../schemas/messages";
import type { Clock } from "./clock";
import type { RoomChannel } from "./room-channel";

export interface StrokeReceiver {
  apply(op: unknown): "applied" | "gap" | "stale" | "rejected";
  reset(strokes: unknown, nextSeq: number): void;
}

export type PlayerEvent =
  | { type: "state"; state: MatchState | null }
  | { type: "presence"; presence: Record<UserId, RoomPresence>; hostId: UserId | null }
  | { type: "chat"; id: string; handle: string; text: string }
  | { type: "guesses"; top: MarkedGuess[] }
  | { type: "turn_result"; msg: TurnResultMsg }
  | { type: "match_end"; msg: MatchEndMsg }
  | { type: "toast"; key: "host_changed" }
  | { type: "room_full" }
  | { type: "became_host" }
  | { type: "player_out"; id: UserId }
  | { type: "sync_applied" }
  | { type: "dropped"; count: number };

export interface PlayerControllerDeps {
  channel: RoomChannel;
  selfId: UserId;
  clock: Clock;
  receiver: StrokeReceiver;
  fuse: FuseTimer;
  emit: (e: PlayerEvent) => void;
}

export interface PlayerController {
  state(): MatchState | null;
  hostId(): UserId | null;
  turnStartedAt(turnId: string): number | null;
  noteDropped(): void;
  sendChat(text: string, handle: string): boolean;
  requestSync(): void;
  setPresenceMeta(meta: RoomPresence): void;
  resolveHostFromPresence(): void;
  dispose(): void;
}

export function createPlayerController(deps: PlayerControllerDeps): PlayerController {
  let currentState: MatchState | null = null;
  let currentHostId: UserId | null = null;
  let currentPresence: Record<UserId, RoomPresence> = {};
  let pendingRequestId: string | null = null;
  let droppedCount = 0;
  let initialSyncAttempted = false;
  let turnStart: { turnId: string; at: number } | null = null;

  const graceTracker = createGraceTracker(deps.clock.now);
  const chatSendRateGate = createRateGate(GATES.chat, deps.clock.now);
  const chatReceiveGate = createReceiveGate(GATES.chatReceive, deps.clock.now);
  const syncRateGate = createRateGate(GATES.syncRequest, deps.clock.now);
  const pendingGraceTimers: (() => void)[] = [];

  function drop(): void {
    droppedCount++;
    deps.emit({ type: "dropped", count: droppedCount });
  }

  function resolveHostFromPresence(): void {
    if (currentHostId !== null && currentPresence[currentHostId]) {
      return;
    }
    let candidate: UserId | null = null;
    for (const [id, meta] of Object.entries(currentPresence)) {
      if (meta?.host) {
        candidate = id as UserId;
        break;
      }
    }
    if (!candidate) {
      candidate = electHost(currentPresence);
    }
    currentHostId = candidate;
  }

  function checkExpiredGrace(): void {
    const expired = graceTracker.expired();
    for (const id of expired) {
      deps.emit({ type: "player_out", id });
      if (currentState?.players[id]) {
        const player = currentState.players[id];
        if (player && !player.out) {
          currentState = {
            ...currentState,
            players: {
              ...currentState.players,
              [id]: {
                ...player,
                out: true,
                outReason: "left",
              },
            },
          };
          deps.emit({ type: "state", state: currentState });
        }
      }
    }
  }

  function requestSync(): void {
    if (syncRateGate.tryPass()) {
      const requestId = crypto.randomUUID();
      pendingRequestId = requestId;
      deps.channel.send("sync_request", {
        matchId: currentState?.matchId ?? null,
        requestId,
      });
    }
  }

  function handlePresence(newPresence: Record<UserId, RoomPresence>): void {
    const prevPresence = currentPresence;
    currentPresence = newPresence;

    const previousHost = currentHostId;

    if (previousHost !== null && !newPresence[previousHost]) {
      const elected = electHost(newPresence);
      currentHostId = elected;
      deps.emit({ type: "toast", key: "host_changed" });
      if (elected === deps.selfId) {
        deps.emit({ type: "became_host" });
      }
    } else if (currentHostId === null) {
      resolveHostFromPresence();
    }

    const hostSettings = currentHostId ? newPresence[currentHostId]?.host?.settings : undefined;
    const maxPlayers = hostSettings?.maxPlayers ?? currentState?.settings.maxPlayers ?? 8;
    if (shouldLeaveFullRoom(newPresence, deps.selfId, maxPlayers)) {
      deps.emit({ type: "room_full" });
    }

    for (const id of Object.keys(prevPresence) as UserId[]) {
      if (!newPresence[id]) {
        graceTracker.left(id);
        const cancel = deps.clock.setTimeout(() => {
          checkExpiredGrace();
        }, GRACE_MS);
        pendingGraceTimers.push(cancel);
      }
    }

    for (const id of Object.keys(newPresence) as UserId[]) {
      if (!prevPresence[id]) {
        graceTracker.returned(id);
      }
    }

    deps.emit({ type: "presence", presence: newPresence, hostId: currentHostId });

    if (currentState === null && !initialSyncAttempted) {
      const hostMeta = currentHostId ? newPresence[currentHostId]?.host : undefined;
      if (hostMeta?.phase === "playing") {
        initialSyncAttempted = true;
        requestSync();
      }
    }
  }

  function hostEventOk(
    msg: { from: UserId; matchId: string | null; turnId?: string },
    opts: { checkTurn: boolean },
  ): boolean {
    if (currentState === null) {
      drop();
      return false;
    }
    if (currentHostId !== null && msg.from !== currentHostId) {
      drop();
      return false;
    }
    if (msg.matchId !== currentState.matchId) {
      drop();
      return false;
    }
    if (opts.checkTurn && msg.turnId !== currentState.turnId) {
      drop();
      return false;
    }
    return true;
  }

  function holderEventOk(msg: { from: UserId; matchId: string | null; turnId: string }): boolean {
    if (
      currentState === null ||
      msg.matchId !== currentState.matchId ||
      msg.from !== currentState.holderId ||
      msg.turnId !== currentState.turnId
    ) {
      drop();
      return false;
    }
    return true;
  }

  function handleTurnStart(msg: TurnStartMsg): void {
    if (currentHostId !== null && msg.from !== currentHostId) {
      drop();
      return;
    }

    if (currentState !== null) {
      const isNewMatch = msg.reason === "start" || msg.matchId !== currentState.matchId;
      if (isNewMatch) {
        if (msg.snapshot.hostId !== msg.from) {
          drop();
          return;
        }
      } else {
        if (!validateTurnStart(currentState, msg)) {
          drop();
          return;
        }
      }
    } else {
      if (msg.snapshot.hostId !== msg.from) {
        drop();
        return;
      }
    }

    currentHostId = msg.snapshot.hostId;
    currentState = applyEvent(currentState, { type: "turn_start", msg });
    deps.receiver.reset([], 0);
    turnStart = { turnId: msg.turnId, at: deps.clock.now() };
    deps.fuse.start(msg.fuseMs);
    deps.emit({ type: "state", state: currentState });
  }

  function handleTurnResult(msg: TurnResultMsg): void {
    if (!hostEventOk(msg, { checkTurn: true })) {
      return;
    }

    currentState = applyEvent(currentState, { type: "turn_result", msg });
    deps.fuse.stop();
    deps.emit({ type: "turn_result", msg });
    deps.emit({ type: "state", state: currentState });
  }

  function handleMatchEnd(msg: MatchEndMsg): void {
    if (!hostEventOk(msg, { checkTurn: false })) {
      return;
    }

    currentState = applyEvent(currentState, { type: "match_end", msg });
    deps.fuse.stop();
    deps.emit({ type: "match_end", msg });
    deps.emit({ type: "state", state: currentState });
  }

  function handleStroke(msg: StrokeMsg): void {
    if (!holderEventOk(msg)) {
      return;
    }

    const res = deps.receiver.apply(msg.op);
    if (res === "gap") {
      requestSync();
    }
  }

  function handleGuesses(msg: GuessesMsg): void {
    if (!holderEventOk(msg) || currentState === null) {
      return;
    }

    const marked = markGuesses(msg.top, currentState);
    deps.emit({ type: "guesses", top: marked });
  }

  function handleAnswer(msg: AnswerMsg): void {
    holderEventOk(msg);
  }

  function handleChat(msg: ChatMsg): void {
    if (!chatReceiveGate.accept(msg.from as UserId)) {
      drop();
      return;
    }

    const text = filterText(msg.text);
    deps.emit({ type: "chat", id: msg.id, handle: msg.handle, text });
  }

  function handleSyncReply(msg: SyncReplyMsg): void {
    if (pendingRequestId === null || msg.requestId !== pendingRequestId) {
      drop();
      return;
    }

    const syncStrokes = parseSyncStrokes(msg.strokes);
    if (syncStrokes === null) {
      drop();
      return;
    }

    pendingRequestId = null;
    deps.receiver.reset(syncStrokes.strokes, syncStrokes.nextSeq);
    currentState = msg.state;
    currentHostId = msg.state.hostId;
    const totalMs = fuseMs(currentState.settings, currentState.lap);
    deps.fuse.start(totalMs, msg.fuseElapsedMs);
    deps.emit({ type: "state", state: currentState });
    deps.emit({ type: "sync_applied" });
  }

  function sendChat(text: string, handle: string): boolean {
    if (!chatSendRateGate.tryPass()) {
      return false;
    }
    const prepared = prepareChat(text);
    if (prepared === null) {
      return false;
    }
    const id = crypto.randomUUID();
    deps.channel.send("chat", {
      matchId: currentState?.matchId ?? null,
      id,
      handle,
      text: prepared,
    });
    return true;
  }

  function setPresenceMeta(meta: RoomPresence): void {
    deps.channel.track(meta);
  }

  function dispose(): void {
    for (const cancel of pendingGraceTimers) {
      cancel();
    }
    pendingGraceTimers.length = 0;
    deps.fuse.stop();
  }

  deps.channel.onPresence(handlePresence);
  deps.channel.on("turn_start", handleTurnStart);
  deps.channel.on("turn_result", handleTurnResult);
  deps.channel.on("match_end", handleMatchEnd);
  deps.channel.on("stroke", handleStroke);
  deps.channel.on("guesses", handleGuesses);
  deps.channel.on("answer", handleAnswer);
  deps.channel.on("chat", handleChat);
  deps.channel.on("sync_reply", handleSyncReply);

  return {
    state(): MatchState | null {
      return currentState;
    },
    hostId(): UserId | null {
      return currentHostId;
    },
    turnStartedAt(turnId: string): number | null {
      return turnStart?.turnId === turnId ? turnStart.at : null;
    },
    noteDropped: drop,
    sendChat,
    requestSync,
    setPresenceMeta,
    resolveHostFromPresence,
    dispose,
  };
}
