import { routeContract } from "@repo/shared/contract";
import {
  advanceCampaign,
  approveAd,
  getAdminRequest,
  hideAd,
  invalidateBoard,
  listAdminRequests,
  rejectAd,
  restoreAd,
  reviewReports,
  type StaffActor,
  seedCampaign,
  updateDraft,
} from "~/features/ad-bounties/server";
import { limits } from "~/server/api/rate-limit";
import { adminProcedure } from "~/server/api/trpc";

const consoleRoute = adminProcedure.use(limits.admin);

const actorOf = (ctx: {
  ownerId: string;
  adminRole: StaffActor["role"];
  requestId: string;
}): StaffActor => ({
  id: ctx.ownerId,
  role: ctx.adminRole,
  requestId: ctx.requestId,
});

/** The flat Request moderation and lifecycle routes. ad-bounties owns the rules. */
export const requestRoutes = {
  hideAd: consoleRoute
    .input(routeContract["admin.hideAd"].input)
    .output(routeContract["admin.hideAd"].output)
    .mutation(async ({ ctx, input }) => {
      await hideAd(ctx.db, input.adId, actorOf(ctx));
      invalidateBoard();
      return { ok: true as const };
    }),

  restoreAd: consoleRoute
    .input(routeContract["admin.restoreAd"].input)
    .output(routeContract["admin.restoreAd"].output)
    .mutation(async ({ ctx, input }) => {
      await restoreAd(ctx.db, input.adId, actorOf(ctx));
      invalidateBoard();
      return { ok: true as const };
    }),

  reviewReports: consoleRoute
    .input(routeContract["admin.reviewReports"].input)
    .output(routeContract["admin.reviewReports"].output)
    .query(({ ctx, input }) => reviewReports(ctx.db, input?.cursor)),

  seedCampaign: consoleRoute
    .input(routeContract["admin.seedCampaign"].input)
    .output(routeContract["admin.seedCampaign"].output)
    .mutation(async ({ ctx, input }) => {
      const seeded = await seedCampaign(ctx.db, input, { actor: actorOf(ctx) });
      invalidateBoard();
      return seeded;
    }),

  advanceCampaign: consoleRoute
    .input(routeContract["admin.advanceCampaign"].input)
    .output(routeContract["admin.advanceCampaign"].output)
    .mutation(async ({ ctx, input }) => {
      const status = await advanceCampaign(
        ctx.db,
        input.campaignId,
        input.expectedStatus,
        actorOf(ctx),
        { conflictOnMismatch: true },
      );
      invalidateBoard();
      return { campaignId: input.campaignId, status };
    }),

  approveAd: consoleRoute
    .input(routeContract["admin.approveAd"].input)
    .output(routeContract["admin.approveAd"].output)
    .mutation(async ({ ctx, input }) => {
      await approveAd(ctx.db, input.adId, actorOf(ctx));
      invalidateBoard();
      return { ok: true as const };
    }),

  rejectAd: consoleRoute
    .input(routeContract["admin.rejectAd"].input)
    .output(routeContract["admin.rejectAd"].output)
    .mutation(async ({ ctx, input }) => {
      await rejectAd(ctx.db, input.adId, actorOf(ctx));
      invalidateBoard();
      return { ok: true as const };
    }),
};

/** Nested `admin.requests.*` routes for listing, reading and editing drafts. */
export const requestsGroupRoutes = {
  list: consoleRoute
    .input(routeContract["admin.requests.list"].input)
    .output(routeContract["admin.requests.list"].output)
    .query(({ ctx, input }) => listAdminRequests(ctx.db, input)),

  get: consoleRoute
    .input(routeContract["admin.requests.get"].input)
    .output(routeContract["admin.requests.get"].output)
    .query(({ ctx, input }) => getAdminRequest(ctx.db, input.campaignId)),

  updateDraft: consoleRoute
    .input(routeContract["admin.requests.updateDraft"].input)
    .output(routeContract["admin.requests.updateDraft"].output)
    .mutation(async ({ ctx, input }) => {
      const draft = await updateDraft(ctx.db, input, { actor: actorOf(ctx) });
      invalidateBoard();
      return draft;
    }),
};
