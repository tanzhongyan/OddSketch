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
  RENAME_MIN_INTERVAL_MS,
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
  /** Leave room: tells the room the player is gone, then closes the socket so it does not reconnect. */
  leave(): void;
  /** Returns false when the chat interval has not passed or chat is off, so the caller keeps the text. */
  chat(text: string): boolean;
  /** Shows a new display name to the room; one inside RENAME_MIN_INTERVAL_MS of the last waits, latest wins. */
  rename(handle: string): void;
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
const SYNC_RETRY_MARGIN_MS = 250;
/**
 * The server closes a connection over 30 messages a second. A resend sends only while every frame
 * of the last second (guesses, chat and sync requests included) totals under this, which leaves
 * room for the live frames that are not paused during a resend.
 */
const RESEND_FRAMES_PER_SECOND = 20;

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
  let lastRenameAt = Number.NEGATIVE_INFINITY;
  let pendingRename: string | null = null;
  let cancelRename: (() => void) | null = null;
  /** Every op the holder drew this turn, kept so a reconnect or room restart can send it all again. */
  let opLog: CanvasOp[] = [];
  let logTurnId: string | null = null;
  let cancelResend: (() => void) | null = null;
  let cancelSyncRetry: (() => void) | null = null;
  /** True from the start of a resend until it has drained the log; live ops then ride the resend. */
  let resending = false;
  /** Send times of the frames from the last second, for the shared budget. */
  let sentAt: number[] = [];

  const send = (message: ClientMessage) => {
    sentAt.push(clock.now());
    channel.send(message);
  };
  const framesInLastSecond = () => {
    const now = clock.now();
    sentAt = sentAt.filter((t) => now - t < 1000);
    return sentAt.length;
  };

  const sendSync = () => {
    cancelSyncRetry = null;
    if (!state.syncPending) return;
    send({ type: "sync_request", fromSeq: state.remote.nextSeq });
    // The Room object ignores a request made under 2 s after the last one; the margin covers
    // jitter. Ask again until a snapshot lands.
    cancelSyncRetry = clock.setTimeout(sendSync, SYNC_MIN_INTERVAL_MS + SYNC_RETRY_MARGIN_MS);
  };

  const stopResend = () => {
    cancelResend?.();
    cancelResend = null;
    resending = false;
  };

  const resend = (id: string, from = 0) => {
    stopResend();
    resending = true;
    let at = from;
    const step = () => {
      cancelResend = null;
      while (at < opLog.length && framesInLastSecond() < RESEND_FRAMES_PER_SECOND) {
        const ops = opLog.slice(at, at + STROKE_OPS_MAX);
        at += ops.length;
        const wire = ops as MessageOf<ClientMessage, "stroke">["ops"];
        send({ type: "stroke", turnId: id, seq: ops[0]?.seq ?? 0, ops: wire });
      }
      if (at >= opLog.length) {
        resending = false;
        return;
      }
      // Wait until the oldest frame of the last second has aged out, then send more.
      const oldest = sentAt[0] ?? clock.now();
      cancelResend = clock.setTimeout(step, Math.max(1, oldest + 1000 - clock.now()));
    };
    step();
  };

  const dispatch = (event: RoomEvent) => {
    const before = state;
    state = roomReducer(state, event);
    if (state === before) return;
    if (state.turn?.turnId !== logTurnId) {
      logTurnId = state.turn?.turnId ?? null;
      stopResend();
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
    if (pendingRename !== null && (state.phase === "playing" || state.status !== "open")) {
      // A queued rename can no longer land. After a socket drop the rejoin carries the profile
      // name anyway; once a match starts, the player is told the room kept the old name.
      cancelRename?.();
      cancelRename = null;
      pendingRename = null;
      if (state.phase === "playing") {
        state = {
          ...state,
          renameRefusal: { id: state.nextId, code: "rename_locked" },
          nextId: state.nextId + 1,
        };
      }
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
      send({ type: "stroke", turnId: id, seq: ops[0]?.seq ?? 0, ops: wire });
    }
  };

  const sendGuess = (guess: { label: string; confidence: number } | null) => {
    const id = turnId();
    if (!id) return;
    lastGuessAt = clock.now();
    lastSentGuess = guess ? guess.label : null;
    send(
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
    leave() {
      channel.send({ type: "leave" });
      channel.close();
    },
    chat(text) {
      const trimmed = text.trim();
      const now = clock.now();
      if (!trimmed || state.settings?.chatEnabled === false) return false;
      if (now - lastChatAt < CHAT_MIN_INTERVAL_MS) return false;
      lastChatAt = now;
      send({ type: "chat", text: trimmed.slice(0, 140) });
      return true;
    },
    rename(handle) {
      pendingRename = handle;
      const sendRename = () => {
        cancelRename = null;
        if (pendingRename === null) return;
        lastRenameAt = clock.now();
        send({ type: "rename", handle: pendingRename });
        pendingRename = null;
      };
      const wait = RENAME_MIN_INTERVAL_MS - (clock.now() - lastRenameAt);
      if (wait <= 0) sendRename();
      else cancelRename ??= clock.setTimeout(sendRename, wait);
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
      // A running resend drains the log, this op included, so it goes out in seq order with the rest.
      if (resending) return;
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
      cancelRename?.();
      stopResend();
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
