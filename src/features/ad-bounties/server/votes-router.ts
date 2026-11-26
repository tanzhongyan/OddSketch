import { notImplemented } from "~/server/api/not-implemented";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, linkedProcedure } from "~/server/api/trpc";

export const votesRouter = createTRPCRouter({
  duel: linkedProcedure.use(limits.read).query(() => notImplemented("ad-bounties")),
  cast: linkedProcedure.use(limits.vote).mutation(() => notImplemented("ad-bounties")),
});
