import { z } from "zod";
import { canvasOpSchema } from "~/features/canvas-engine";
import { type RoomSettings, roomSettingsSchema, type UserId } from "./settings";

export const EVENT_NAMES = [
  "stroke",
  "guesses",
  "answer",
  "turn_start",
  "turn_result",
  "match_end",
  "chat",
  "sync_request",
  "sync_reply",
] as const;

export type EventName = (typeof EVENT_NAMES)[number];

export const MAX_MESSAGE_BYTES = 8192;
export const MAX_SYNC_REPLY_BYTES = 143360;

const envelope = {
  v: z.literal(1),
  from: z.string().min(1),
  matchId: z.string().nullable(),
};

const confidence = z.number().min(0).max(1);
const themeRefSchema = z.object({
  id: z.string().min(1),
  prompt: z.string(),
  classes: z.array(z.string()).min(5).max(12),
});

const playerStateSchema = z.object({
  id: z.string(),
  lives: z.number().int().min(0),
  points: z.number().int().min(0),
  answers: z.number().int().min(0),
  out: z.boolean(),
  outReason: z.enum(["lives", "left"]).optional(),
});

export const matchStateSchema = z.object({
  matchId: z.string(),
  settings: roomSettingsSchema,
  hostId: z.string(),
  order: z.array(z.string()),
  players: z.record(z.string(), playerStateSchema),
  lap: z.number().int().min(0),
  turnNo: z.number().int().min(0),
  turnId: z.string(),
  holderId: z.string(),
  theme: themeRefSchema,
  themeSeed: z.number().int(),
  tombstones: z.array(z.string()),
  phase: z.enum(["playing", "ended"]),
});

const pointsRecord = z.record(z.string(), z.number().int().min(0));
const livesRecord = z.record(z.string(), z.number().int().min(0));

export const guessSchema = z.object({ label: z.string(), confidence });

export const payloadSchemas = {
  stroke: z.object({ ...envelope, turnId: z.string(), op: canvasOpSchema }),
  guesses: z.object({ ...envelope, turnId: z.string(), top: z.array(guessSchema).max(3) }),
  answer: z.object({ ...envelope, turnId: z.string(), label: z.string(), confidence }),
  turn_start: z.object({
    ...envelope,
    turnId: z.string(),
    turnNo: z.number().int().min(1),
    lap: z.number().int().min(0),
    holderId: z.string(),
    theme: themeRefSchema,
    fuseMs: z.number().int().min(0),
    reason: z.enum(["start", "next", "takeover"]),
    snapshot: matchStateSchema,
  }),
  turn_result: z.object({
    ...envelope,
    turnId: z.string(),
    holderId: z.string(),
    outcome: z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("accepted"),
        label: z.string(),
        confidence,
        basePoints: z.literal(100),
        bonus: z.number().int().min(0).max(200),
      }),
      z.object({ kind: z.literal("burnt") }),
    ]),
    tombstone: z.string().nullable(),
    points: pointsRecord,
    lives: livesRecord,
    out: z.array(z.string()),
  }),
  match_end: z.object({
    ...envelope,
    winnerId: z.string().nullable(),
    reason: z.enum(["last_standing", "max_points", "nobody_left", "pool_exhausted"]),
    standings: z.array(
      z.object({
        id: z.string(),
        points: z.number().int().min(0),
        answers: z.number().int().min(0),
        placement: z.number().int().min(1),
      }),
    ),
  }),
  chat: z.object({
    ...envelope,
    id: z.string(),
    handle: z.string(),
    text: z.string().min(1).max(140),
  }),
  sync_request: z.object({ ...envelope, requestId: z.string() }),
  sync_reply: z.object({
    ...envelope,
    requestId: z.string(),
    state: matchStateSchema,
    turnId: z.string(),
    fuseElapsedMs: z.number().min(0),
    strokes: z.object({ strokes: z.unknown(), nextSeq: z.number().int().min(0) }).optional(),
  }),
} satisfies Record<EventName, z.ZodType>;

export type Payload<E extends EventName> = z.infer<(typeof payloadSchemas)[E]>;
export type StrokeMsg = Payload<"stroke">;
export type GuessesMsg = Payload<"guesses">;
export type AnswerMsg = Payload<"answer">;
export type TurnStartMsg = Payload<"turn_start">;
export type TurnResultMsg = Payload<"turn_result">;
export type MatchEndMsg = Payload<"match_end">;
export type ChatMsg = Payload<"chat">;
export type SyncRequestMsg = Payload<"sync_request">;
export type SyncReplyMsg = Payload<"sync_reply">;
export type MatchState = z.infer<typeof matchStateSchema>;
export type PlayerState = MatchState["players"][UserId];
export type ThemeRef = MatchState["theme"];
export type Guess = z.infer<typeof guessSchema>;
export type TurnOutcome = TurnResultMsg["outcome"];
export type Standing = MatchEndMsg["standings"][number];

export type RoomPresence = {
  handle: string;
  character: string;
  lives: number;
  ready: boolean;
  joinedAt: number;
  host?: {
    settings: RoomSettings;
    phase: "lobby" | "playing" | "results";
    matchId: string | null;
    credited?: Record<UserId, number>;
  };
};

export type RoomCard = {
  code: string;
  hostHandle: string;
  players: number;
  maxPlayers: number;
  category: string;
  status: "lobby" | "playing";
};

const presenceSchema = z.object({
  handle: z.string(),
  character: z.string(),
  lives: z.number().int().min(0),
  ready: z.boolean(),
  joinedAt: z.number(),
  host: z
    .object({
      settings: roomSettingsSchema,
      phase: z.enum(["lobby", "playing", "results"]),
      matchId: z.string().nullable(),
      credited: z.record(z.string(), z.number().int().min(0)).optional(),
    })
    .optional(),
});

const roomCardSchema = z.object({
  code: z.string(),
  hostHandle: z.string(),
  players: z.number().int().min(0),
  maxPlayers: z.number().int().min(2),
  category: z.string(),
  status: z.enum(["lobby", "playing"]),
});

/** Bytes of the JSON text, the size the receiver checks against its cap. */
function jsonBytes(raw: unknown): number | null {
  try {
    const text = JSON.stringify(raw);
    return text === undefined ? null : new TextEncoder().encode(text).length;
  } catch {
    return null;
  }
}

/** Returns the parsed payload, or null for anything too large, malformed or of the wrong shape. Never throws. */
export function parseMessage<E extends EventName>(event: E, raw: unknown): Payload<E> | null {
  const bytes = jsonBytes(raw);
  if (bytes === null) return null;
  const cap = event === "sync_reply" ? MAX_SYNC_REPLY_BYTES : MAX_MESSAGE_BYTES;
  if (bytes > cap) return null;
  const parsed = payloadSchemas[event].safeParse(raw);
  return parsed.success ? (parsed.data as Payload<E>) : null;
}

export function parsePresence(raw: unknown): RoomPresence | null {
  const parsed = presenceSchema.safeParse(raw);
  return parsed.success ? (parsed.data as RoomPresence) : null;
}

export function parseRoomCard(raw: unknown): RoomCard | null {
  const parsed = roomCardSchema.safeParse(raw);
  return parsed.success ? (parsed.data as RoomCard) : null;
}
