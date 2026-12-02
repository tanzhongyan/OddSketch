import { routeContract } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { exampleRouter } from "~/features/_example/server/router";
import { adsRouter } from "~/features/ad-bounties/server/ads-router";
import { votesRouter } from "~/features/ad-bounties/server/votes-router";
import { adminRouter } from "~/features/admin/server/router";
import { accountRouter } from "~/features/auth/server/account-router";
import { cosmeticsRouter, sponsorRouter } from "~/features/cosmetics/server/router";
import { dailyRouter } from "~/features/daily-dig/server/router";
import { feedbackRouter } from "~/features/feedback/server/router";
import { roomsRouter } from "~/features/ghost-rooms/server/router";
import { pointsRouter } from "~/features/points/server/router";
import { powerUpsRouter } from "~/features/power-ups/server/router";
import { profileRouter } from "~/features/profile/server/router";
import { flagsRouter } from "~/features/shop/server/flags-router";
import { createCallerFactory, createTRPCRouter, publicProcedure } from "~/server/api/trpc";

/**
 * This is the primary router for your server.
 *
 * Each feature router in src/features/<x>/server/router.ts is added here.
 * `make new-feature` registers new routers in this map.
 */
export const appRouter = createTRPCRouter({
  feedback: feedbackRouter,
  example: exampleRouter,
  points: pointsRouter,
  daily: dailyRouter,
  rooms: roomsRouter,
  // Stub until the Requests builder adds `view` to adsRouter; then delete this spread and the stub.
  ads: createTRPCRouter({
    ...adsRouter._def.record,
    view: publicProcedure
      .input(routeContract["ads.view"].input)
      .output(routeContract["ads.view"].output)
      .mutation(() => {
        throw new TRPCError({ code: "NOT_IMPLEMENTED" });
      }),
  }),
  votes: votesRouter,
  admin: adminRouter,
  flags: flagsRouter,
  cosmetics: cosmeticsRouter,
  sponsor: sponsorRouter,
  profile: profileRouter,
  powerups: powerUpsRouter,
  account: accountRouter,
});

// export type definition of API
export type AppRouter = typeof appRouter;

/**
 * Create a server-side caller for the tRPC API.
 */
export const createCaller = createCallerFactory(appRouter);
