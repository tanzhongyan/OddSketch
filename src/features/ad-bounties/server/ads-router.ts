import { notImplemented } from "~/server/api/not-implemented";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, linkedProcedure, publicProcedure } from "~/server/api/trpc";

export const adsRouter = createTRPCRouter({
  list: publicProcedure.use(limits.read).query(() => notImplemented("ad-bounties")),
  submit: linkedProcedure.use(limits.adSubmit).mutation(() => notImplemented("ad-bounties")),
  report: linkedProcedure.use(limits.write).mutation(() => notImplemented("ad-bounties")),
});
