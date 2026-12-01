import { routeContract } from "@repo/shared/contract";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { balanceOf } from "./ledger";

const route = routeContract["points.balance"];

export const pointsRouter = createTRPCRouter({
  balance: protectedProcedure
    .use(limits.read)
    .output(route.output)
    .query(async ({ ctx }) => ({ balance: await balanceOf(ctx.db, ctx.ownerId) })),
});
