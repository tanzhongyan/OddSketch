import type {
  ChannelStatus,
  ClientMessage,
  MessageOf,
  RoomChannel,
  RoomSettings,
} from "@repo/shared/contract";
import {
  CHAT_MIN_INTERVAL_MS,
  GUESS_BROADCAST_MS,
  STROKE_BATCH_MS,
  STROKE_OPS_MAX,
  SYNC_MIN_INTERVAL_MS,
} from "@repo/shared/contract";
import type { CanvasOp } from "~/features/canvas-engine";
import type { Clock } from "./clock";
import { initialRoomState, type RoomEvent, type RoomState, roomReducer } from "./room-state";

export interface RoomStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): RoomState;
  ready(ready: boolean): void;
  updateSettings(settings: RoomSettings): void;
  start(): void;
  /** Returns false when the chat interval has not passed or chat is off, so the caller keeps the text. */
  chat(text: string): boolean;
  /** Submits the Holder's current top-1 guess for the running turn. */
  submit(guess: { label: string; confidence: number }): void;
  /** Sends a signed Purchase_Proof for a power-up in the running turn. */
  sendPowerUp(proof: string): void;
  /** Queues a live drawing op; ops go out in one `stroke` message per STROKE_BATCH_MS. */
  pushOp(op: CanvasOp): void;
  /** Sends the top-1 guess at most once per GUESS_BROADCAST_MS; null announces a cleared guess. */
  setGuess(guess: { label: string; confidence: number } | null): void;
  dispose(): void;
}

/**
 * One room session: folds channel messages into `RoomState` and sends intent. It owns the
 * drawer-side rate limits (stroke batches, guess throttle, chat interval) so no screen has to.
 */
/** The Room object keeps at most this many ops; a longer log could never be replayed whole. */
const OP_LOG_MAX = 4000;
/** A resend stays under the server's 30 messages a second; 20 leaves room for live traffic. */
const RESEND_PER_SECOND = 20;

export function createRoomStore(channel: RoomChannel, clock: Clock): RoomStore {
  let state = initialRoomState();
  const listeners = new Set<() => void>();
  let opBuffer: CanvasOp[] = [];
  let cancelFlush: (() => void) | null = null;
  let lastGuessAt = Number.NEGATIVE_INFINITY;
  let pendingGuess: { label: string; confidence: number } | null | undefined;
  let cancelGuess: (() => void) | null = null;
  let lastSentGuess: string | null = null;
  let lastChatAt = Number.NEGATIVE_INFINITY;
  /** Every op the holder drew this turn, kept so a reconnect or room restart can send it all again. */
  let opLog: CanvasOp[] = [];
  let logTurnId: string | null = null;
  let cancelResend: (() => void) | null = null;
  let cancelSyncRetry: (() => void) | null = null;

  const sendSync = () => {
    cancelSyncRetry = null;
    if (!state.syncPending) return;
    channel.send({ type: "sync_request", fromSeq: state.remote.nextSeq });
    // The Room object ignores a request made under 2 s after the last one; ask again until a snapshot lands.
    cancelSyncRetry = clock.setTimeout(sendSync, SYNC_MIN_INTERVAL_MS);
  };

  const resend = (id: string, from = 0) => {
    cancelResend?.();
    cancelResend = null;
    let at = from;
    let sentThisSecond = 0;
    const step = () => {
      cancelResend = null;
      sentThisSecond = 0;
      while (at < opLog.length && sentThisSecond < RESEND_PER_SECOND) {
        const ops = opLog.slice(at, at + STROKE_OPS_MAX);
        at += ops.length;
        sentThisSecond++;
        const wire = ops as MessageOf<ClientMessage, "stroke">["ops"];
        channel.send({ type: "stroke", turnId: id, seq: ops[0]?.seq ?? 0, ops: wire });
      }
      if (at < opLog.length) cancelResend = clock.setTimeout(step, 1000);
    };
    step();
  };

  const dispatch = (event: RoomEvent) => {
    const before = state;
    state = roomReducer(state, event);
    if (state === before) return;
    if (state.turn?.turnId !== logTurnId) {
      logTurnId = state.turn?.turnId ?? null;
      opLog = [];
      opBuffer = [];
    }
    const holding = state.turn !== null && state.turn.holderId === state.selfId;
    const reopened = state.status === "open" && before.status === "reconnecting";
    const restarted =
      event.kind === "message" &&
      event.message.type === "turn_start" &&
      before.turn?.turnId === state.turn?.turnId;
    if (holding && state.turn && (reopened || restarted)) {
      // Ops sent while the socket was down, or before a room restart, never reached the viewers.
      cancelFlush?.();
      cancelFlush = null;
      opBuffer = [];
      resend(state.turn.turnId);
    }
    if (state.syncPending && !before.syncPending) sendSync();
    if (!state.syncPending && before.syncPending) {
      cancelSyncRetry?.();
      cancelSyncRetry = null;
    }
    for (const listener of [...listeners]) listener();
  };

  const offMessage = channel.onMessage((message) =>
    dispatch({ kind: "message", message, at: clock.now() }),
  );
  const offStatus = channel.onStatus((status: ChannelStatus) =>
    dispatch({ kind: "status", status }),
  );

  const turnId = () => state.turn?.turnId ?? null;

  const flushOps = () => {
    cancelFlush = null;
    const id = turnId();
    const ops = opBuffer;
    opBuffer = [];
    if (id && ops.length > 0) {
      const wire = ops as MessageOf<ClientMessage, "stroke">["ops"];
      channel.send({ type: "stroke", turnId: id, seq: ops[0]?.seq ?? 0, ops: wire });
    }
  };

  const sendGuess = (guess: { label: string; confidence: number } | null) => {
    const id = turnId();
    if (!id) return;
    lastGuessAt = clock.now();
    lastSentGuess = guess ? guess.label : null;
    channel.send(
      guess
        ? { type: "guess", turnId: id, ...guess }
        : { type: "guess", turnId: id, cleared: true },
    );
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => state,
    ready: (ready) => channel.send({ type: "ready", ready }),
    updateSettings: (settings) => channel.send({ type: "settings", settings }),
    start: () => channel.send({ type: "start" }),
    chat(text) {
      const trimmed = text.trim();
      const now = clock.now();
      if (!trimmed || state.settings?.chatEnabled === false) return false;
      if (now - lastChatAt < CHAT_MIN_INTERVAL_MS) return false;
      lastChatAt = now;
      channel.send({ type: "chat", text: trimmed.slice(0, 140) });
      return true;
    },
    submit(guess) {
      const id = turnId();
      if (id) channel.send({ type: "submit", turnId: id, ...guess });
    },
    sendPowerUp(proof) {
      const id = turnId();
      if (id && proof.length > 0) channel.send({ type: "power_up", turnId: id, proof });
    },
    pushOp(op) {
      if (opLog.length < OP_LOG_MAX) opLog.push(op);
      opBuffer.push(op);
      cancelFlush ??= clock.setTimeout(flushOps, STROKE_BATCH_MS);
    },
    setGuess(guess) {
      if ((guess?.label ?? null) === lastSentGuess && pendingGuess === undefined) return;
      const wait = GUESS_BROADCAST_MS - (clock.now() - lastGuessAt);
      if (guess === null || wait <= 0) {
        cancelGuess?.();
        cancelGuess = null;
        pendingGuess = undefined;
        sendGuess(guess);
        return;
      }
      pendingGuess = guess;
      cancelGuess ??= clock.setTimeout(() => {
        cancelGuess = null;
        const next = pendingGuess;
        pendingGuess = undefined;
        if (next !== undefined) sendGuess(next);
      }, wait);
    },
    dispose() {
      cancelFlush?.();
      cancelGuess?.();
      cancelResend?.();
      cancelSyncRetry?.();
      offMessage();
      offStatus();
      listeners.clear();
      channel.close();
    },
  };
}

interface Entry {
  store: RoomStore;
  refs: number;
}
const sessions = new Map<string, Entry>();

/**
 * One store per room code in the tab: a second mount reuses it, and the socket closes once the
 * last holder releases it. The release waits a tick so a remount in Strict Mode keeps the socket.
 */
export function acquireRoomStore(
  code: string,
  create: () => RoomStore,
): { store: RoomStore; release(): void } {
  let entry = sessions.get(code);
  if (!entry) {
    entry = { store: create(), refs: 0 };
    sessions.set(code, entry);
  }
  entry.refs++;
  const held = entry;
  let released = false;
  return {
    store: held.store,
    release() {
      if (released) return;
      released = true;
      held.refs--;
      setTimeout(() => {
        if (held.refs === 0 && sessions.get(code) === held) {
          sessions.delete(code);
          held.store.dispose();
        }
      }, 0);
    },
  };
}
