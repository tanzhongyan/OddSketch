import { routeContract } from "@repo/shared/contract";
import { notImplemented } from "~/server/api/not-implemented";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, linkedProcedure } from "~/server/api/trpc";

export const accountRouter = createTRPCRouter({
  mergeGuest: linkedProcedure
    .use(limits.write)
    .input(routeContract["account.mergeGuest"].input)
    .output(routeContract["account.mergeGuest"].output)
    .mutation(() => notImplemented("app-shell-and-comfort")),
});
