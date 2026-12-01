import {
  type RoomSettings,
  roomCodeSchema,
  roomSettingsSchema,
  THEMES,
  themeById,
  themeLabels,
  type UserId,
} from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { earnPoints, pointsEarnedOn } from "~/features/points";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { matchResults, players, rooms } from "~/server/db/schema";
import { releaseExpiredRoomCode } from "~/server/retention";
import { pickFreeCode } from "./code";
import { catalogueClassCount, isPlausibleStanding, planCredit } from "./credit";

export const recordMatchInput = z.object({
  matchId: z.string().min(1),
  code: roomCodeSchema,
  standings: z
    .array(
      z.object({
        id: z.string(),
        points: z.number().int().min(0),
        answers: z.number().int().min(0),
        placement: z.number().int().min(1),
      }),
    )
    .min(2)
    .max(8),
  winnerId: z.string(),
});

export function createRoomsRouter(deps?: { random?: () => number }) {
  return createTRPCRouter({
    create: protectedProcedure
      .use(limits.roomCreate)
      .input(roomSettingsSchema)
      .mutation(async ({ ctx, input }) => {
        if (input.category.mode === "fixed") {
          const theme = themeById(input.category.themeId);
          if (!theme) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Theme not found",
            });
          }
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

    recordMatch: protectedProcedure
      .use(limits.write)
      .input(recordMatchInput)
      .mutation(async ({ ctx, input }) => {
        const callerInStandings = input.standings.some((s) => s.id === ctx.session.id);
        if (!callerInStandings) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Caller must be in standings",
          });
        }

        if (new Set(input.standings.map((s) => s.id)).size !== input.standings.length) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Duplicate player in standings",
          });
        }

        const winnerInStandings = input.standings.some((s) => s.id === input.winnerId);
        if (!winnerInStandings) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Winner must be in standings",
          });
        }

        const maxAnswers = catalogueClassCount(THEMES.map((t) => ({ classes: themeLabels(t) })));
        for (const standing of input.standings) {
          if (!isPlausibleStanding(standing, maxAnswers)) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Implausible standing",
            });
          }
        }

        return await ctx.db.transaction(async (tx) => {
          const now = new Date();
          const sortedUniqueIds = [...new Set(input.standings.map((s) => s.id))].sort();

          const playerRows = await tx
            .select({ id: players.id, handle: players.handle })
            .from(players)
            .where(inArray(players.id, sortedUniqueIds))
            .orderBy(asc(players.id))
            .for("update");

          const handles = new Map(playerRows.map((p) => [p.id, p.handle]));

          const storedStandings = input.standings.map((s) => ({
            id: s.id,
            handle: handles.get(s.id) ?? "Player",
            points: s.points,
            answers: s.answers,
            placement: s.placement,
          }));

          const [inserted] = await tx
            .insert(matchResults)
            .values({
              matchId: input.matchId,
              roomCode: input.code,
              endedAt: now,
              winnerId: input.winnerId,
              standings: storedStandings,
            })
            .onConflictDoNothing()
            .returning({ id: matchResults.id });

          if (!inserted) {
            return { recorded: false, credited: {} };
          }

          await tx.update(rooms).set({ lastActivityAt: now }).where(eq(rooms.code, input.code));

          const credited: Record<UserId, number> = {};
          const utcDate = now.toISOString().slice(0, 10);

          for (const s of input.standings) {
            const earnedToday = await pointsEarnedOn(
              tx,
              s.id,
              ["room_answer", "room_win"],
              utcDate,
            );
            const isWinner = s.id === input.winnerId;
            const plan = planCredit({
              points: s.points,
              isWinner,
              earnedToday,
            });

            if (plan.answer > 0) {
              await earnPoints(tx, {
                playerId: s.id,
                amount: plan.answer,
                reason: "room_answer",
                refKey: `match:${input.matchId}:${s.id}`,
              });
            }

            if (plan.win > 0) {
              await earnPoints(tx, {
                playerId: s.id,
                amount: plan.win,
                reason: "room_win",
                refKey: `match:${input.matchId}:${s.id}`,
              });
            }

            credited[s.id] = plan.answer + plan.win;
          }

          return { recorded: true, credited };
        });
      }),
  });
}

export const roomsRouter = createRoomsRouter();
