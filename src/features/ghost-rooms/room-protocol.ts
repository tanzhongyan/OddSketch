/**
 * The Durable Object WebSocket protocol, as the frontend needs it.
 *
 * REPLACE WITH THE CONTRACT PACKAGE: fe-be-contract tasks 3 to 8 (room-messages, room-state,
 * settings, channel) are blocked on K1 to K3. Until they land, this is the one place the room
 * message, state and settings types live. Every other ghost-rooms file imports from here, so
 * swapping in `@repo/shared/contract` is a change to this file alone. The shapes follow
 * `.kiro/specs/fe-be-contract/design.md` (WebSocket unions) and room-realtime-do R1.
 */
import { z } from "zod";

export const PROTOCOL_VERSION = 1;

export const CHAT_MAX_LENGTH = 140;
export const HANDLE_MAX_LENGTH = 40;

export const roomCodeSchema = z.string().regex(/^[A-Z]{4}$/);
const idSchema = z.string().min(1).max(64);
const labelSchema = z.string().min(1).max(64);
const confidenceSchema = z.number().min(0).max(1);

/** Bounds and defaults of room-settings-and-rules R1, the single copy for forms and parsing. */
export const SETTING_LIMITS = {
  maxPlayers: { min: 2, max: 8, default: 8 },
  startingLives: { min: 1, max: 5, default: 2 },
  maxLives: { min: 1, max: 5, default: 3 },
  fuseSeconds: { min: 8, max: 30, default: 15 },
  fuseShrinkSeconds: { min: 0, max: 3, default: 1 },
  healPoints: { min: 100, max: 1000, default: 300 },
  maxPoints: { min: 500, max: 5000 },
} as const;

const intIn = (limit: { min: number; max: number }) =>
  z.number().int().min(limit.min).max(limit.max);

export const roomSettingsSchema = z
  .strictObject({
    visibility: z.enum(["public", "private"]).default("public"),
    maxPlayers: intIn(SETTING_LIMITS.maxPlayers).default(SETTING_LIMITS.maxPlayers.default),
    startingLives: intIn(SETTING_LIMITS.startingLives).default(
      SETTING_LIMITS.startingLives.default,
    ),
    maxLives: intIn(SETTING_LIMITS.maxLives).default(SETTING_LIMITS.maxLives.default),
    fuseSeconds: intIn(SETTING_LIMITS.fuseSeconds).default(SETTING_LIMITS.fuseSeconds.default),
    fuseShrinkSeconds: intIn(SETTING_LIMITS.fuseShrinkSeconds).default(
      SETTING_LIMITS.fuseShrinkSeconds.default,
    ),
    healPoints: intIn(SETTING_LIMITS.healPoints)
      .nullable()
      .default(SETTING_LIMITS.healPoints.default),
    maxPoints: intIn(SETTING_LIMITS.maxPoints).nullable().default(null),
    categoryPool: z.array(idSchema).min(1).max(64),
    chatEnabled: z.boolean().default(true),
  })
  .refine((s) => s.maxLives >= s.startingLives, { path: ["maxLives"] });

export type RoomSettings = z.infer<typeof roomSettingsSchema>;

/** Defaults for a new room, with the given category pool (at least one id). */
export function defaultRoomSettings(categoryPool: readonly string[]): RoomSettings {
  return { ...roomSettingsSchema.parse({ categoryPool: [...categoryPool] }) };
}

const playerSchema = z.object({
  id: idSchema,
  handle: z.string().max(200),
  character: z.string().max(64),
  hearts: z.number().int().min(0).max(5),
  points: z.number().int().min(0),
  answers: z.number().int().min(0),
  ready: z.boolean(),
  out: z.boolean(),
  connected: z.boolean(),
  linked: z.boolean(),
});

const turnSchema = z.object({
  turnId: idSchema,
  holderId: idSchema,
  themeId: idSchema,
  prompt: z.string().max(200),
  classes: z.array(labelSchema).max(64),
  lap: z.number().int().min(0),
  fuseMs: z.number().int().min(0),
  seq: z.number().int().min(0),
});

const standingSchema = z.object({
  playerId: idSchema,
  handle: z.string().max(200),
  place: z.number().int().min(1),
  points: z.number().int().min(0),
  answers: z.number().int().min(0),
  linked: z.boolean(),
});

export const lobbyCardSchema = z.object({
  code: roomCodeSchema,
  hostHandle: z.string().max(200),
  playerCount: z.number().int().min(0),
  maxPlayers: z.number().int().min(2),
  poolSize: z.number().int().min(1),
  phase: z.enum(["lobby", "playing"]),
});

const errorCodeSchema = z.enum([
  "settings_locked",
  "not_host",
  "cannot_start",
  "room_full",
  "room_gone",
  "invalid_settings",
  "rate_limited",
]);

const phaseSchema = z.enum(["lobby", "playing", "results"]);

const snapshotSchema = z.object({
  code: roomCodeSchema,
  phase: phaseSchema,
  hostId: idSchema,
  settings: roomSettingsSchema,
  players: z.array(playerSchema).max(8),
  tombstones: z.array(labelSchema),
  turn: turnSchema.nullable(),
  fuseRemainingMs: z.number().int().min(0).nullable(),
  /** Validated with canvas-engine `validateDrawing` before use; never trusted as typed. */
  strokes: z.array(z.unknown()),
  nextSeq: z.number().int().min(0),
});

const guessShape = {
  type: z.literal("guess"),
  turnId: idSchema,
  label: labelSchema.optional(),
  confidence: confidenceSchema.optional(),
  cleared: z.literal(true).optional(),
};
const guessComplete = (g: { label?: string; confidence?: number; cleared?: true }) =>
  g.cleared === true || (g.label !== undefined && g.confidence !== undefined);

export const serverMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("hello"),
    protocolVersion: z.number().int(),
    playerId: idSchema,
    hostId: idSchema,
  }),
  z.object({ type: z.literal("snapshot"), ...snapshotSchema.shape }),
  z.object({
    type: z.literal("presence"),
    players: z.array(playerSchema).max(8),
    hostId: idSchema,
  }),
  z.object({ type: z.literal("settings"), settings: roomSettingsSchema }),
  z.object({ type: z.literal("turn_start"), ...turnSchema.shape }),
  z.object({
    type: z.literal("stroke"),
    turnId: idSchema,
    seq: z.number().int().min(0),
    ops: z.array(z.unknown()).max(64),
  }),
  z.object(guessShape).refine(guessComplete),
  z.object({
    type: z.literal("chat"),
    from: idSchema,
    handle: z.string().max(200),
    text: z.string().min(1).max(CHAT_MAX_LENGTH),
    at: z.number(),
  }),
  z.object({
    type: z.literal("submit_rejected"),
    turnId: idSchema,
    reason: z.literal("off_theme"),
  }),
  z.object({
    type: z.literal("turn_result"),
    turnId: idSchema,
    outcome: z.enum(["confirmed", "timed_out"]),
    tombstone: labelSchema.nullable(),
    points: z.record(z.string(), z.number().int().min(0)),
    hearts: z.record(z.string(), z.number().int().min(0)),
    out: z.array(idSchema),
    standings: z.array(standingSchema),
  }),
  z.object({
    type: z.literal("category_change"),
    themeId: idSchema,
    prompt: z.string().max(200),
    classes: z.array(labelSchema).max(64),
  }),
  z.object({
    type: z.literal("match_end"),
    matchId: idSchema,
    reason: z.enum(["last_standing", "max_points", "pool_exhausted"]),
    winnerId: idSchema.nullable(),
    standings: z.array(standingSchema),
  }),
  z.object({
    type: z.literal("match_credited"),
    matchId: idSchema,
    credited: z.record(z.string(), z.number().int().min(0)),
  }),
  z.object({ type: z.literal("error"), code: errorCodeSchema }),
]);

export const clientMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready"), ready: z.boolean() }),
  z.object({ type: z.literal("settings"), settings: roomSettingsSchema }),
  z.object({ type: z.literal("start") }),
  z.object({
    type: z.literal("stroke"),
    turnId: idSchema,
    seq: z.number().int().min(0),
    ops: z.array(z.unknown()).max(64),
  }),
  z.object(guessShape).refine(guessComplete),
  z.object({
    type: z.literal("submit"),
    turnId: idSchema,
    label: labelSchema,
    confidence: confidenceSchema,
  }),
  z.object({ type: z.literal("chat"), text: z.string().min(1).max(CHAT_MAX_LENGTH) }),
  z.object({ type: z.literal("sync_request"), fromSeq: z.number().int().min(0) }),
]);

export const lobbyMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hello"), protocolVersion: z.number().int() }),
  z.object({ type: z.literal("lobby_cards"), cards: z.array(lobbyCardSchema).max(200) }),
  z.object({ type: z.literal("lobby_card"), card: lobbyCardSchema }),
  z.object({ type: z.literal("lobby_remove"), code: roomCodeSchema }),
]);

export type ServerMessage = z.infer<typeof serverMessageSchema>;
export type ClientMessage = z.infer<typeof clientMessageSchema>;
export type LobbyMessage = z.infer<typeof lobbyMessageSchema>;
export type LobbyCard = z.infer<typeof lobbyCardSchema>;
export type Player = z.infer<typeof playerSchema>;
export type Turn = z.infer<typeof turnSchema>;
export type Standing = z.infer<typeof standingSchema>;
export type RoomSnapshot = z.infer<typeof snapshotSchema>;
export type RoomErrorCode = z.infer<typeof errorCodeSchema>;
export type RoomPhase = z.infer<typeof phaseSchema>;
export type MessageOf<M extends { type: string }, T extends M["type"]> = Extract<M, { type: T }>;

/** Byte caps per message type, checked before parsing. Large drawings only come in a snapshot. */
const SIZE_CAPS: Partial<Record<string, number>> = { snapshot: 143_360, stroke: 8_192 };
const DEFAULT_SIZE_CAP = 8_192;
const MAX_TEXT_LENGTH = 143_360;

/** Parses JSON text against a union. Returns null for anything oversized, malformed or off schema. */
export function parseMessage<S extends z.ZodType>(schema: S, text: unknown): z.infer<S> | null {
  if (typeof text !== "string" || text.length > MAX_TEXT_LENGTH) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const type = (raw as { type?: unknown } | null)?.type;
  const cap = (typeof type === "string" ? SIZE_CAPS[type] : undefined) ?? DEFAULT_SIZE_CAP;
  if (new TextEncoder().encode(text).length > cap) return null;
  const parsed = schema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export type ChannelStatus = "connecting" | "open" | "reconnecting" | "closed" | "outdated";

/** One typed message pipe. The WebSocket transport and the scripted fake both implement it. */
export interface ChannelLike<Send, Receive> {
  send(message: Send): void;
  onMessage(listener: (message: Receive) => void): () => void;
  onStatus(listener: (status: ChannelStatus) => void): () => void;
  close(): void;
}

export type RoomChannel = ChannelLike<ClientMessage, ServerMessage>;
export type LobbyChannel = ChannelLike<never, LobbyMessage>;
