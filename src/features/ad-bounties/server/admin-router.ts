import { limits } from "~/server/api/rate-limit";
import { adminProcedure, createTRPCRouter } from "~/server/api/trpc";
import { adminAdInput, advanceCampaignInput, seedCampaignInput } from "../schemas/ad-bounties";
import { approveAd, hideAd, rejectAd, reviewReports } from "./admin";
import { advanceCampaign, seedCampaign } from "./campaigns";

export const adminRouter = createTRPCRouter({
  hideAd: adminProcedure
    .use(limits.write)
    .input(adminAdInput)
    .mutation(async ({ ctx, input }) => {
      await hideAd(ctx.db, input.adId);
      return { ok: true as const };
    }),

  reviewReports: adminProcedure.use(limits.read).query(({ ctx }) => reviewReports(ctx.db)),

  seedCampaign: adminProcedure
    .use(limits.write)
    .input(seedCampaignInput)
    .mutation(({ ctx, input }) => seedCampaign(ctx.db, input)),

  advanceCampaign: adminProcedure
    .use(limits.write)
    .input(advanceCampaignInput)
    .mutation(async ({ ctx, input }) => {
      const status = await advanceCampaign(
        ctx.db,
        input.campaignId,
        new Date(),
        input.expectedStatus,
      );
      return { status };
    }),

  approveAd: adminProcedure
    .use(limits.write)
    .input(adminAdInput)
    .mutation(async ({ ctx, input }) => {
      await approveAd(ctx.db, input.adId);
      return { ok: true as const };
    }),

  rejectAd: adminProcedure
    .use(limits.write)
    .input(adminAdInput)
    .mutation(async ({ ctx, input }) => {
      await rejectAd(ctx.db, input.adId);
      return { ok: true as const };
    }),
});
