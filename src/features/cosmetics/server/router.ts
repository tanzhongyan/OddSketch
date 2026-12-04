import { routeContract } from "@repo/shared/contract";
import { currentFlags } from "~/features/shop/server";
import { appError } from "~/server/api/app-error";
import { limits } from "~/server/api/rate-limit";
import {
  createTRPCRouter,
  linkedProcedure,
  protectedProcedure,
  publicProcedure,
} from "~/server/api/trpc";
import { buyCosmetic, equipCosmetic, listFor } from "./service";
import { sponsorCheckoutStatus, sponsorTiersFor, startSponsorCheckout } from "./sponsor";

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
    .mutation(async ({ ctx, input }) => {
      if (!(await currentFlags()).cosmetics_shop)
        throw appError("feature_disabled", "The shop is closed");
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
  tiers: publicProcedure
    .use(limits.read)
    .output(routeContract["sponsor.tiers"].output)
    .query(async ({ ctx }) => {
      const view = await sponsorTiersFor(ctx.db, ctx.session?.id ?? null);
      return { ...view, open: view.open && (await currentFlags()).sponsor_page };
    }),

  checkoutStatus: protectedProcedure
    .use(limits.read)
    .input(routeContract["sponsor.checkoutStatus"].input)
    .output(routeContract["sponsor.checkoutStatus"].output)
    .query(({ ctx, input }) => sponsorCheckoutStatus(ctx.db, ctx.ownerId, input.sessionId)),

  checkout: linkedProcedure
    .use(limits.shop)
    .input(routeContract["sponsor.checkout"].input)
    .output(routeContract["sponsor.checkout"].output)
    .mutation(async ({ ctx, input }) => {
      if (!(await currentFlags()).sponsor_page)
        throw appError("feature_disabled", "Sponsoring is closed");
      return startSponsorCheckout(ctx.db, {
        playerId: ctx.ownerId,
        tier: input.tier,
        cosmeticId: input.cosmeticId,
        now: Date.now(),
      });
    }),
});
