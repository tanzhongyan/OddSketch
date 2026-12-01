import { routeContract } from "@repo/shared/contract";
import { currentFlags } from "~/features/shop/server";
import { appError } from "~/server/api/app-error";
import { notImplemented } from "~/server/api/not-implemented";
import { limits } from "~/server/api/rate-limit";
import {
  createTRPCRouter,
  linkedProcedure,
  protectedProcedure,
  publicProcedure,
} from "~/server/api/trpc";
import { buyCosmetic, equipCosmetic, listFor } from "./service";

const utcToday = () => new Date().toISOString().slice(0, 10);

export const cosmeticsRouter = createTRPCRouter({
  list: protectedProcedure
    .use(limits.read)
    .output(routeContract["cosmetics.list"].output)
    .query(({ ctx }) => listFor(ctx.db, ctx.ownerId)),

  buy: linkedProcedure
    .use(limits.shop)
    .input(routeContract["cosmetics.buy"].input)
    .output(routeContract["cosmetics.buy"].output)
    .mutation(({ ctx, input }) => {
      if (!currentFlags().cosmetics_shop) throw appError("feature_disabled", "The shop is closed");
      return buyCosmetic(ctx.db, {
        playerId: ctx.ownerId,
        cosmeticId: input.cosmeticId,
        idempotencyKey: input.idempotencyKey,
        today: utcToday(),
      });
    }),

  equip: protectedProcedure
    .use(limits.write)
    .input(routeContract["cosmetics.equip"].input)
    .output(routeContract["cosmetics.equip"].output)
    .mutation(async ({ ctx, input }) => ({
      equipped: await equipCosmetic(ctx.db, ctx.ownerId, input.cosmeticId),
    })),
});

export const sponsorRouter = createTRPCRouter({
  tiers: publicProcedure.use(limits.read).query(() => notImplemented("sponsor-and-cosmetics")),
  checkout: linkedProcedure
    .use(limits.shop)
    .mutation(() => notImplemented("sponsor-and-cosmetics")),
});
