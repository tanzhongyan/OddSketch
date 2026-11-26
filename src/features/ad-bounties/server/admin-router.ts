import { notImplemented } from "~/server/api/not-implemented";
import { limits } from "~/server/api/rate-limit";
import { adminProcedure, createTRPCRouter } from "~/server/api/trpc";

export const adminRouter = createTRPCRouter({
  hideAd: adminProcedure.use(limits.write).mutation(() => notImplemented("ad-bounties")),
  reviewReports: adminProcedure.use(limits.read).query(() => notImplemented("ad-bounties")),
  seedCampaign: adminProcedure.use(limits.write).mutation(() => notImplemented("ad-bounties")),
  advanceCampaign: adminProcedure.use(limits.write).mutation(() => notImplemented("ad-bounties")),
  approveAd: adminProcedure.use(limits.write).mutation(() => notImplemented("ad-bounties")),
  rejectAd: adminProcedure.use(limits.write).mutation(() => notImplemented("ad-bounties")),
});
