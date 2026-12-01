import {
  adminAdInput,
  advanceCampaign,
  advanceCampaignInput,
  approveAd,
  hideAd,
  rejectAd,
  reviewReports,
  seedCampaign,
  seedCampaignInput,
} from "~/features/ad-bounties/server";
import { limits } from "~/server/api/rate-limit";
import { adminProcedure } from "~/server/api/trpc";

/** The Request moderation and lifecycle routes. ad-bounties owns the rules. */
export const requestRoutes = {
  hideAd: adminProcedure
    .use(limits.admin)
    .input(adminAdInput)
    .mutation(async ({ ctx, input }) => {
      await hideAd(ctx.db, input.adId);
      return { ok: true as const };
    }),

  reviewReports: adminProcedure.use(limits.admin).query(({ ctx }) => reviewReports(ctx.db)),

  seedCampaign: adminProcedure
    .use(limits.admin)
    .input(seedCampaignInput)
    .mutation(({ ctx, input }) => seedCampaign(ctx.db, input)),

  advanceCampaign: adminProcedure
    .use(limits.admin)
    .input(advanceCampaignInput)
    .mutation(async ({ ctx, input }) => {
      const status = await advanceCampaign(ctx.db, input.campaignId, input.expectedStatus);
      return { status };
    }),

  approveAd: adminProcedure
    .use(limits.admin)
    .input(adminAdInput)
    .mutation(async ({ ctx, input }) => {
      await approveAd(ctx.db, input.adId);
      return { ok: true as const };
    }),

  rejectAd: adminProcedure
    .use(limits.admin)
    .input(adminAdInput)
    .mutation(async ({ ctx, input }) => {
      await rejectAd(ctx.db, input.adId);
      return { ok: true as const };
    }),
};
