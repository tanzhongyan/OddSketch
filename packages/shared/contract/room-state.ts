import { z } from "zod";
import { drawingSchema } from "./drawing";
import { cosmeticIdSchema, labelSchema, roomCodeSchema, themeIdSchema, userIdSchema } from "./ids";
import { roomSettingsSchema, SETTING_LIMITS } from "./room-settings";

/** Most hearts a player can hold: the top of the lives setting. */
export const HEARTS_MAX = SETTING_LIMITS.lives.max;
/** Longest player handle, the same as the profile handle. */
export const HANDLE_MAX_CHARS = 40;
/** Room chat line limit. */
export const CHAT_MAX_CHARS = 140;

const count = z.number().int().min(0);
const handleSchema = z.string().min(1).max(HANDLE_MAX_CHARS);

export const roomPhaseSchema = z.enum(["lobby", "playing", "ended"]);

/** One turn of one room. The Room object mints it; clients only echo it back. */
export const turnIdSchema = z.string().min(1).max(64);

export const playerSchema = z.strictObject({
  id: userIdSchema,
  handle: handleSchema,
  character: cosmeticIdSchema,
  pen: cosmeticIdSchema,
  hearts: z.number().int().min(0).max(HEARTS_MAX),
  points: count,
  answers: count,
  ready: z.boolean(),
  connected: z.boolean(),
  out: z.boolean(),
  /** Epoch milliseconds; the last standings tie-break before the user id. */
  joinedAt: count,
  /** False for a guest. Only linked players are credited at match end. */
  linked: z.boolean(),
});

export const turnSchema = z.strictObject({
  turnId: turnIdSchema,
  holderId: userIdSchema,
  themeId: themeIdSchema,
  prompt: z.string().min(1).max(200),
  classes: z.array(labelSchema).min(1).max(64),
  lap: count,
  fuseMs: z.number().int().min(1),
  /** Server sequence number when the turn (or its fuse reset) started. */
  seq: count,
  powerUpUsed: z.boolean(),
});

export const standingSchema = z.strictObject({
  playerId: userIdSchema,
  handle: handleSchema,
  place: z.number().int().min(1).max(SETTING_LIMITS.maxPlayers.max),
  points: count,
  answers: count,
  linked: z.boolean(),
});

export const roomSnapshotSchema = z.strictObject({
  code: roomCodeSchema,
  phase: roomPhaseSchema,
  hostId: userIdSchema,
  settings: roomSettingsSchema,
  players: z.array(playerSchema).max(SETTING_LIMITS.maxPlayers.max),
  tombstones: z.array(labelSchema),
  turn: turnSchema.nullable(),
  fuseRemainingMs: count.nullable(),
  strokes: drawingSchema,
  nextSeq: count,
});

export const lobbyCardSchema = z.strictObject({
  code: roomCodeSchema,
  hostHandle: handleSchema,
  playerCount: z.number().int().min(0).max(SETTING_LIMITS.maxPlayers.max),
  maxPlayers: z
    .number()
    .int()
    .min(SETTING_LIMITS.maxPlayers.min)
    .max(SETTING_LIMITS.maxPlayers.max),
  poolSize: z.number().int().min(1),
  phase: roomPhaseSchema,
});

export type RoomPhase = z.infer<typeof roomPhaseSchema>;
export type TurnId = z.infer<typeof turnIdSchema>;
export type Player = z.infer<typeof playerSchema>;
export type Turn = z.infer<typeof turnSchema>;
export type Standing = z.infer<typeof standingSchema>;
export type RoomSnapshot = z.infer<typeof roomSnapshotSchema>;
export type LobbyCard = z.infer<typeof lobbyCardSchema>;
