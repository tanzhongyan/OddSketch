import { notImplemented } from "~/server/api/not-implemented";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";

export const profileRouter = createTRPCRouter({
  me: protectedProcedure.use(limits.read).query(() => notImplemented("sponsor-and-cosmetics")),
});
