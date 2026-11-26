import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, linkedProcedure, publicProcedure } from "~/server/api/trpc";
import { listAdsInput, reportAdInput, submitAdInput } from "../schemas/ad-bounties";
import { listBillboard, reportAd, submitAd } from "./ads";

export const adsRouter = createTRPCRouter({
  list: publicProcedure
    .use(limits.read)
    .input(listAdsInput)
    .query(({ ctx, input }) => listBillboard(ctx.db, input?.campaignId)),

  submit: linkedProcedure
    .use(limits.adSubmit)
    .input(submitAdInput)
    .mutation(({ ctx, input }) => submitAd(ctx.db, ctx.session.id, input, new Date())),

  report: linkedProcedure
    .use(limits.write)
    .input(reportAdInput)
    .mutation(async ({ ctx, input }) => {
      await reportAd(ctx.db, ctx.session.id, input.adId);
      return { ok: true as const };
    }),
});
