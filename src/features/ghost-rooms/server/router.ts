import { notImplemented } from "~/server/api/not-implemented";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";

export const roomsRouter = createTRPCRouter({
  create: protectedProcedure.use(limits.roomCreate).mutation(() => notImplemented("ghost-rooms")),
  lookup: protectedProcedure.use(limits.read).query(() => notImplemented("ghost-rooms")),
  recordMatch: protectedProcedure.use(limits.write).mutation(() => notImplemented("ghost-rooms")),
});
