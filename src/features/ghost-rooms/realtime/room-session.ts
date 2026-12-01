import {
  defaultSettings,
  type RoomCode,
  type RoomSettings,
  type UserId,
} from "@repo/shared/contract";
import type { CanvasOp } from "~/features/canvas-engine";
import { buildRoomCard } from "../lib/card";
import { createFuseTimer, fuseMs } from "../lib/fuse";
import { type MarkedGuess, markGuesses } from "../lib/match-state";
import { filterText, prepareChat } from "../lib/profanity";
import { type StartBlocker, startBlocker } from "../lib/start-rules";
import type { RoomTheme } from "../lib/themes";
import { GATES } from "../lib/throttle";
import type {
  Guess,
  MatchEndMsg,
  MatchState,
  RoomPresence,
  TurnResultMsg,
} from "../schemas/messages";
import type { ChannelLike } from "./channel";
import type { Clock } from "./clock";
import { createDrawerController, type DrawerDeps } from "./drawer-controller";
import { createHostController, type HostDeps } from "./host-controller";
import { createLobbyPublisher } from "./lobby-channel";
import {
  createPlayerController,
  type PlayerController,
  type StrokeReceiver,
} from "./player-controller";
import { createRoomChannel, type RoomChannel } from "./room-channel";

export type RoomStatus = "connecting" | "lobby" | "playing" | "results" | "error" | "full";

export interface ChatLine {
  id: string;
  handle: string;
  text: string;
}

export interface RoomView {
  status: RoomStatus;
  error: string | null;
  code: RoomCode;
  selfId: UserId;
  hostId: UserId | null;
  isHost: boolean;
  isHolder: boolean;
  isSpectator: boolean;
  presence: Record<UserId, RoomPresence>;
  settings: RoomSettings | null;
  match: MatchState | null;
  guesses: MarkedGuess[];
  lastResult: TurnResultMsg | null;
  end: MatchEndMsg | null;
  credited: Record<UserId, number> | null;
  chat: ChatLine[];
  toasts: { id: number; key: "host_changed" }[];
  startBlocker: StartBlocker | null;
  chatReadyInMs: number;
  droppedCount: number;
}

export interface RoomSessionDeps {
  code: RoomCode;
  selfId: UserId;
  handle: string;
  character: string;
  roomChannel: ChannelLike;
  lobbyChannel: ChannelLike | null;
  clock: Clock;
  random: () => number;
  newId: () => string;
  themes: readonly RoomTheme[];
  receiver: StrokeReceiver;
  recognize: () => Promise<Guess[]>;
  getDrawing: DrawerDeps["getDrawing"];
  getRarity: HostDeps["getRarity"];
  recordMatch: HostDeps["recordMatch"];
}

export interface RoomSession {
  subscribe(listener: () => void): () => void;
  getSnapshot(): RoomView;
  fuseRemainingMs(): number;
  tick(): void;
  actions: {
    setReady(ready: boolean): void;
    updateSettings(patch: Partial<RoomSettings>): void;
    start(): void;
    sendChat(text: string): boolean;
    onDrawOp(op: CanvasOp): void;
    rematch(): void;
    leave(): void;
  };
  dispose(): void;
}

export function acquireSession(
  map: Map<RoomCode, { session: RoomSession; users: number }>,
  code: RoomCode,
  make: () => RoomSession,
): { session: RoomSession; release(): void } {
  let entry = map.get(code);
  if (!entry) {
    entry = { session: make(), users: 0 };
    map.set(code, entry);
  }
  entry.users += 1;
  let released = false;
  const target = entry;

  return {
    session: target.session,
    release(): void {
      if (released) return;
      released = true;
      target.users -= 1;
      if (target.users <= 0) {
        map.delete(code);
        target.session.dispose();
      }
    },
  };
}

export function createRoomSession(deps: RoomSessionDeps): RoomSession {
  let player: PlayerController | null = null;
  const roomChannel = createRoomChannel(deps.roomChannel, {
    selfId: deps.selfId,
    onDrop: () => player?.noteDropped(),
  });
  const fuse = createFuseTimer(deps.clock.now);
  const selfJoinedAt = deps.clock.now();
  const listeners = new Set<() => void>();

  let disposed = false;
  let subscribed = false;
  let status: RoomStatus = "connecting";
  let error: string | null = null;
  let hostId: UserId | null = null;
  let presence: Record<UserId, RoomPresence> = {};
  let match: MatchState | null = null;
  let rawGuesses: Guess[] = [];
  let guesses: MarkedGuess[] = [];
  let lastResult: TurnResultMsg | null = null;
  let end: MatchEndMsg | null = null;
  let credited: Record<UserId, number> | null = null;
  let chat: ChatLine[] = [];
  let toasts: { id: number; key: "host_changed" }[] = [];
  let nextToastId = 1;
  let droppedCount = 0;
  let lastChatSentAt: number | null = null;

  let selfReady = false;
  let hostSettings: RoomSettings = defaultSettings();
  let hostPhase: "lobby" | "playing" | "results" = "lobby";
  let hostMatchId: string | null = null;
  let hostCredited: Record<UserId, number> | undefined;
  let activeHostTurnId: string | null = null;
  let hostTurnStart: { turnId: string; at: number } | null = null;

  const knownJoinedAt: Record<UserId, number> = { [deps.selfId]: selfJoinedAt };

  let lobbyPublisher: ReturnType<typeof createLobbyPublisher> | null = null;
  let lobbySubscribed = false;

  function computeChatReadyInMs(): number {
    if (lastChatSentAt === null) return 0;
    return Math.max(0, GATES.chat - (deps.clock.now() - lastChatSentAt));
  }

  function currentSettings(): RoomSettings | null {
    if (hostId === deps.selfId) return hostSettings;
    const hostSettingsFromPresence = hostId !== null ? presence[hostId]?.host?.settings : undefined;
    if (hostSettingsFromPresence) {
      return hostSettingsFromPresence;
    }
    return match ? match.settings : null;
  }

  function computeStatus(): RoomStatus {
    if (status === "error" || status === "full") return status;
    if (!subscribed && status === "connecting") return "connecting";
    if (match !== null) {
      return match.phase === "ended" ? "results" : "playing";
    }
    const hostMeta = hostId ? presence[hostId]?.host : undefined;
    if (hostMeta?.phase === "results") return "results";
    if (hostMeta?.phase === "playing") return "playing";
    return "lobby";
  }

  function buildSnapshot(): RoomView {
    const resolvedStatus = computeStatus();
    const resolvedSettings = currentSettings();
    const isHost = hostId === deps.selfId;
    const isHolder = match !== null && match.phase === "playing" && match.holderId === deps.selfId;
    const selfPlayer = match?.players[deps.selfId];
    const isSpectator = match !== null && (selfPlayer === undefined || selfPlayer.out === true);

    const blocker =
      resolvedStatus === "lobby" && hostId !== null && resolvedSettings !== null
        ? startBlocker({
            presence,
            hostId,
            settings: resolvedSettings,
            themes: deps.themes,
          })
        : null;

    return {
      status: resolvedStatus,
      error,
      code: deps.code,
      selfId: deps.selfId,
      hostId,
      isHost,
      isHolder,
      isSpectator,
      presence,
      settings: resolvedSettings,
      match,
      guesses,
      lastResult,
      end,
      credited,
      chat,
      toasts,
      startBlocker: blocker,
      chatReadyInMs: computeChatReadyInMs(),
      droppedCount,
    };
  }

  let snapshot: RoomView = buildSnapshot();

  function notify(): void {
    if (disposed) return;
    snapshot = buildSnapshot();
    for (const listener of listeners) {
      listener();
    }
  }

  function buildSelfMeta(): RoomPresence {
    const selfPlayer = match?.players[deps.selfId];
    const lives = selfPlayer ? selfPlayer.lives : hostSettings.lives;
    const base: RoomPresence = {
      handle: deps.handle,
      character: deps.character,
      lives,
      ready: selfReady,
      joinedAt: selfJoinedAt,
    };
    if (hostId === deps.selfId) {
      base.host = {
        settings: hostSettings,
        phase: hostPhase,
        matchId: hostMatchId,
        ...(hostCredited !== undefined ? { credited: hostCredited } : {}),
      };
    }
    return base;
  }

  function syncLobbyCard(): void {
    if (disposed || !deps.lobbyChannel) return;
    const isHost = hostId === deps.selfId;
    if (!isHost || hostSettings.visibility !== "public") {
      if (lobbyPublisher) {
        lobbyPublisher.clear();
        lobbyPublisher = null;
      }
      return;
    }

    if (!lobbyPublisher) {
      if (!lobbySubscribed) {
        lobbySubscribed = true;
        deps.lobbyChannel.subscribe(() => {});
      }
      lobbyPublisher = createLobbyPublisher(deps.lobbyChannel, deps.code, deps.clock);
    }

    const hostPresence = presence[deps.selfId] ?? buildSelfMeta();
    lobbyPublisher.publish(
      buildRoomCard({
        code: deps.code,
        hostPresence,
        playerCount: Math.max(1, Object.keys(presence).length),
        settings: hostSettings,
        themes: deps.themes,
      }),
    );
  }

  function trackPresence(): void {
    if (disposed || !subscribed) return;
    player?.setPresenceMeta(buildSelfMeta());
    syncLobbyCard();
  }

  const host = createHostController({
    channel: roomChannel,
    clock: deps.clock,
    random: deps.random,
    newId: deps.newId,
    themes: deps.themes,
    getRarity: deps.getRarity,
    recordMatch: deps.recordMatch,
    emit(e) {
      if (disposed) return;
      switch (e.type) {
        case "state": {
          const prevTurnId = activeHostTurnId;
          match = e.state;
          activeHostTurnId = e.state.turnId;
          hostSettings = e.state.settings;
          hostMatchId = e.state.matchId;
          hostPhase = e.state.phase === "ended" ? "results" : "playing";

          if (e.state.phase === "playing" && e.state.turnId !== prevTurnId) {
            deps.receiver.reset([], 0);
            rawGuesses = [];
            guesses = [];
            hostTurnStart = { turnId: e.state.turnId, at: deps.clock.now() };
            fuse.start(fuseMs(e.state.settings, e.state.lap));
          }

          trackPresence();
          notify();
          break;
        }
        case "turn_result": {
          lastResult = e.msg;
          fuse.stop();
          notify();
          break;
        }
        case "match_end": {
          end = e.msg;
          fuse.stop();
          hostPhase = "results";
          trackPresence();
          notify();
          break;
        }
        case "recorded": {
          hostCredited = e.credited;
          credited = e.credited;
          trackPresence();
          notify();
          break;
        }
        case "record_failed": {
          notify();
          break;
        }
      }
    },
  });

  const drawerChannel: RoomChannel = {
    send(event, payload) {
      roomChannel.send(event, payload);
      if (event === "answer" && hostId === deps.selfId) {
        const full = {
          ...(payload as Omit<import("../schemas/messages").AnswerMsg, "v" | "from">),
          v: 1 as const,
          from: deps.selfId,
        };
        host.onAnswer(full);
      } else if (event === "guesses" && match !== null) {
        const gPayload = payload as Omit<import("../schemas/messages").GuessesMsg, "v" | "from">;
        rawGuesses = gPayload.top;
        guesses = markGuesses(rawGuesses, match);
        notify();
      }
    },
    on: roomChannel.on,
    onPresence: roomChannel.onPresence,
    track: roomChannel.track,
    subscribe: roomChannel.subscribe,
    leave: roomChannel.leave,
  };

  const drawer = createDrawerController({
    channel: drawerChannel,
    clock: deps.clock,
    selfId: deps.selfId,
    recognize: deps.recognize,
    getState: () => match,
    getDrawing: deps.getDrawing,
    getTurnStartedAt: (turnId) =>
      player?.turnStartedAt(turnId) ?? (hostTurnStart?.turnId === turnId ? hostTurnStart.at : null),
  });

  player = createPlayerController({
    channel: roomChannel,
    selfId: deps.selfId,
    clock: deps.clock,
    receiver: deps.receiver,
    fuse,
    emit(e) {
      if (disposed) return;
      switch (e.type) {
        case "presence": {
          presence = e.presence;
          hostId = e.hostId;

          for (const [id, meta] of Object.entries(e.presence)) {
            if (meta) {
              knownJoinedAt[id] = meta.joinedAt;
            }
          }

          const hostMeta = e.hostId ? e.presence[e.hostId]?.host : undefined;
          if (hostMeta) {
            hostSettings = hostMeta.settings;
            credited = hostMeta.credited ?? null;

            if (hostMeta.phase === "lobby" && match !== null) {
              match = null;
              lastResult = null;
              end = null;
              credited = null;
              rawGuesses = [];
              guesses = [];
              fuse.stop();
              if (selfReady) {
                selfReady = false;
                trackPresence();
              }
            }
          } else {
            credited = null;
          }

          if (e.hostId === deps.selfId && !e.presence[deps.selfId]?.host) {
            trackPresence();
          } else if (e.hostId === deps.selfId) {
            syncLobbyCard();
          }

          notify();
          break;
        }
        case "state": {
          const prevTurnId = match?.turnId ?? null;
          match = e.state;
          if (e.state && e.state.turnId !== prevTurnId) {
            rawGuesses = [];
            guesses = [];
          }
          notify();
          break;
        }
        case "chat": {
          chat = [...chat, { id: e.id, handle: e.handle, text: e.text }];
          notify();
          break;
        }
        case "guesses": {
          rawGuesses = e.top.map((g) => ({ label: g.label, confidence: g.confidence }));
          guesses = e.top;
          notify();
          break;
        }
        case "turn_result": {
          lastResult = e.msg;
          notify();
          break;
        }
        case "match_end": {
          end = e.msg;
          notify();
          break;
        }
        case "toast": {
          toasts = [...toasts, { id: nextToastId++, key: e.key }];
          notify();
          break;
        }
        case "room_full": {
          status = "full";
          notify();
          break;
        }
        case "became_host": {
          const currentMatch = player?.state() ?? match;
          if (currentMatch !== null) {
            const joinedAtMap: Record<UserId, number> = { ...knownJoinedAt };
            for (const id of currentMatch.order) {
              if (joinedAtMap[id] === undefined) {
                joinedAtMap[id] = 0;
              }
            }
            const turnDecided = lastResult?.turnId === currentMatch.turnId;
            hostSettings = currentMatch.settings;
            hostMatchId = currentMatch.matchId;
            hostPhase = currentMatch.phase === "ended" ? "results" : "playing";
            activeHostTurnId = currentMatch.turnId;

            trackPresence();

            host.takeOver(currentMatch, joinedAtMap, {
              hostId: deps.selfId,
              turnDecided,
            });

            if (currentMatch.phase === "ended" && end?.winnerId !== null) {
              host.retryRecord();
            }
          } else {
            hostPhase = "lobby";
            hostMatchId = null;
            hostCredited = undefined;
            trackPresence();
          }
          notify();
          break;
        }
        case "player_out": {
          if (hostId === deps.selfId) {
            host.onPlayerOut(e.id);
          }
          break;
        }
        case "sync_applied": {
          notify();
          break;
        }
        case "dropped": {
          droppedCount = e.count;
          notify();
          break;
        }
      }
    },
  });

  roomChannel.on("sync_request", (msg) => {
    if (disposed || match === null || match.phase !== "playing") return;
    if (match.holderId === deps.selfId) {
      drawer.onSyncRequest(msg.requestId);
    }
  });

  roomChannel.subscribe((s) => {
    if (disposed) return;
    if (s === "SUBSCRIBED") {
      subscribed = true;
      if (status === "connecting") {
        status = "lobby";
      }
      trackPresence();
      notify();
    } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") {
      if (!subscribed) {
        status = "error";
        error = s;
        notify();
      }
    }
  });

  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot(): RoomView {
      return snapshot;
    },
    fuseRemainingMs(): number {
      return fuse.remainingMs();
    },
    tick(): void {
      if (disposed) return;
      if (match !== null && match.phase === "playing" && match.holderId === deps.selfId) {
        void drawer.tick();
      } else if (match !== null && rawGuesses.length > 0) {
        const nextGuesses = markGuesses(rawGuesses, match);
        if (
          nextGuesses.length !== guesses.length ||
          nextGuesses.some((g, i) => g.mark !== guesses[i]?.mark)
        ) {
          guesses = nextGuesses;
          notify();
          return;
        }
      }
      const readyIn = computeChatReadyInMs();
      if (readyIn !== snapshot.chatReadyInMs) {
        notify();
      }
    },
    actions: {
      setReady(ready: boolean): void {
        if (disposed) return;
        selfReady = ready;
        trackPresence();
        notify();
      },
      updateSettings(patch: Partial<RoomSettings>): void {
        if (disposed || hostId !== deps.selfId || computeStatus() !== "lobby") return;
        hostSettings = { ...hostSettings, ...patch };
        trackPresence();
        notify();
      },
      start(): void {
        if (disposed || hostId !== deps.selfId) return;
        const view = snapshot;
        if (view.status !== "lobby" || view.startBlocker !== null) return;
        const players = Object.keys(presence) as UserId[];
        const joinedAtMap: Record<UserId, number> = {};
        for (const id of players) {
          joinedAtMap[id] = presence[id]?.joinedAt ?? selfJoinedAt;
        }
        hostCredited = undefined;
        credited = null;
        lastResult = null;
        end = null;
        activeHostTurnId = null;
        host.startMatch({
          hostId: deps.selfId,
          players,
          settings: hostSettings,
          joinedAt: joinedAtMap,
        });
      },
      sendChat(text: string): boolean {
        if (disposed) return false;
        const prepared = prepareChat(text);
        const sent = player?.sendChat(text, deps.handle) ?? false;
        if (sent && prepared !== null) {
          lastChatSentAt = deps.clock.now();
          chat = [
            ...chat,
            {
              id: deps.newId(),
              handle: deps.handle,
              text: filterText(prepared),
            },
          ];
          notify();
        }
        return sent;
      },
      onDrawOp(op: CanvasOp): void {
        if (disposed || match === null || match.phase !== "playing") return;
        if (match.holderId !== deps.selfId) return;
        drawer.onOp(op);
      },
      rematch(): void {
        if (disposed || hostId !== deps.selfId || computeStatus() !== "results") return;
        host.returnToLobby();
        match = null;
        activeHostTurnId = null;
        lastResult = null;
        end = null;
        credited = null;
        hostCredited = undefined;
        rawGuesses = [];
        guesses = [];
        hostPhase = "lobby";
        hostMatchId = null;
        selfReady = false;
        fuse.stop();
        trackPresence();
        notify();
      },
      leave(): void {
        if (disposed) return;
        disposeSession();
      },
    },
    dispose: disposeSession,
  };

  function disposeSession(): void {
    if (disposed) return;
    disposed = true;
    if (lobbyPublisher) {
      lobbyPublisher.clear();
      lobbyPublisher = null;
    }
    drawer.stop();
    host.dispose();
    player?.dispose();
    roomChannel.leave();
    listeners.clear();
  }
}
