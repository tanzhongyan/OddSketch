import {
  checkDisplayName,
  DISPLAY_NAME_CHANGES_PER_DAY,
  routeContract,
} from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { eq, sql } from "drizzle-orm";
import { equippedOf } from "~/features/cosmetics/server";
import { appError } from "~/server/api/app-error";
import { consumeRateLimit, limits } from "~/server/api/rate-limit";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { matchResults, players } from "~/server/db/schema";

const contract = routeContract["profile.me"];
const renameContract = routeContract["profile.rename"];

const DAY_MS = 86_400_000;

const providerOf = (provider: string | null) =>
  provider === "google" || provider === "email" ? provider : null;

/** The last four hex digits of a player id, shown next to a handle another player shares. */
const tagOf = (id: string) => id.replaceAll("-", "").slice(-4).toLowerCase();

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
        ctx.db
          .select({
            handle: players.handle,
            // Qualified by hand: drizzle drops the table name from columns in a one-table select.
            shared: sql<boolean>`exists (select 1 from players as other where lower(other.handle) = lower(players.handle) and other.id <> players.id and other.merged_into is null)`,
          })
          .from(players)
          .where(eq(players.id, ctx.ownerId)),
        equippedOf(ctx.db, ctx.ownerId),
        record(),
      ]);
      if (!player) throw new TRPCError({ code: "NOT_FOUND", message: "No player" });
      return {
        id: ctx.ownerId,
        handle: player.handle,
        tag: player.shared ? tagOf(ctx.ownerId) : null,
        linked: ctx.session.linked,
        provider: providerOf(ctx.session.provider),
        equipped,
        wins,
        matches,
      };
    }),

  rename: protectedProcedure
    .use(limits.write)
    .input(renameContract.input)
    .output(renameContract.output)
    .mutation(async ({ ctx, input }) => {
      const checked = checkDisplayName(input.name);
      if (!checked.ok) throw appError("name_invalid", `Name refused: ${checked.reason}`);
      const [current] = await ctx.db
        .select({ handle: players.handle })
        .from(players)
        .where(eq(players.id, ctx.ownerId));
      if (!current) throw new TRPCError({ code: "NOT_FOUND", message: "No player" });
      if (current.handle === checked.name) return { handle: current.handle };
      const allowance = await consumeRateLimit(ctx.db, {
        class: "profile.rename",
        limit: DISPLAY_NAME_CHANGES_PER_DAY,
        windowMs: DAY_MS,
        userId: ctx.ownerId,
        ip: null,
      });
      if (!allowance.allowed) throw appError("rate_limited", "Name changed too often today");
      const [row] = await ctx.db
        .update(players)
        .set({ handle: checked.name })
        .where(eq(players.id, ctx.ownerId))
        .returning({ handle: players.handle });
      if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "No player" });
      return { handle: row.handle };
    }),
});
