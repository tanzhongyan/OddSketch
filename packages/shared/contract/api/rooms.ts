import { z } from "zod";
import { roomCodeSchema, timestampSchema, userIdSchema } from "../ids";
import { PUBLIC_ROOMS_MAX } from "../rates";
import { roomSettingsSchema } from "../room-settings";
import {
  HANDLE_MAX_CHARS,
  HEARTS_MAX,
  lobbyCardSchema,
  roomNameSchema,
  roomPhaseSchema,
} from "../room-state";

/** Server-only route the Room object calls at match end. Not a tRPC procedure (decision K1). */
export const MATCH_RESULT_PATH = "/api/internal/rooms/match-result";
/** Header that carries `WORKER_SECRET` on server-to-server calls in both directions. */
export const WORKER_SECRET_HEADER = "x-worker-secret";

export const roomsCreateInputSchema = z.strictObject({ settings: roomSettingsSchema });
export const roomsCreateOutputSchema = z.strictObject({ code: roomCodeSchema });

export const roomsLookupInputSchema = z.strictObject({ code: roomCodeSchema });
export const roomsLookupOutputSchema = z.strictObject({
  code: roomCodeSchema,
  visibility: z.enum(["public", "private"]),
  phase: roomPhaseSchema,
  players: z.number().int().min(0).max(8),
  maxPlayers: z.number().int().min(2).max(8),
});

export const matchStandingBodySchema = z.strictObject({
  playerId: userIdSchema,
  handle: z.string().min(1).max(40),
  /** False for a guest. The server stores results for linked players only. */
  linked: z.boolean(),
  points: z.number().int().min(0),
  answers: z.number().int().min(0),
  placement: z.number().int().min(1).max(8),
});

export const matchResultBodySchema = z.strictObject({
  matchId: z.uuid(),
  roomCode: roomCodeSchema,
  endedAt: timestampSchema,
  winnerId: userIdSchema,
  standings: z.array(matchStandingBodySchema).min(2).max(8),
});

export const matchResultResponseSchema = z.strictObject({
  /** True when this call stored the match; false on a repeat of a stored `matchId`. */
  recorded: z.boolean().optional(),
  /** Linked players credited by the ledger on this call; empty on a repeat. */
  credited: z.array(z.strictObject({ playerId: userIdSchema, points: z.number().int().min(0) })),
});

/** `POST /rooms/<CODE>/init` on the Worker: the host and the validated settings, never class data. */
export const roomInitBodySchema = z.strictObject({
  hostId: userIdSchema,
  settings: roomSettingsSchema,
});
/** 201 answer of the init call. */
export const roomInitResponseSchema = z.strictObject({ code: roomCodeSchema });
/** 409 answer of the init call: the code is taken (retry with another) or the Lobby is full. */
export const roomInitConflictSchema = z.strictObject({
  code: z.enum(["room_exists", "public_rooms_full"]),
});

/** `POST /rooms/<CODE>/kick` on the Worker. */
export const roomKickBodySchema = z.strictObject({ userId: userIdSchema });

/** `GET /lobby/cards` on the Worker. */
export const lobbyCardsResponseSchema = z.strictObject({
  cards: z.array(lobbyCardSchema).max(PUBLIC_ROOMS_MAX),
});

/** `GET /rooms/<CODE>/view` on the Worker, for the admin console. */
export const adminRoomViewSchema = z.strictObject({
  code: roomCodeSchema,
  name: roomNameSchema.nullable(),
  hostId: userIdSchema,
  settings: roomSettingsSchema,
  phase: roomPhaseSchema,
  players: z
    .array(
      z.strictObject({
        id: userIdSchema,
        handle: z.string().min(1).max(HANDLE_MAX_CHARS),
        hearts: z.number().int().min(0).max(HEARTS_MAX),
        linked: z.boolean(),
      }),
    )
    .max(8),
});

export type RoomInitBody = z.infer<typeof roomInitBodySchema>;
export type RoomKickBody = z.infer<typeof roomKickBodySchema>;
export type LobbyCardsResponse = z.infer<typeof lobbyCardsResponseSchema>;
export type AdminRoomView = z.infer<typeof adminRoomViewSchema>;
export type RoomsCreateInput = z.infer<typeof roomsCreateInputSchema>;
export type RoomsLookupOutput = z.infer<typeof roomsLookupOutputSchema>;
export type MatchResultBody = z.infer<typeof matchResultBodySchema>;
export type MatchResultResponse = z.infer<typeof matchResultResponseSchema>;
