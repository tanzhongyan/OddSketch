import { notImplemented } from "~/server/api/not-implemented";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, linkedProcedure } from "~/server/api/trpc";

export const accountRouter = createTRPCRouter({
  mergeGuest: linkedProcedure
    .use(limits.write)
    .mutation(() => notImplemented("app-shell-and-comfort")),
});
