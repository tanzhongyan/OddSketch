import { notImplemented } from "~/server/api/not-implemented";
import { limits } from "~/server/api/rate-limit";
import {
  createTRPCRouter,
  linkedProcedure,
  protectedProcedure,
  publicProcedure,
} from "~/server/api/trpc";

export const cosmeticsRouter = createTRPCRouter({
  list: protectedProcedure.use(limits.read).query(() => notImplemented("sponsor-and-cosmetics")),
  buy: linkedProcedure.use(limits.shop).mutation(() => notImplemented("sponsor-and-cosmetics")),
  equip: protectedProcedure
    .use(limits.write)
    .mutation(() => notImplemented("sponsor-and-cosmetics")),
});

export const sponsorRouter = createTRPCRouter({
  tiers: publicProcedure.use(limits.read).query(() => notImplemented("sponsor-and-cosmetics")),
  checkout: linkedProcedure
    .use(limits.shop)
    .mutation(() => notImplemented("sponsor-and-cosmetics")),
});
