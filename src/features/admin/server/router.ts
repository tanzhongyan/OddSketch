import { routeContract } from "@repo/shared/contract";
import { limits } from "~/server/api/rate-limit";
import { adminGateProcedure, createTRPCRouter } from "~/server/api/trpc";
import { analyticsRoutes } from "./analytics";
import { dailyRoutes, themeFailRatesRoute } from "./daily";
import { adminFeedbackRoutes } from "./feedback";
import { auditRoutes, flagRoutes, paymentRoutes } from "./owner";
import { adminPartnerRoutes } from "./partners";
import { requestRoutes, requestsGroupRoutes } from "./requests";
import { roomRoutes } from "./rooms";
import { catalogRoutes, powerupRoutes } from "./shop";
import { staffRoutes } from "./staff";
import { userRoutes } from "./users";

export const adminRouter = createTRPCRouter({
  whoami: adminGateProcedure
    .use(limits.admin)
    .output(routeContract["admin.whoami"].output)
    .query(({ ctx }) =>
      ctx.adminStep === "ready"
        ? { step: "ready" as const, role: ctx.adminRole }
        : { step: "verify" as const },
    ),
  ...requestRoutes,
  requests: createTRPCRouter(requestsGroupRoutes),
  daily: createTRPCRouter(dailyRoutes),
  themeFailRates: themeFailRatesRoute,
  rooms: createTRPCRouter(roomRoutes),
  catalog: createTRPCRouter(catalogRoutes),
  powerups: createTRPCRouter(powerupRoutes),
  users: createTRPCRouter(userRoutes),
  feedback: createTRPCRouter(adminFeedbackRoutes),
  partners: createTRPCRouter(adminPartnerRoutes),
  analytics: createTRPCRouter(analyticsRoutes),
  staff: createTRPCRouter(staffRoutes),
  audit: createTRPCRouter(auditRoutes),
  payments: createTRPCRouter(paymentRoutes),
  flags: createTRPCRouter(flagRoutes),
});
