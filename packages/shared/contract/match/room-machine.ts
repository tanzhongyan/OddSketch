import type { AdminRoomView, MatchResultBody, MatchResultResponse } from "../api/rooms";
import { CLOSE_CODES, type RoomErrorCode } from "../errors";
import {
  decodeProof,
  POWER_UP_DEFS,
  POWER_UP_VOID_REASONS,
  type PowerUpRejectReason,
  type PowerUpVoidBody,
  type ProofClaims,
  type ProofKey,
  verifyProof,
} from "../power-ups";
import {
  CHAT_MIN_INTERVAL_MS,
  LOBBY_UPDATE_MS,
  RECONNECT_GRACE_MS,
  RENAME_MIN_INTERVAL_MS,
  TURN_PAUSE_MS,
} from "../rates";
import {
  type ClientMessage,
  type MessageOf,
  PROTOCOL_VERSION,
  type ServerMessage,
  STROKE_OPS_MAX,
} from "../room-messages";
import { type RoomSettings, roomSettingsSchema } from "../room-settings";
import type { LobbyCard, Player, RoomSnapshot, Turn } from "../room-state";
import { decideSubmit } from "./answer";
import { nextCategory, poolProblem } from "./category";
import { fuseMs } from "./fuse";
import { addPoints, applyTurnResult, SURVIVAL_POINTS_PER_LAP } from "./hearts";
import { electHost } from "./host";
import { filterText } from "./profanity";
import { cleanRoomHandle, handleTaken, uniqueRoomHandle } from "./room-handle";
import type { RoomTheme } from "./room-themes";
import { evaluateEnd, rankStandings } from "./standings";
import { nextHolder } from "./turn-order";

export type ConnId = string;
export type TimerKind = "fuse" | "pause" | "empty" | "expire" | "lobby" | `grace:${string}`;

/** A room with no connection loses its public card after this long. */
export const EMPTY_ROOM_CARD_MS = 30_000;
/** A room with no connection deletes its state after this long. */
export const EMPTY_ROOM_EXPIRE_MS = 24 * 60 * 60_000;
/** One snapshot answer per connection per this interval. */
export const SYNC_MIN_INTERVAL_MS = 2000;
/** A connection sending more messages than this in one second is closed. */
export const MESSAGES_PER_SECOND_MAX = 30;
/** A connection sending this many frames that fail to parse is closed. */
export const INVALID_FRAMES_MAX = 10;
/** Ops of the current turn kept for late joiners; past it the replay is cut, never the relay. */
const OPS_KEPT_MAX = 4000;

const DEFAULT_CHARACTER = "ghost";
const DEFAULT_PEN = "plain-crayon";

type StrokeOp = MessageOf<ClientMessage, "stroke">["ops"][number];

export interface MachineTurn extends Turn {
  decided: boolean;
  /** Epoch ms when the fuse burns, null once decided. */
  deadline: number | null;
}

interface Connection {
  userId: string;
  windowStart: number;
  windowCount: number;
  invalidFrames: number;
  lastSyncAt: number;
}

export interface RoomState {
  code: string;
  name: string | null;
  settings: RoomSettings;
  hostId: string;
  phase: "lobby" | "playing";
  players: Player[];
  kicked: string[];
  conns: Record<ConnId, Connection>;
  chatAt: Record<string, number>;
  /** When each player last changed their name, by user id; absent in state saved before renames. */
  renameAt?: Record<string, number>;
  matchId: string | null;
  order: string[];
  tombstones: string[];
  usedThemeIds: string[];
  turn: MachineTurn | null;
  turnCount: number;
  nextSeq: number;
  /** Current-turn drawing ops, for late joiners. Memory only: shells do not persist them. */
  ops: StrokeOp[];
  nonces: Record<string, number>;
  timers: Partial<Record<TimerKind, number>>;
  lobbyAt: number;
  lobbyDirty: boolean;
  /** True once the creator has joined, so an empty room can hand the host role on. */
  hostSeen: boolean;
  dropped: number;
  /** Set when an emptied public room went private; cleared once it is listed again. */
  wentPrivate?: boolean;
}

export type ProofResult =
  | { ok: true; claims: ProofClaims }
  | { ok: false; reason: "malformed" | "bad_signature" | "expired"; nonce: string | null };

/** Verifies a Purchase_Proof for the machine; an expired proof keeps its nonce so it can be voided. */
export async function checkProof(token: string, key: ProofKey, now: number): Promise<ProofResult> {
  const check = await verifyProof(token, { key, now });
  if (check.ok) return check;
  const nonce = check.reason === "expired" ? (decodeProof(token)?.claims.nonce ?? null) : null;
  return { ok: false, reason: check.reason, nonce };
}

export type RoomInput =
  | {
      kind: "join";
      conn: ConnId;
      user: { id: string; handle: string; linked: boolean; character?: string; pen?: string };
      now: number;
    }
  | { kind: "leave"; conn: ConnId; now: number }
  | { kind: "message"; conn: ConnId; message: ClientMessage; now: number }
  | { kind: "bad_frame"; conn: ConnId; reason: "too_large" | "invalid"; now: number }
  | { kind: "proof"; conn: ConnId; turnId: string; proof: ProofResult; now: number }
  | {
      kind: "reserved";
      conn: ConnId | null;
      settings: RoomSettings;
      name: string | null;
      now: number;
    }
  | { kind: "credited"; matchId: string; credited: MatchResultResponse["credited"] }
  | { kind: "deadline"; timer: TimerKind; now: number }
  | { kind: "restart"; now: number }
  | { kind: "admin"; action: "close" }
  | { kind: "admin"; action: "kick"; userId: string; now: number };

export type RoomEffect =
  | { kind: "send"; conn: ConnId; message: ServerMessage }
  | { kind: "broadcast"; message: ServerMessage; except?: ConnId }
  | { kind: "close"; conn: ConnId; code: number }
  | { kind: "timer"; timer: TimerKind; at: number | null }
  /** `card: null` frees the slot; with `hold` it only hides the card and keeps the name. */
  | { kind: "lobby"; card: LobbyCard | null; hold?: true }
  | { kind: "reserve"; conn: ConnId | null; settings: RoomSettings }
  | { kind: "result"; body: MatchResultBody }
  | { kind: "void"; body: PowerUpVoidBody }
  | { kind: "persist" }
  | { kind: "destroy" };

export interface MachineDeps {
  random: () => number;
  themes: readonly RoomTheme[];
}

export type StepResult = { state: RoomState; effects: RoomEffect[] };

/** A fresh room in the lobby phase. `name` is the Lobby's Room_Name for a public room, else null. */
export function initialRoomState(
  code: string,
  settings: RoomSettings,
  hostId: string,
  name: string | null,
  now: number,
): RoomState {
  return {
    code,
    name: settings.visibility === "public" ? name : null,
    settings,
    hostId,
    phase: "lobby",
    players: [],
    kicked: [],
    conns: {},
    chatAt: {},
    renameAt: {},
    matchId: null,
    order: [],
    tombstones: [],
    usedThemeIds: [],
    turn: null,
    turnCount: 0,
    nextSeq: 0,
    ops: [],
    nonces: {},
    timers: { empty: now + EMPTY_ROOM_CARD_MS, expire: now + EMPTY_ROOM_EXPIRE_MS },
    lobbyAt: Number.NEGATIVE_INFINITY,
    lobbyDirty: false,
    hostSeen: false,
    dropped: 0,
  };
}

/** A v4 UUID from the injected random source, so the machine stays deterministic in tests. */
export function uuidFrom(random: () => number): string {
  const hex = Array.from({ length: 32 }, () => Math.floor(random() * 16).toString(16));
  hex[12] = "4";
  hex[16] = ((Math.floor(random() * 4) & 0x3) | 0x8).toString(16);
  const s = hex.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

/** The snapshot a connection gets on join and on `sync_request`. */
export function snapshotOf(state: RoomState, now: number): RoomSnapshot {
  const turn = state.turn ? wireTurn(state.turn) : null;
  return {
    code: state.code,
    name: state.name,
    phase: state.phase,
    hostId: state.hostId,
    settings: state.settings,
    players: state.players,
    tombstones: state.tombstones,
    turn,
    fuseRemainingMs:
      state.turn && !state.turn.decided && state.turn.deadline !== null
        ? Math.max(0, state.turn.deadline - now)
        : null,
    strokes: [],
    nextSeq: 0,
    wentPrivateWhenEmpty: state.wentPrivate === true,
  };
}

/** The lobby card of a listed room, or null for a private, unnamed or empty one. */
export function lobbyCardOf(state: RoomState): LobbyCard | null {
  if (state.settings.visibility !== "public" || state.name === null) return null;
  const host = state.players.find((p) => p.id === state.hostId) ?? present(state)[0];
  if (!host || present(state).length === 0) return null;
  return {
    code: state.code,
    name: state.name,
    hostHandle: host.handle,
    playerCount: present(state).length,
    maxPlayers: state.settings.maxPlayers,
    poolSize: state.settings.categoryPool.length,
    phase: state.phase,
  };
}

/** The admin console's view of a room: host, settings, phase, name and each player's hearts. */
export function adminViewOf(state: RoomState): AdminRoomView {
  return {
    code: state.code,
    name: state.name,
    hostId: state.hostId,
    settings: state.settings,
    phase: state.phase,
    players: state.players.map((p) => ({
      id: p.id,
      handle: p.handle,
      hearts: p.hearts,
      linked: p.linked,
    })),
  };
}

const wireTurn = ({ decided: _d, deadline: _dl, ...turn }: MachineTurn): Turn => turn;

/** Players connected now or inside their reconnect grace. */
const present = (state: RoomState) =>
  state.players.filter((p) => p.connected || state.timers[`grace:${p.id}`] !== undefined);

const connsOf = (state: RoomState, userId: string) =>
  Object.entries(state.conns)
    .filter(([, c]) => c.userId === userId)
    .map(([id]) => id);

/** Applies one input. Pure: time comes in on the input and randomness through `deps`. */
export function stepRoom(state: RoomState, input: RoomInput, deps: MachineDeps): StepResult {
  const run = new Run(state, deps);
  run.apply(input);
  return { state: run.s, effects: run.fx };
}

class Run {
  s: RoomState;
  fx: RoomEffect[] = [];
  constructor(
    state: RoomState,
    readonly deps: MachineDeps,
  ) {
    this.s = state;
  }

  apply(input: RoomInput) {
    switch (input.kind) {
      case "join":
        return this.join(input.conn, input.user, input.now);
      case "leave":
        return this.leave(input.conn, input.now);
      case "message":
        return this.message(input.conn, input.message, input.now);
      case "bad_frame":
        return this.badFrame(input.conn, input.reason, input.now);
      case "proof":
        return this.proof(input.conn, input.turnId, input.proof, input.now);
      case "reserved":
        return this.reserved(input.conn, input.settings, input.name, input.now);
      case "credited":
        if (input.matchId === this.s.matchId) {
          this.broadcast({
            type: "match_credited",
            matchId: input.matchId,
            credited: input.credited,
          });
        }
        return;
      case "deadline":
        return this.deadline(input.timer, input.now);
      case "restart":
        return this.restart(input.now);
      case "admin":
        return input.action === "close" ? this.closeRoom() : this.kick(input.userId, input.now);
    }
  }

  // Effects

  send(conn: ConnId, message: ServerMessage) {
    this.fx.push({ kind: "send", conn, message });
  }
  broadcast(message: ServerMessage, except?: ConnId) {
    this.fx.push(except ? { kind: "broadcast", message, except } : { kind: "broadcast", message });
  }
  close(conn: ConnId, code: number) {
    const { [conn]: _gone, ...conns } = this.s.conns;
    this.s = { ...this.s, conns };
    this.fx.push({ kind: "close", conn, code });
  }
  error(conn: ConnId, code: RoomErrorCode) {
    this.send(conn, { type: "error", code });
  }
  timer(timer: TimerKind, at: number | null) {
    const timers = { ...this.s.timers };
    if (at === null) delete timers[timer];
    else timers[timer] = at;
    this.s = { ...this.s, timers };
    this.fx.push({ kind: "timer", timer, at });
  }
  persist() {
    if (!this.fx.some((e) => e.kind === "persist")) this.fx.push({ kind: "persist" });
  }
  presence() {
    this.broadcast({ type: "presence", players: this.s.players, hostId: this.s.hostId });
  }
  /** Sends the lobby card now, or once `LOBBY_UPDATE_MS` has passed since the last one. */
  lobby(now: number) {
    const card = lobbyCardOf(this.s);
    if (!card) return this.hide();
    if (now - this.s.lobbyAt >= LOBBY_UPDATE_MS) {
      this.s = { ...this.s, lobbyAt: now, lobbyDirty: false };
      this.fx.push({ kind: "lobby", card });
      if (this.s.timers.lobby !== undefined) this.timer("lobby", null);
    } else if (!this.s.lobbyDirty) {
      this.s = { ...this.s, lobbyDirty: true };
      this.timer("lobby", this.s.lobbyAt + LOBBY_UPDATE_MS);
    }
  }
  /** Pulls a listed room's card now but keeps its name, so a rejoin inside the hold relists it. */
  hide() {
    if (this.s.settings.visibility !== "public" || this.s.name === null) return;
    this.fx.push({ kind: "lobby", card: null, hold: true });
    if (this.s.timers.lobby !== undefined) this.timer("lobby", null);
    this.s = { ...this.s, lobbyAt: Number.NEGATIVE_INFINITY, lobbyDirty: false };
  }
  unlist() {
    this.fx.push({ kind: "lobby", card: null });
    if (this.s.timers.lobby !== undefined) this.timer("lobby", null);
    this.s = { ...this.s, name: null, lobbyDirty: false };
  }
  /** Takes an emptied room off the public list for good: a later join keeps it private. */
  unlistEmpty() {
    this.unlist();
    if (this.s.settings.visibility !== "public") return;
    const settings: RoomSettings = { ...this.s.settings, visibility: "private" };
    this.s = { ...this.s, settings, wentPrivate: true };
    this.broadcast({ type: "settings", settings });
  }
  updatePlayer(id: string, patch: (p: Player) => Player) {
    this.s = { ...this.s, players: this.s.players.map((p) => (p.id === id ? patch(p) : p)) };
  }
  greet(conn: ConnId, userId: string, now: number) {
    this.send(conn, {
      type: "hello",
      protocolVersion: PROTOCOL_VERSION,
      playerId: userId,
      hostId: this.s.hostId,
    });
    this.snapshot(conn, now);
  }
  snapshot(conn: ConnId, now: number) {
    this.send(conn, { type: "snapshot", ...snapshotOf(this.s, now) });
    const turn = this.s.turn;
    if (!turn || turn.decided) return;
    for (let i = 0; i < this.s.ops.length; i += STROKE_OPS_MAX) {
      const ops = this.s.ops.slice(i, i + STROKE_OPS_MAX);
      this.send(conn, { type: "stroke", turnId: turn.turnId, seq: ops[0]?.seq ?? 0, ops });
    }
  }

  // Connections

  join(
    conn: ConnId,
    user: { id: string; handle: string; linked: boolean; character?: string; pen?: string },
    now: number,
  ) {
    if (this.s.kicked.includes(user.id)) {
      this.fx.push({ kind: "close", conn, code: CLOSE_CODES.kicked });
      return;
    }
    const known = this.s.players.find((p) => p.id === user.id);
    if (!known && present(this.s).length >= this.s.settings.maxPlayers) {
      this.send(conn, { type: "error", code: "room_full" });
      this.fx.push({ kind: "close", conn, code: 1000 });
      return;
    }
    for (const older of connsOf(this.s, user.id)) this.close(older, CLOSE_CODES.replaced);
    this.s = {
      ...this.s,
      conns: {
        ...this.s.conns,
        [conn]: {
          userId: user.id,
          windowStart: now,
          windowCount: 0,
          invalidFrames: 0,
          lastSyncAt: now,
        },
      },
    };
    if (known) {
      const graced = this.s.timers[`grace:${user.id}`] !== undefined;
      if (graced) this.timer(`grace:${user.id}`, null);
      this.updatePlayer(user.id, (p) => ({ ...p, connected: true, linked: user.linked }));
    } else {
      const playing = this.s.phase === "playing";
      const player: Player = {
        id: user.id,
        // Two seats never show the same name: a newcomer whose name is taken gets a number.
        handle: uniqueRoomHandle(
          user.handle,
          this.s.players.map((p) => p.handle),
        ),
        character: user.character ?? DEFAULT_CHARACTER,
        pen: user.pen ?? DEFAULT_PEN,
        hearts: playing ? 0 : this.s.settings.startingLives,
        points: 0,
        answers: 0,
        ready: false,
        connected: true,
        out: playing,
        joinedAt: now,
        linked: user.linked,
      };
      this.s = { ...this.s, players: [...this.s.players, player] };
    }
    const hostHere = present(this.s).some((p) => p.id === this.s.hostId && p.id !== user.id);
    if (user.id === this.s.hostId) this.s = { ...this.s, hostSeen: true };
    else if (this.s.hostSeen && !hostHere && present(this.s).length === 1) {
      this.s = { ...this.s, hostId: user.id };
    }
    if (this.s.timers.empty !== undefined) this.timer("empty", null);
    if (this.s.timers.expire !== undefined) this.timer("expire", null);
    this.greet(conn, user.id, now);
    this.presence();
    if (this.s.settings.visibility === "public" && this.s.name === null) {
      this.fx.push({ kind: "reserve", conn: null, settings: this.s.settings });
    }
    this.lobby(now);
  }

  leave(conn: ConnId, now: number) {
    const c = this.s.conns[conn];
    if (!c) return;
    const { [conn]: _gone, ...conns } = this.s.conns;
    this.s = { ...this.s, conns };
    this.userGone(c.userId, now);
  }

  /** Leave room: every socket of the user closes and the seat frees now, with no reconnect grace. */
  leaveNow(userId: string, now: number) {
    for (const conn of connsOf(this.s, userId)) this.close(conn, 1000);
    if (this.s.timers[`grace:${userId}`] !== undefined) this.timer(`grace:${userId}`, null);
    if (this.s.phase === "lobby") {
      this.s = { ...this.s, players: this.s.players.filter((p) => p.id !== userId) };
    } else {
      this.updatePlayer(userId, (p) => ({ ...p, out: true, connected: false }));
    }
    if (userId === this.s.hostId) this.handOverHost();
    if (Object.keys(this.s.conns).length === 0) {
      this.timer("empty", now + EMPTY_ROOM_CARD_MS);
      this.timer("expire", now + EMPTY_ROOM_EXPIRE_MS);
    }
    this.presence();
    this.s = { ...this.s, lobbyAt: Number.NEGATIVE_INFINITY };
    if (present(this.s).length > 0) this.lobby(now);
    if (!this.passTurnOf(userId, now)) this.checkEnd(now, false);
    if (present(this.s).length === 0 && this.s.name !== null) this.unlistEmpty();
    this.persist();
  }

  /** Ends the turn as burnt when `userId` holds it, so play moves on. True when it did. */
  passTurnOf(userId: string, now: number): boolean {
    const turn = this.s.turn;
    if (this.s.phase !== "playing" || !turn || turn.decided || turn.holderId !== userId) {
      return false;
    }
    this.decide({ outcome: "timed_out" }, null, now);
    return true;
  }

  /** The user's last socket is gone: drop them from the lobby, or start their grace mid-match. */
  userGone(userId: string, now: number) {
    if (connsOf(this.s, userId).length > 0) return;
    if (this.s.phase === "lobby") {
      this.s = { ...this.s, players: this.s.players.filter((p) => p.id !== userId) };
    } else {
      this.updatePlayer(userId, (p) => ({ ...p, connected: false }));
      const player = this.s.players.find((p) => p.id === userId);
      if (player && !player.out) this.timer(`grace:${userId}`, now + RECONNECT_GRACE_MS);
    }
    if (userId === this.s.hostId) this.handOverHost();
    if (Object.keys(this.s.conns).length === 0) {
      this.timer("empty", now + EMPTY_ROOM_CARD_MS);
      this.timer("expire", now + EMPTY_ROOM_EXPIRE_MS);
    }
    this.presence();
    this.lobby(now);
  }

  handOverHost() {
    const others = this.s.players.filter((p) => p.connected && p.id !== this.s.hostId);
    const next = electHost(others);
    if (next) this.s = { ...this.s, hostId: next };
  }

  // Messages

  /** Counts one inbound frame; false when it closed the connection for going over the cap. */
  counted(conn: ConnId, now: number): boolean {
    const c = this.s.conns[conn];
    if (!c) return false;
    const fresh = now - c.windowStart >= 1000;
    const windowCount = fresh ? 1 : c.windowCount + 1;
    const windowStart = fresh ? now : c.windowStart;
    this.s = { ...this.s, conns: { ...this.s.conns, [conn]: { ...c, windowStart, windowCount } } };
    if (windowCount <= MESSAGES_PER_SECOND_MAX) return true;
    this.close(conn, CLOSE_CODES.too_many_messages);
    this.userGone(c.userId, now);
    return false;
  }

  badFrame(conn: ConnId, reason: "too_large" | "invalid", now: number) {
    const c = this.s.conns[conn];
    if (!c) return;
    if (reason === "too_large") {
      this.close(conn, CLOSE_CODES.message_too_large);
      this.userGone(c.userId, now);
      return;
    }
    if (!this.counted(conn, now)) return;
    const invalidFrames = c.invalidFrames + 1;
    this.s = {
      ...this.s,
      dropped: this.s.dropped + 1,
      conns: { ...this.s.conns, [conn]: { ...(this.s.conns[conn] ?? c), invalidFrames } },
    };
    if (invalidFrames < INVALID_FRAMES_MAX) return;
    this.close(conn, CLOSE_CODES.too_many_messages);
    this.userGone(c.userId, now);
  }

  message(conn: ConnId, message: ClientMessage, now: number) {
    const c = this.s.conns[conn];
    if (!c || !this.counted(conn, now)) return;
    const from = c.userId;
    switch (message.type) {
      case "ready":
        if (this.s.phase !== "lobby") return;
        this.updatePlayer(from, (p) => ({ ...p, ready: message.ready }));
        this.presence();
        return;
      case "settings":
        return this.settings(conn, from, message.settings, now);
      case "start":
        return this.start(conn, from, now);
      case "leave":
        return this.leaveNow(from, now);
      case "stroke":
      case "guess": {
        const turn = this.s.turn;
        if (!turn || turn.decided || turn.turnId !== message.turnId || turn.holderId !== from)
          return;
        if (message.type === "stroke" && this.s.ops.length < OPS_KEPT_MAX) {
          // The holder resends its whole drawing after a reconnect; keep only ops past the last stored one.
          const last = this.s.ops.at(-1)?.seq ?? -1;
          const fresh = message.ops.filter((op) => op.seq > last);
          if (fresh.length > 0) this.s = { ...this.s, ops: [...this.s.ops, ...fresh] };
        }
        this.broadcast(message, conn);
        return;
      }
      case "submit":
        return this.submit(from, message, now);
      case "chat": {
        if (!this.s.settings.chatEnabled) return;
        const last = this.s.chatAt[from] ?? Number.NEGATIVE_INFINITY;
        if (now - last < CHAT_MIN_INTERVAL_MS) return;
        const player = this.s.players.find((p) => p.id === from);
        if (!player) return;
        this.s = { ...this.s, chatAt: { ...this.s.chatAt, [from]: now } };
        this.broadcast({
          type: "chat",
          from,
          handle: player.handle,
          text: filterText(message.text),
          at: now,
        });
        return;
      }
      case "sync_request": {
        const current = this.s.conns[conn];
        if (!current || now - current.lastSyncAt < SYNC_MIN_INTERVAL_MS) return;
        this.s = { ...this.s, conns: { ...this.s.conns, [conn]: { ...current, lastSyncAt: now } } };
        this.snapshot(conn, now);
        return;
      }
      case "power_up":
        return;
      case "rename":
        return this.rename(conn, from, message.handle, now);
    }
  }

  /**
   * A new display name: lobby only, at most once per `RENAME_MIN_INTERVAL_MS` a player, and never
   * another seat's name. Every refusal answers with its code so the client can say so.
   */
  rename(conn: ConnId, from: string, raw: string, now: number) {
    if (!this.s.players.some((p) => p.id === from)) return;
    if (this.s.phase !== "lobby") return this.error(conn, "rename_locked");
    const renameAt = this.s.renameAt ?? {};
    const last = renameAt[from];
    if (last !== undefined && now - last < RENAME_MIN_INTERVAL_MS) {
      return this.error(conn, "rename_too_soon");
    }
    const handle = cleanRoomHandle(raw);
    if (handle === null) return this.error(conn, "invalid_name");
    const others = this.s.players.filter((p) => p.id !== from).map((p) => p.handle);
    if (handleTaken(handle, others)) return this.error(conn, "name_taken");
    this.s = { ...this.s, renameAt: { ...renameAt, [from]: now } };
    this.updatePlayer(from, (p) => ({ ...p, handle }));
    this.presence();
    if (from === this.s.hostId) this.lobby(now);
    this.persist();
  }

  settings(conn: ConnId, from: string, next: RoomSettings, now: number) {
    if (from !== this.s.hostId) return this.error(conn, "not_host");
    if (this.s.phase !== "lobby") return this.error(conn, "settings_locked");
    const parsed = roomSettingsSchema.safeParse(next);
    const known = new Set(this.deps.themes.map((t) => t.id));
    if (
      !parsed.success ||
      !parsed.data.categoryPool.every((id) => known.has(id)) ||
      parsed.data.maxPlayers < present(this.s).length
    ) {
      return this.error(conn, "invalid_settings");
    }
    const settings = parsed.data;
    const wasPublic = this.s.settings.visibility === "public";
    if (settings.visibility === "public" && (!wasPublic || this.s.name === null)) {
      this.fx.push({ kind: "reserve", conn, settings });
      return;
    }
    this.s = { ...this.s, settings };
    if (wasPublic && settings.visibility === "private") this.unlist();
    this.broadcast({ type: "settings", settings });
    this.lobby(now);
    this.persist();
  }

  reserved(conn: ConnId | null, settings: RoomSettings, name: string | null, now: number) {
    if (this.s.phase === "lobby" || conn === null) {
      const applied: RoomSettings =
        name === null ? { ...settings, visibility: "private" } : settings;
      const changed = JSON.stringify(applied) !== JSON.stringify(this.s.settings);
      this.s = { ...this.s, settings: applied, name };
      if (changed) this.broadcast({ type: "settings", settings: applied });
    }
    if (name === null) {
      const to = conn ?? connsOf(this.s, this.s.hostId)[0];
      if (to) this.error(to, "public_rooms_full");
    } else {
      this.s = { ...this.s, lobbyAt: Number.NEGATIVE_INFINITY, wentPrivate: false };
      this.lobby(now);
    }
    this.persist();
  }

  // Match flow

  start(conn: ConnId, from: string, now: number) {
    if (from !== this.s.hostId) return this.error(conn, "not_host");
    if (this.s.phase !== "lobby") return this.error(conn, "settings_locked");
    const here = this.s.players.filter((p) => p.connected);
    if (here.length < 2 || here.some((p) => p.id !== this.s.hostId && !p.ready)) {
      return this.error(conn, "cannot_start");
    }
    const pool = this.pool();
    if (pool.length !== this.s.settings.categoryPool.length || poolProblem(pool, here.length)) {
      return this.error(conn, "pool_too_small");
    }
    const order = [...here]
      .sort((a, b) => a.joinedAt - b.joinedAt || (a.id < b.id ? -1 : 1))
      .map((p) => p.id);
    const { startingLives } = this.s.settings;
    this.s = {
      ...this.s,
      phase: "playing",
      matchId: uuidFrom(this.deps.random),
      order,
      tombstones: [],
      usedThemeIds: [],
      turn: null,
      turnCount: 0,
      players: here.map((p) => ({
        ...p,
        hearts: startingLives,
        points: 0,
        answers: 0,
        out: false,
        ready: false,
      })),
    };
    this.presence();
    this.lobby(now);
    this.nextTurn(now);
  }

  pool(): RoomTheme[] {
    const byId = new Map(this.deps.themes.map((t) => [t.id, t]));
    return this.s.settings.categoryPool.flatMap((id) => byId.get(id) ?? []);
  }

  living(): Set<string> {
    return new Set(this.s.players.filter((p) => !p.out && p.hearts > 0).map((p) => p.id));
  }

  nextTurn(now: number) {
    const previous = this.s.turn;
    const next = nextHolder(this.s.order, this.living(), previous?.holderId ?? null);
    if (!next) return this.checkEnd(now, false);
    let lap = previous?.lap ?? 0;
    if (next.wrapped) {
      lap += 1;
      const living = this.living();
      this.s = {
        ...this.s,
        players: this.s.players.map((p) =>
          living.has(p.id) ? addPoints(p, SURVIVAL_POINTS_PER_LAP, this.s.settings) : p,
        ),
      };
      if (this.checkEnd(now, false)) return;
    }
    const step = nextCategory(
      {
        themeId: previous?.themeId ?? null,
        usedThemeIds: this.s.usedThemeIds,
        tombstones: this.s.tombstones,
      },
      this.pool(),
      this.deps.random,
    );
    if (step.kind === "exhausted") {
      this.checkEnd(now, true);
      return;
    }
    const { theme } = step;
    const classes = theme.classes.map((c) => c.label);
    if (step.kind === "category_change") {
      this.s = { ...this.s, usedThemeIds: [...this.s.usedThemeIds, theme.id] };
      if (previous) {
        this.broadcast({
          type: "category_change",
          themeId: theme.id,
          prompt: theme.prompt,
          classes,
        });
      }
    }
    const length = fuseMs(this.s.settings, lap);
    const turnCount = this.s.turnCount + 1;
    const turn: MachineTurn = {
      turnId: `${this.s.matchId?.slice(0, 8) ?? "match"}-${turnCount}`,
      holderId: next.holderId,
      themeId: theme.id,
      prompt: theme.prompt,
      classes,
      lap,
      fuseMs: length,
      seq: this.s.nextSeq,
      powerUpUsed: false,
      decided: false,
      deadline: now + length,
    };
    const nonces = Object.fromEntries(Object.entries(this.s.nonces).filter(([, exp]) => exp > now));
    this.s = { ...this.s, turn, turnCount, nextSeq: this.s.nextSeq + 1, ops: [], nonces };
    this.broadcast({ type: "turn_start", ...wireTurn(turn) });
    this.timer("fuse", turn.deadline);
    this.persist();
  }

  submit(from: string, message: MessageOf<ClientMessage, "submit">, now: number) {
    const turn = this.s.turn;
    const decision = decideSubmit(
      { turn, tombstones: this.s.tombstones },
      { from, turnId: message.turnId, label: message.label },
    );
    if (decision.kind === "ignored" || !turn) return;
    if (decision.kind === "rejected") {
      for (const conn of connsOf(this.s, from)) {
        this.send(conn, { type: "submit_rejected", turnId: turn.turnId, reason: decision.reason });
      }
      return;
    }
    const tier = this.pool()
      .find((t) => t.id === turn.themeId)
      ?.classes.find((c) => c.label === decision.label)?.tier;
    this.s = { ...this.s, tombstones: [...this.s.tombstones, decision.label] };
    this.decide({ outcome: "confirmed", tier: tier ?? 1 }, decision.label, now);
  }

  decide(
    result: { outcome: "confirmed"; tier: 1 | 2 | 3 | 4 | 5 | 6 } | { outcome: "timed_out" },
    label: string | null,
    now: number,
  ) {
    const turn = this.s.turn;
    if (!turn) return;
    this.s = { ...this.s, turn: { ...turn, decided: true, deadline: null } };
    this.timer("fuse", null);
    this.updatePlayer(turn.holderId, (p) =>
      p.out ? p : applyTurnResult(p, result, this.s.settings),
    );
    const players = this.s.players;
    this.broadcast({
      type: "turn_result",
      turnId: turn.turnId,
      outcome: result.outcome,
      tombstone: label,
      points: Object.fromEntries(players.map((p) => [p.id, p.points])),
      hearts: Object.fromEntries(players.map((p) => [p.id, p.hearts])),
      out: players.filter((p) => p.out).map((p) => p.id),
      standings: rankStandings(players),
    });
    this.persist();
    if (!this.checkEnd(now, false)) this.timer("pause", now + TURN_PAUSE_MS);
  }

  /** Ends the match when `evaluateEnd` says so. Returns true when it ended. */
  checkEnd(now: number, poolExhausted: boolean): boolean {
    if (this.s.phase !== "playing") return false;
    const end = evaluateEnd(this.s.players, this.s.settings, poolExhausted);
    if (!end.ended) return false;
    const matchId = this.s.matchId ?? uuidFrom(this.deps.random);
    this.broadcast({
      type: "match_end",
      matchId,
      reason: end.reason,
      winnerId: end.winnerId,
      standings: end.standings,
    });
    const anyoneHere = Object.keys(this.s.conns).length > 0;
    if (end.winnerId && anyoneHere && end.standings.length >= 2) {
      this.fx.push({
        kind: "result",
        body: {
          matchId,
          roomCode: this.s.code,
          endedAt: new Date(now).toISOString(),
          winnerId: end.winnerId,
          standings: end.standings.map((s) => ({
            playerId: s.playerId,
            handle: s.handle,
            linked: s.linked,
            points: s.points,
            answers: s.answers,
            placement: s.place,
          })),
        },
      });
    }
    for (const timer of Object.keys(this.s.timers) as TimerKind[]) {
      if (timer === "fuse" || timer === "pause" || timer.startsWith("grace:"))
        this.timer(timer, null);
    }
    this.s = {
      ...this.s,
      phase: "lobby",
      matchId,
      turn: null,
      ops: [],
      order: [],
      players: this.s.players
        .filter((p) => p.connected)
        .map((p) => ({ ...p, ready: false, out: false, hearts: this.s.settings.startingLives })),
    };
    this.presence();
    this.lobby(now);
    this.persist();
    return true;
  }

  deadline(timer: TimerKind, now: number) {
    const at = this.s.timers[timer];
    if (at === undefined || at > now) return;
    this.timer(timer, null);
    if (timer === "fuse") {
      const turn = this.s.turn;
      if (turn && !turn.decided) this.decide({ outcome: "timed_out" }, null, now);
    } else if (timer === "pause") {
      if (this.s.phase === "playing") this.nextTurn(now);
    } else if (timer === "lobby") {
      this.s = { ...this.s, lobbyAt: Number.NEGATIVE_INFINITY };
      this.lobby(now);
    } else if (timer === "empty") {
      if (Object.keys(this.s.conns).length === 0 && this.s.name !== null) this.unlistEmpty();
      this.persist();
    } else if (timer === "expire") {
      if (Object.keys(this.s.conns).length === 0) this.fx.push({ kind: "destroy" });
    } else {
      const userId = timer.slice("grace:".length);
      this.updatePlayer(userId, (p) => ({ ...p, out: true }));
      if (userId === this.s.hostId) this.handOverHost();
      this.presence();
      this.lobby(now);
      if (!this.passTurnOf(userId, now) && !this.checkEnd(now, false)) this.persist();
    }
  }

  restart(now: number) {
    const turn = this.s.turn;
    if (this.s.phase !== "playing" || !turn || turn.decided) return;
    const length = fuseMs(this.s.settings, turn.lap);
    const restarted: MachineTurn = {
      ...turn,
      fuseMs: length,
      seq: this.s.nextSeq,
      deadline: now + length,
    };
    this.s = { ...this.s, turn: restarted, nextSeq: this.s.nextSeq + 1, ops: [] };
    this.broadcast({ type: "turn_start", ...wireTurn(restarted) });
    this.timer("fuse", restarted.deadline);
    this.persist();
  }

  // Power-ups

  proof(conn: ConnId, turnId: string, proof: ProofResult, now: number) {
    const c = this.s.conns[conn];
    if (!c || !this.counted(conn, now)) return;
    const reject = (reason: PowerUpRejectReason, nonce: string | null) => {
      this.send(conn, { type: "power_up_rejected", turnId, reason });
      if (nonce && (POWER_UP_VOID_REASONS as readonly string[]).includes(reason)) {
        this.fx.push({
          kind: "void",
          body: { nonce, reason: reason as PowerUpVoidBody["reason"] },
        });
      }
    };
    if (!proof.ok) return reject(proof.reason, proof.nonce);
    const { claims } = proof;
    const turn = this.s.turn;
    if (this.s.nonces[claims.nonce] !== undefined) return reject("replayed", null);
    if (claims.sub !== c.userId) return reject("wrong_player", claims.nonce);
    if (claims.room !== this.s.code) return reject("wrong_room", claims.nonce);
    if (!turn || turn.decided || claims.turn !== turn.turnId || turnId !== turn.turnId) {
      return reject("wrong_turn", claims.nonce);
    }
    if (turn.holderId !== c.userId) return reject("not_holder", claims.nonce);
    if (!POWER_UP_DEFS[claims.pu].modes.includes("room"))
      return reject("not_allowed", claims.nonce);
    if (turn.powerUpUsed) return reject("power_up_limit", claims.nonce);
    const length = fuseMs(this.s.settings, turn.lap);
    const reset: MachineTurn = {
      ...turn,
      fuseMs: length,
      seq: this.s.nextSeq,
      powerUpUsed: true,
      deadline: now + length,
    };
    this.s = {
      ...this.s,
      turn: reset,
      nextSeq: this.s.nextSeq + 1,
      nonces: { ...this.s.nonces, [claims.nonce]: claims.exp },
    };
    this.broadcast({
      type: "power_up_applied",
      turnId: turn.turnId,
      playerId: c.userId,
      powerUpId: claims.pu,
      fuseMs: length,
      seq: reset.seq,
    });
    this.timer("fuse", reset.deadline);
    this.persist();
  }

  // Admin

  closeRoom() {
    this.broadcast({ type: "error", code: "room_closed" });
    for (const conn of Object.keys(this.s.conns)) this.close(conn, CLOSE_CODES.room_closed);
    this.fx.push({ kind: "lobby", card: null });
    this.fx.push({ kind: "destroy" });
  }

  kick(userId: string, now: number) {
    this.s = { ...this.s, kicked: [...new Set([...this.s.kicked, userId])] };
    for (const conn of connsOf(this.s, userId)) this.close(conn, CLOSE_CODES.kicked);
    if (this.s.timers[`grace:${userId}`] !== undefined) this.timer(`grace:${userId}`, null);
    if (this.s.phase === "lobby") {
      this.s = { ...this.s, players: this.s.players.filter((p) => p.id !== userId) };
    } else {
      this.updatePlayer(userId, (p) => ({ ...p, out: true, connected: false }));
    }
    if (userId === this.s.hostId) this.handOverHost();
    this.presence();
    this.lobby(now);
    if (!this.checkEnd(now, false)) this.persist();
  }
}
