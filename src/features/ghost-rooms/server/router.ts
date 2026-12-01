import {
  ROOM_THEMES,
  type RoomSettings,
  roomCodeSchema,
  roomSettingsSchema,
} from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { rooms } from "~/server/db/schema";
import { releaseExpiredRoomCode } from "~/server/retention";
import { type WorkerClient, WorkerUnavailableError, workerClient } from "~/server/worker-client";
import { pickFreeCode } from "./code";

const CODE_TRIES = 5;

export function createRoomsRouter(deps?: { random?: () => number; worker?: WorkerClient }) {
  const worker = deps?.worker ?? workerClient;
  return createTRPCRouter({
    create: protectedProcedure
      .use(limits.roomCreate)
      .input(roomSettingsSchema)
      .mutation(async ({ ctx, input }) => {
        const known = new Set(ROOM_THEMES.map((theme) => theme.id));
        if (!input.categoryPool.every((id) => known.has(id))) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Theme not found" });
        }

        const code = await pickFreeCode(
          async (candidate) => {
            const inserted = await ctx.db.transaction(async (tx) => {
              const now = new Date();
              await releaseExpiredRoomCode(tx, candidate, now);
              const [row] = await tx
                .insert(rooms)
                .values({
                  code: candidate,
                  hostId: ctx.session.id,
                  settings: input,
                  visibility: input.visibility,
                  lastActivityAt: now,
                })
                .onConflictDoNothing()
                .returning({ code: rooms.code });
              return row !== undefined;
            });
            if (!inserted) return false;
            const drop = () => ctx.db.delete(rooms).where(eq(rooms.code, candidate));
            const init = await initOnWorker(worker, candidate, ctx.session.id, input).catch(
              async (error: unknown) => {
                await drop();
                throw error;
              },
            );
            if (init === "ok") return true;
            await drop();
            if (init === "public_rooms_full") {
              throw new TRPCError({ code: "CONFLICT", message: "public_rooms_full" });
            }
            return false;
          },
          deps?.random ?? Math.random,
          CODE_TRIES,
        );

        if (!code) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to generate unique room code",
          });
        }

        return { code, settings: input };
      }),

    lookup: protectedProcedure
      .use(limits.read)
      .input(z.object({ code: roomCodeSchema }))
      .query(async ({ ctx, input }) => {
        const [room] = await ctx.db.select().from(rooms).where(eq(rooms.code, input.code));

        const now = new Date();
        if (!room || room.lastActivityAt.getTime() < now.getTime() - 24 * 60 * 60 * 1000) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Room not found or expired",
          });
        }

        return {
          code: room.code,
          hostId: room.hostId,
          visibility: room.visibility as "public" | "private",
          settings: room.settings as RoomSettings,
          expiresAt: new Date(room.lastActivityAt.getTime() + 24 * 60 * 60 * 1000).toISOString(),
        };
      }),
  });
}

/** Starts the Room object for `code` with the host and settings only; no class data travels. */
async function initOnWorker(
  worker: WorkerClient,
  code: string,
  hostId: string,
  settings: RoomSettings,
): Promise<"ok" | "room_exists" | "public_rooms_full"> {
  try {
    const result = await worker.initRoom(code, { hostId, settings });
    return result.ok ? "ok" : result.reason;
  } catch (error) {
    if (error instanceof WorkerUnavailableError) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Rooms are unavailable",
        cause: error,
      });
    }
    throw error;
  }
}

export const roomsRouter = createRoomsRouter();
