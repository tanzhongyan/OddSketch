import { routeContract } from "@repo/shared/contract";
import {
  advanceCampaign,
  approveAd,
  hideAd,
  rejectAd,
  reviewReports,
  type StaffActor,
  seedCampaign,
} from "~/features/ad-bounties/server";
import { limits } from "~/server/api/rate-limit";
import { adminProcedure } from "~/server/api/trpc";

const actorOf = (ctx: {
  ownerId: string;
  adminRole: StaffActor["role"];
  requestId: string;
}): StaffActor => ({
  id: ctx.ownerId,
  role: ctx.adminRole,
  requestId: ctx.requestId,
});

/** The Request moderation and lifecycle routes. ad-bounties owns the rules. */
export const requestRoutes = {
  hideAd: adminProcedure
    .use(limits.admin)
    .input(routeContract["admin.hideAd"].input)
    .output(routeContract["admin.hideAd"].output)
    .mutation(async ({ ctx, input }) => {
      await hideAd(ctx.db, input.adId, actorOf(ctx));
      return { ok: true as const };
    }),

  reviewReports: adminProcedure
    .use(limits.admin)
    .output(routeContract["admin.reviewReports"].output)
    .query(({ ctx }) => reviewReports(ctx.db)),

  seedCampaign: adminProcedure
    .use(limits.admin)
    .input(routeContract["admin.seedCampaign"].input)
    .output(routeContract["admin.seedCampaign"].output)
    .mutation(({ ctx, input }) => seedCampaign(ctx.db, input, { actor: actorOf(ctx) })),

  advanceCampaign: adminProcedure
    .use(limits.admin)
    .input(routeContract["admin.advanceCampaign"].input)
    .output(routeContract["admin.advanceCampaign"].output)
    .mutation(async ({ ctx, input }) => {
      const status = await advanceCampaign(
        ctx.db,
        input.campaignId,
        input.expectedStatus,
        actorOf(ctx),
      );
      return { campaignId: input.campaignId, status };
    }),

  approveAd: adminProcedure
    .use(limits.admin)
    .input(routeContract["admin.approveAd"].input)
    .output(routeContract["admin.approveAd"].output)
    .mutation(async ({ ctx, input }) => {
      await approveAd(ctx.db, input.adId, actorOf(ctx));
      return { ok: true as const };
    }),

  rejectAd: adminProcedure
    .use(limits.admin)
    .input(routeContract["admin.rejectAd"].input)
    .output(routeContract["admin.rejectAd"].output)
    .mutation(async ({ ctx, input }) => {
      await rejectAd(ctx.db, input.adId, actorOf(ctx));
      return { ok: true as const };
    }),
};
