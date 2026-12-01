import { routeContract } from "@repo/shared/contract";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, linkedProcedure } from "~/server/api/trpc";
import { castVote, getDuel } from "./votes";

export const votesRouter = createTRPCRouter({
  duel: linkedProcedure
    .use(limits.read)
    .input(routeContract["votes.duel"].input)
    .output(routeContract["votes.duel"].output)
    .query(({ ctx, input }) => getDuel(ctx.db, ctx.session.id, input)),

  cast: linkedProcedure
    .use(limits.vote)
    .input(routeContract["votes.cast"].input)
    .output(routeContract["votes.cast"].output)
    .mutation(({ ctx, input }) => castVote(ctx.db, ctx.session.id, input)),
});
