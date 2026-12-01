import { notImplemented } from "~/server/api/not-implemented";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, linkedProcedure, protectedProcedure } from "~/server/api/trpc";

export const powerUpsRouter = createTRPCRouter({
  list: protectedProcedure.use(limits.read).query(() => notImplemented("power-ups")),
  buy: linkedProcedure.use(limits.shop).mutation(() => notImplemented("power-ups")),
  use: linkedProcedure.use(limits.shop).mutation(() => notImplemented("power-ups")),
});
