import { routeContract } from "@repo/shared/contract";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, linkedProcedure, protectedProcedure } from "~/server/api/trpc";
import { buyPowerUp, listPowerUps, redeemPowerUpUse } from "./service";

export const powerUpsRouter = createTRPCRouter({
  list: protectedProcedure
    .use(limits.read)
    .output(routeContract["powerups.list"].output)
    .query(({ ctx }) => listPowerUps(ctx.db, ctx.ownerId, new Date())),

  buy: linkedProcedure
    .use(limits.shop)
    .input(routeContract["powerups.buy"].input)
    .output(routeContract["powerups.buy"].output)
    .mutation(({ ctx, input }) =>
      buyPowerUp(ctx.db, {
        playerId: ctx.ownerId,
        powerUpId: input.powerUpId,
        idempotencyKey: input.idempotencyKey,
      }),
    ),

  use: linkedProcedure
    .use(limits.shop)
    .input(routeContract["powerups.use"].input)
    .output(routeContract["powerups.use"].output)
    .mutation(({ ctx, input }) =>
      redeemPowerUpUse(ctx.db, {
        playerId: ctx.ownerId,
        powerUpId: input.powerUpId,
        context: input.context,
        idempotencyKey: input.idempotencyKey,
        now: new Date(),
      }),
    ),
});
