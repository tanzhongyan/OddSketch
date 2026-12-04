import type {
  ChannelStatus,
  MessageOf,
  Player,
  PowerUpId,
  PowerUpRejectReason,
  RoomErrorCode,
  RoomPhase,
  RoomSettings,
  ServerMessage,
  Standing,
  Turn,
} from "@repo/shared/contract";
import { POWER_UP_DEFS, POWER_UP_VOID_REASONS, validateDrawing } from "@repo/shared/contract";
import { applyOp, createRemoteState, type RemoteState } from "~/features/canvas-engine";
import { clampHandle } from "../lib/handle";

const CHAT_KEEP = 50;

export interface TurnView extends Turn {
  /** Local clock reading at which the fuse started, from the received duration. */
  startedAt: number;
  /** Set when a result for this turn arrived. */
  endedAt: number | null;
  /** Accepted power-up for this turn, set on `power_up_applied`. */
  activePowerUp: PowerUpId | null;
}

export interface PowerUpNotice {
  id: number;
  turnId: string;
  playerId: string;
  handle: string;
  powerUpId: PowerUpId;
}

export interface PowerUpRejection {
  id: number;
  turnId: string;
  reason: PowerUpRejectReason;
  refunded: boolean;
}

export interface ChatLine {
  id: number;
  from: string;
  handle: string;
  text: string;
}

export interface ResultView {
  turnId: string;
  outcome: "confirmed" | "timed_out";
  holderId: string;
  holderHandle: string;
  label: string | null;
  /** Points the holder gained, 100 base plus the tier bonus. Zero when the fuse burnt. */
  gained: number;
  heartsAfter: number;
  out: string[];
  at: number;
}

export interface EndView {
  matchId: string;
  reason: MessageOf<ServerMessage, "match_end">["reason"];
  winnerId: string | null;
  standings: Standing[];
  /** Points credited per linked player; null until the server sends `match_credited`. */
  credited: Record<string, number> | null;
}

export interface RoomState {
  status: ChannelStatus;
  phase: RoomPhase | "connecting" | "gone";
  selfId: string | null;
  hostId: string | null;
  settings: RoomSettings | null;
  /** The room went private when it emptied; the host sees why until it is public again. */
  wentPrivateWhenEmpty: boolean;
  players: Player[];
  tombstones: string[];
  turn: TurnView | null;
  guess: { label: string; confidence: number } | null;
  remote: RemoteState;
  /** True from a stroke gap until the next snapshot; the store sends one `sync_request`. */
  syncPending: boolean;
  chat: ChatLine[];
  result: ResultView | null;
  end: EndView | null;
  /** Counts `submit_rejected` messages so the button can shake on each. */
  rejectedCount: number;
  hostToast: { id: number; handle: string } | null;
  powerUpNotice: PowerUpNotice | null;
  powerUpRejected: PowerUpRejection | null;
  categoryPrompt: string | null;
  error: RoomErrorCode | null;
  /** The room's last refusal of a rename; the profile keeps the new name either way. */
  renameRefusal: { id: number; code: RenameRefusalCode } | null;
  nextId: number;
}

/** Room error codes that answer a `rename`. They never go in `error`, so no banner shows them. */
export const RENAME_REFUSAL_CODES = [
  "invalid_name",
  "name_taken",
  "rename_too_soon",
  "rename_locked",
] as const satisfies readonly RoomErrorCode[];
export type RenameRefusalCode = (typeof RENAME_REFUSAL_CODES)[number];

const isRenameRefusal = (code: RoomErrorCode): code is RenameRefusalCode =>
  (RENAME_REFUSAL_CODES as readonly RoomErrorCode[]).includes(code);

export type RoomEvent =
  | { kind: "status"; status: ChannelStatus }
  | { kind: "message"; message: ServerMessage; at: number };

export function initialRoomState(): RoomState {
  return {
    status: "connecting",
    phase: "connecting",
    selfId: null,
    hostId: null,
    settings: null,
    wentPrivateWhenEmpty: false,
    players: [],
    tombstones: [],
    turn: null,
    guess: null,
    remote: createRemoteState(),
    syncPending: false,
    chat: [],
    result: null,
    end: null,
    rejectedCount: 0,
    hostToast: null,
    powerUpNotice: null,
    powerUpRejected: null,
    categoryPrompt: null,
    error: null,
    renameRefusal: null,
    nextId: 1,
  };
}

function startTurn(turn: Turn, startedAt: number): TurnView {
  return { ...turn, startedAt, endedAt: null, activePowerUp: null };
}

function applyResult(
  state: RoomState,
  message: Extract<ServerMessage, { type: "turn_result" }>,
  at: number,
): RoomState {
  const turn = state.turn;
  if (!turn || turn.turnId !== message.turnId || turn.endedAt !== null) return state;
  const holder = state.players.find((p) => p.id === turn.holderId);
  const before = holder?.points ?? 0;
  const after = message.points[turn.holderId] ?? before;
  const players = state.players.map((p) => ({
    ...p,
    points: message.points[p.id] ?? p.points,
    hearts: message.hearts[p.id] ?? p.hearts,
    out: p.out || message.out.includes(p.id),
    answers: p.id === turn.holderId && message.outcome === "confirmed" ? p.answers + 1 : p.answers,
  }));
  return {
    ...state,
    players,
    tombstones: message.tombstone ? [...state.tombstones, message.tombstone] : state.tombstones,
    turn: { ...turn, endedAt: at },
    result: {
      turnId: message.turnId,
      outcome: message.outcome,
      holderId: turn.holderId,
      holderHandle: holder?.handle ?? "Player",
      label: message.tombstone,
      gained: message.outcome === "confirmed" ? Math.max(0, after - before) : 0,
      heartsAfter: message.hearts[turn.holderId] ?? holder?.hearts ?? 0,
      out: message.out,
      at,
    },
  };
}

function applyPresence(state: RoomState, players: Player[], hostId: string): RoomState {
  const changed = state.hostId !== null && state.hostId !== hostId;
  const handle = players.find((p) => p.id === hostId)?.handle;
  return {
    ...state,
    players,
    hostId,
    hostToast: changed && handle ? { id: state.nextId, handle } : state.hostToast,
    nextId: changed && handle ? state.nextId + 1 : state.nextId,
  };
}

function applyStroke(state: RoomState, ops: unknown[]): RoomState {
  let remote = state.remote;
  let syncPending = state.syncPending;
  for (const op of ops) {
    const result = applyOp(remote, op);
    remote = result.state;
    if (result.status === "gap") syncPending = true;
  }
  return remote === state.remote && syncPending === state.syncPending
    ? state
    : { ...state, remote, syncPending };
}

/** Folds one status change or server message into the room state. Pure. */
export function roomReducer(state: RoomState, event: RoomEvent): RoomState {
  if (event.kind === "status") return { ...state, status: event.status };
  const { message, at } = event;
  switch (message.type) {
    case "hello":
      return { ...state, selfId: message.playerId, hostId: message.hostId };
    case "snapshot": {
      const drawing = validateDrawing(message.strokes);
      const turn = message.turn;
      const used =
        turn && message.fuseRemainingMs !== null ? turn.fuseMs - message.fuseRemainingMs : 0;
      return {
        ...state,
        phase: message.phase,
        hostId: message.hostId,
        settings: message.settings,
        wentPrivateWhenEmpty: message.wentPrivateWhenEmpty,
        players: message.players,
        tombstones: message.tombstones,
        turn: turn ? startTurn(turn, at - used) : null,
        remote: drawing.success
          ? createRemoteState(drawing.data, message.nextSeq)
          : createRemoteState(),
        syncPending: false,
        guess: null,
        error: null,
      };
    }
    case "presence":
      return applyPresence(state, message.players, message.hostId);
    case "settings":
      return {
        ...state,
        settings: message.settings,
        wentPrivateWhenEmpty:
          state.wentPrivateWhenEmpty && message.settings.visibility === "private",
        error: null,
      };
    case "turn_start":
      return {
        ...state,
        phase: "playing",
        turn: startTurn(message, at),
        remote: createRemoteState(),
        syncPending: false,
        guess: null,
        result: null,
        powerUpNotice: null,
        powerUpRejected: null,
        categoryPrompt: null,
        end: null,
      };
    case "stroke":
      return state.turn?.turnId === message.turnId ? applyStroke(state, message.ops) : state;
    case "guess":
      if (state.turn?.turnId !== message.turnId) return state;
      return {
        ...state,
        guess:
          message.cleared || message.label === undefined || message.confidence === undefined
            ? null
            : { label: message.label, confidence: message.confidence },
      };
    case "chat":
      return {
        ...state,
        chat: [
          ...state.chat,
          { id: state.nextId, from: message.from, handle: message.handle, text: message.text },
        ].slice(-CHAT_KEEP),
        nextId: state.nextId + 1,
      };
    case "submit_rejected":
      return state.turn?.turnId === message.turnId
        ? { ...state, rejectedCount: state.rejectedCount + 1 }
        : state;
    case "turn_result":
      return applyResult(state, message, at);
    case "category_change":
      return { ...state, categoryPrompt: message.prompt };
    case "match_end":
      return {
        ...state,
        phase: "ended",
        end: {
          matchId: message.matchId,
          reason: message.reason,
          winnerId: message.winnerId,
          standings: message.standings,
          credited: null,
        },
      };
    case "match_credited":
      return state.end?.matchId === message.matchId
        ? {
            ...state,
            end: {
              ...state.end,
              credited: Object.fromEntries(message.credited.map((c) => [c.playerId, c.points])),
            },
          }
        : state;
    case "power_up_applied": {
      if (
        !state.turn ||
        state.turn.turnId !== message.turnId ||
        state.turn.endedAt !== null ||
        message.seq <= state.turn.seq
      ) {
        return state;
      }
      const handle = state.players.find((p) => p.id === message.playerId)?.handle ?? "Player";
      return {
        ...state,
        turn: {
          ...state.turn,
          fuseMs: message.fuseMs,
          seq: message.seq,
          powerUpUsed: true,
          startedAt: at,
          activePowerUp: message.powerUpId,
        },
        powerUpNotice: {
          id: state.nextId,
          turnId: message.turnId,
          playerId: message.playerId,
          handle,
          powerUpId: message.powerUpId,
        },
        powerUpRejected: null,
        nextId: state.nextId + 1,
      };
    }
    case "power_up_rejected": {
      if (!state.turn || state.turn.turnId !== message.turnId) return state;
      const refunded = (POWER_UP_VOID_REASONS as readonly string[]).includes(message.reason);
      return {
        ...state,
        powerUpRejected: {
          id: state.nextId,
          turnId: message.turnId,
          reason: message.reason,
          refunded,
        },
        nextId: state.nextId + 1,
      };
    }
    case "error":
      if (isRenameRefusal(message.code)) {
        return {
          ...state,
          renameRefusal: { id: state.nextId, code: message.code },
          nextId: state.nextId + 1,
        };
      }
      return {
        ...state,
        error: message.code,
        phase:
          message.code === "room_closed" || message.code === "room_full" ? "gone" : state.phase,
      };
  }
}

/** Share of the fuse used, 0 to 1. A decided turn reads 1 when it burnt and holds its last value otherwise. */
export function fuseShare(turn: TurnView, now: number): number {
  if (turn.fuseMs <= 0) return 1;
  const end = turn.endedAt ?? now;
  return Math.min(1, Math.max(0, (end - turn.startedAt) / turn.fuseMs));
}

export function powerUpNoticeText(notice: Pick<PowerUpNotice, "handle" | "powerUpId">): string {
  return `${clampHandle(notice.handle)} used ${POWER_UP_DEFS[notice.powerUpId].name}`;
}

export function powerUpRejectedMessage(refunded: boolean): string {
  return refunded
    ? "That power-up was not used. You get it back."
    : "That power-up could not be used.";
}

export function selectRole(state: Pick<RoomState, "selfId" | "hostId" | "players" | "turn">) {
  const me = state.players.find((p) => p.id === state.selfId) ?? null;
  return {
    me,
    isHost: state.selfId !== null && state.selfId === state.hostId,
    isHolder:
      state.turn !== null && state.turn.endedAt === null && state.turn.holderId === state.selfId,
    isSpectator: me === null || me.out,
  };
}
