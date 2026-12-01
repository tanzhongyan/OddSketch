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
import { pickFreeCode } from "./code";

export function createRoomsRouter(deps?: { random?: () => number }) {
  return createTRPCRouter({
    create: protectedProcedure
      .use(limits.roomCreate)
      .input(roomSettingsSchema)
      .mutation(async ({ ctx, input }) => {
        const known = new Set(ROOM_THEMES.map((theme) => theme.id));
        if (!input.categoryPool.every((id) => known.has(id))) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Theme not found" });
        }

        return await ctx.db.transaction(async (tx) => {
          const now = new Date();
          const code = await pickFreeCode(
            async (candidate) => {
              await releaseExpiredRoomCode(tx, candidate, now);
              const [inserted] = await tx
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
              return Boolean(inserted);
            },
            deps?.random ?? Math.random,
            5,
          );

          if (!code) {
            throw new TRPCError({
              code: "INTERNAL_SERVER_ERROR",
              message: "Failed to generate unique room code",
            });
          }

          return { code, settings: input };
        });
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

export const roomsRouter = createRoomsRouter();
