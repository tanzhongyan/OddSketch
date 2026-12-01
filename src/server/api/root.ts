import { exampleRouter } from "~/features/_example/server/router";
import { adminRouter } from "~/features/ad-bounties/server/admin-router";
import { adsRouter } from "~/features/ad-bounties/server/ads-router";
import { votesRouter } from "~/features/ad-bounties/server/votes-router";
import { dailyRouter } from "~/features/daily-dig/server/router";
import { feedbackRouter } from "~/features/feedback/server/router";
import { roomsRouter } from "~/features/ghost-rooms/server/router";
import { pointsRouter } from "~/features/points/server/router";
import { flagsRouter } from "~/features/shop/server/flags-router";
import { createCallerFactory, createTRPCRouter } from "~/server/api/trpc";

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
  ads: adsRouter,
  votes: votesRouter,
  admin: adminRouter,
  flags: flagsRouter,
});

// export type definition of API
export type AppRouter = typeof appRouter;

/**
 * Create a server-side caller for the tRPC API.
 */
export const createCaller = createCallerFactory(appRouter);
