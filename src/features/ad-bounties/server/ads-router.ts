import { routeContract } from "@repo/shared/contract";
import { clientIpFrom, limits } from "~/server/api/rate-limit";
import { createTRPCRouter, linkedProcedure, publicProcedure } from "~/server/api/trpc";
import { reportAd, submitAd } from "./ads";
import { invalidateBoard, readBillboard } from "./board-cache";
import { recordAdView } from "./views";

export const adsRouter = createTRPCRouter({
  list: publicProcedure
    .use(limits.read)
    .input(routeContract["ads.list"].input)
    .output(routeContract["ads.list"].output)
    .query(({ ctx, input }) => readBillboard(ctx.db, input?.campaignId)),

  submit: linkedProcedure
    .use(limits.adSubmit)
    .input(routeContract["ads.submit"].input)
    .output(routeContract["ads.submit"].output)
    .mutation(async ({ ctx, input }) => {
      const result = await submitAd(ctx.db, ctx.session.id, input, new Date());
      invalidateBoard();
      return result;
    }),

  report: linkedProcedure
    .use(limits.write)
    .input(routeContract["ads.report"].input)
    .output(routeContract["ads.report"].output)
    .mutation(async ({ ctx, input }) => {
      const hidden = await reportAd(ctx.db, ctx.session.id, input.adId);
      if (hidden) invalidateBoard();
      return { ok: true as const };
    }),

  view: publicProcedure
    .use(limits.adView)
    .input(routeContract["ads.view"].input)
    .output(routeContract["ads.view"].output)
    .mutation(({ ctx, input }) => {
      // Signed-in viewers count by player id, everyone else by client address (capped so the key fits its column).
      const viewerKey = ctx.ownerId
        ? `p:${ctx.ownerId}`
        : `ip:${clientIpFrom(ctx.headers).slice(0, 64)}`;
      return recordAdView(ctx.db, input, viewerKey, new Date());
    }),
});
