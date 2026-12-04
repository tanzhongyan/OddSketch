import { routeContract } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { eq, sql } from "drizzle-orm";
import { equippedOf } from "~/features/cosmetics/server";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { matchResults, players } from "~/server/db/schema";

const contract = routeContract["profile.me"];

const providerOf = (provider: string | null) =>
  provider === "google" || provider === "email" ? provider : null;

export const profileRouter = createTRPCRouter({
  me: protectedProcedure
    .use(limits.read)
    .output(contract.output)
    .query(async ({ ctx }) => {
      const record = async () => {
        if (!ctx.session.linked) return { wins: 0, matches: 0 };
        const [row] = await ctx.db
          .select({
            wins: sql<number>`count(*) filter (where ${matchResults.winnerId} = ${ctx.ownerId})::int`,
            matches: sql<number>`count(*)::int`,
          })
          .from(matchResults)
          .where(
            sql`${matchResults.standings} @> ${JSON.stringify([{ playerId: ctx.ownerId }])}::jsonb`,
          );
        return { wins: row?.wins ?? 0, matches: row?.matches ?? 0 };
      };
      const [[player], equipped, { wins, matches }] = await Promise.all([
        ctx.db.select({ handle: players.handle }).from(players).where(eq(players.id, ctx.ownerId)),
        equippedOf(ctx.db, ctx.ownerId),
        record(),
      ]);
      if (!player) throw new TRPCError({ code: "NOT_FOUND", message: "No player" });
      return {
        id: ctx.ownerId,
        handle: player.handle,
        linked: ctx.session.linked,
        provider: providerOf(ctx.session.provider),
        equipped,
        wins,
        matches,
      };
    }),
});
