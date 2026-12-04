import { z } from "zod";
import { canvasOpSchema } from "./drawing";
import { ROOM_ERROR_CODES, SUBMIT_REJECT_REASONS } from "./errors";
import { labelSchema, roomCodeSchema, themeIdSchema, userIdSchema } from "./ids";
import { POWER_UP_REJECT_REASONS, POWERUP_PROOF_MAX_CHARS, powerUpIdSchema } from "./power-ups";
import { PUBLIC_ROOMS_MAX } from "./rates";
import { roomSettingsSchema } from "./room-settings";
import {
  CHAT_MAX_CHARS,
  HANDLE_MAX_CHARS,
  lobbyCardSchema,
  playerSchema,
  roomSnapshotSchema,
  standingSchema,
  turnIdSchema,
  turnSchema,
} from "./room-state";

/**
 * Version of the room and lobby WebSocket protocol. Bump it in the pull request that changes a
 * message so old clients cannot parse it; `room-messages.protocol.json` shows the change in review.
 */
export const PROTOCOL_VERSION = 1;

/** Most canvas ops in one `stroke` batch. One batch covers `STROKE_BATCH_MS` of drawing. */
export const STROKE_OPS_MAX = 32;

const count = z.number().int().min(0);
const confidenceSchema = z.number().min(0).max(1);
const players = z.array(playerSchema).max(8);
const standings = z.array(standingSchema).max(8);
const byPlayer = z.record(userIdSchema, count);

const strokeBody = {
  type: z.literal("stroke"),
  turnId: turnIdSchema,
  seq: count,
  ops: z.array(canvasOpSchema).min(1).max(STROKE_OPS_MAX),
};

/** The Holder's top-1 guess, or `cleared` when the canvas is empty again. */
const guessMessageSchema = z
  .strictObject({
    type: z.literal("guess"),
    turnId: turnIdSchema,
    label: labelSchema.optional(),
    confidence: confidenceSchema.optional(),
    cleared: z.literal(true).optional(),
  })
  .refine(
    (guess) =>
      guess.cleared === true
        ? guess.label === undefined && guess.confidence === undefined
        : guess.label !== undefined && guess.confidence !== undefined,
    { message: "A guess has a label and a confidence, or is cleared" },
  );

export const clientMessageSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("ready"), ready: z.boolean() }),
  z.strictObject({ type: z.literal("settings"), settings: roomSettingsSchema }),
  z.strictObject({ type: z.literal("start") }),
  z.strictObject({ type: z.literal("leave") }),
  z.strictObject(strokeBody),
  guessMessageSchema,
  z.strictObject({
    type: z.literal("submit"),
    turnId: turnIdSchema,
    label: labelSchema,
    confidence: confidenceSchema,
  }),
  z.strictObject({ type: z.literal("chat"), text: z.string().min(1).max(CHAT_MAX_CHARS) }),
  z.strictObject({ type: z.literal("sync_request"), fromSeq: count }),
  z.strictObject({
    type: z.literal("power_up"),
    turnId: turnIdSchema,
    /** The Purchase_Proof that `powerups.use` returned for this turn. */
    proof: z.string().min(1).max(POWERUP_PROOF_MAX_CHARS),
  }),
  /** The player's new display name; the Room object cleans it with `cleanRoomHandle`. */
  z.strictObject({ type: z.literal("rename"), handle: z.string().min(1).max(HANDLE_MAX_CHARS) }),
]);

export const MATCH_END_REASONS = [
  "last_standing",
  "max_points",
  "nobody_left",
  "pool_exhausted",
] as const;

export const serverMessageSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("hello"),
    protocolVersion: z.number().int().min(1),
    playerId: userIdSchema,
    hostId: userIdSchema,
  }),
  z.strictObject({ type: z.literal("snapshot"), ...roomSnapshotSchema.shape }),
  z.strictObject({ type: z.literal("presence"), players, hostId: userIdSchema }),
  z.strictObject({ type: z.literal("settings"), settings: roomSettingsSchema }),
  z.strictObject({ type: z.literal("turn_start"), ...turnSchema.shape }),
  z.strictObject(strokeBody),
  guessMessageSchema,
  z.strictObject({
    type: z.literal("chat"),
    from: userIdSchema,
    handle: z.string().min(1).max(HANDLE_MAX_CHARS),
    text: z.string().min(1).max(CHAT_MAX_CHARS),
    /** Epoch milliseconds on the Room object's clock. */
    at: count,
  }),
  z.strictObject({
    type: z.literal("submit_rejected"),
    turnId: turnIdSchema,
    reason: z.enum(SUBMIT_REJECT_REASONS),
  }),
  z.strictObject({
    type: z.literal("turn_result"),
    turnId: turnIdSchema,
    outcome: z.enum(["confirmed", "timed_out"]),
    tombstone: labelSchema.nullable(),
    /** In-match points of every player after the turn, by player id. */
    points: byPlayer,
    /** Hearts of every player after the turn, by player id. */
    hearts: byPlayer,
    out: z.array(userIdSchema).max(8),
    standings,
  }),
  z.strictObject({
    type: z.literal("category_change"),
    themeId: themeIdSchema,
    prompt: turnSchema.shape.prompt,
    classes: turnSchema.shape.classes,
  }),
  z.strictObject({
    type: z.literal("match_end"),
    matchId: z.uuid(),
    reason: z.enum(MATCH_END_REASONS),
    /** Null when the match ends with nobody left. */
    winnerId: userIdSchema.nullable(),
    standings,
  }),
  z.strictObject({
    type: z.literal("match_credited"),
    matchId: z.uuid(),
    credited: z.array(z.strictObject({ playerId: userIdSchema, points: count })).max(8),
  }),
  z.strictObject({
    type: z.literal("power_up_applied"),
    turnId: turnIdSchema,
    playerId: userIdSchema,
    powerUpId: powerUpIdSchema,
    /** The refilled fuse, counted from `seq`. */
    fuseMs: z.number().int().min(1),
    seq: count,
  }),
  z.strictObject({
    type: z.literal("power_up_rejected"),
    turnId: turnIdSchema,
    reason: z.enum(POWER_UP_REJECT_REASONS),
  }),
  z.strictObject({ type: z.literal("error"), code: z.enum(ROOM_ERROR_CODES) }),
]);

export const lobbyMessageSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("hello"), protocolVersion: z.number().int().min(1) }),
  z.strictObject({
    type: z.literal("lobby_cards"),
    cards: z.array(lobbyCardSchema).max(PUBLIC_ROOMS_MAX),
  }),
  z.strictObject({ type: z.literal("lobby_card"), card: lobbyCardSchema }),
  z.strictObject({ type: z.literal("lobby_remove"), code: roomCodeSchema }),
]);

export type ClientMessage = z.infer<typeof clientMessageSchema>;
export type ServerMessage = z.infer<typeof serverMessageSchema>;
export type LobbyMessage = z.infer<typeof lobbyMessageSchema>;
export type MessageType = ClientMessage["type"] | ServerMessage["type"] | LobbyMessage["type"];
export type MessageOf<M extends { type: string }, T extends M["type"]> = Extract<M, { type: T }>;

/**
 * UTF-8 byte cap per message `type`, checked before the JSON is parsed. A Room object closes a
 * connection that passes its cap with `message_too_large`. Only a snapshot carries a whole drawing.
 */
export const MESSAGE_SIZE_CAPS = {
  ready: 256,
  settings: 2048,
  start: 256,
  leave: 256,
  stroke: 8192,
  guess: 512,
  submit: 512,
  chat: 1024,
  sync_request: 256,
  power_up: 1024,
  rename: 256,
  hello: 512,
  snapshot: 196_608,
  presence: 8192,
  turn_start: 8192,
  submit_rejected: 512,
  turn_result: 8192,
  category_change: 8192,
  match_end: 4096,
  match_credited: 2048,
  power_up_applied: 512,
  power_up_rejected: 512,
  error: 256,
  lobby_cards: 65_536,
  lobby_card: 2048,
  lobby_remove: 256,
} as const satisfies Record<MessageType, number>;

const LARGEST_CAP = Math.max(...Object.values(MESSAGE_SIZE_CAPS));

export type ReadResult<T> =
  | { ok: true; message: T }
  | { ok: false; reason: "too_large" | "invalid" };

/**
 * Reads one WebSocket text frame against a union. `too_large` means the frame passed the cap of its
 * type (or every cap); `invalid` covers non-text, bad JSON and anything off schema. Never throws.
 */
export function readMessage<S extends z.ZodType>(union: S, raw: unknown): ReadResult<z.output<S>> {
  if (typeof raw !== "string") return { ok: false, reason: "invalid" };
  const bytes = new TextEncoder().encode(raw).length;
  if (bytes > LARGEST_CAP) return { ok: false, reason: "too_large" };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { ok: false, reason: "invalid" };
  }
  const type =
    typeof value === "object" && value !== null ? (value as { type?: unknown }).type : null;
  if (typeof type === "string" && Object.hasOwn(MESSAGE_SIZE_CAPS, type)) {
    if (bytes > MESSAGE_SIZE_CAPS[type as MessageType]) return { ok: false, reason: "too_large" };
  }
  const parsed = union.safeParse(value);
  return parsed.success ? { ok: true, message: parsed.data } : { ok: false, reason: "invalid" };
}

/** The parsed message, or null for anything oversized, malformed or off schema. Never throws. */
export function parseMessage<S extends z.ZodType>(union: S, raw: unknown): z.output<S> | null {
  const result = readMessage(union, raw);
  return result.ok ? result.message : null;
}
