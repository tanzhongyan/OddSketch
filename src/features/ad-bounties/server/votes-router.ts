import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, linkedProcedure } from "~/server/api/trpc";
import { castVoteInput, duelInput } from "../schemas/ad-bounties";
import { castVote, getDuel } from "./votes";

export const votesRouter = createTRPCRouter({
  duel: linkedProcedure
    .use(limits.read)
    .input(duelInput)
    .query(({ ctx, input }) => getDuel(ctx.db, ctx.session.id, input)),

  cast: linkedProcedure
    .use(limits.vote)
    .input(castVoteInput)
    .mutation(({ ctx, input }) => castVote(ctx.db, ctx.session.id, input)),
});
