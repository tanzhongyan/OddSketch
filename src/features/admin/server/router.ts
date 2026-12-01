import { routeContract } from "@repo/shared/contract";
import { notImplemented } from "~/server/api/not-implemented";
import { limits } from "~/server/api/rate-limit";
import { adminGateProcedure, adminProcedure, createTRPCRouter } from "~/server/api/trpc";
import { requestRoutes } from "./requests";
import { staffRoutes } from "./staff";

const consoleRoute = adminProcedure.use(limits.admin);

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
  requests: createTRPCRouter({
    list: consoleRoute
      .input(routeContract["admin.requests.list"].input)
      .output(routeContract["admin.requests.list"].output)
      .query(() => notImplemented("admin-console")),
    get: consoleRoute
      .input(routeContract["admin.requests.get"].input)
      .output(routeContract["admin.requests.get"].output)
      .query(() => notImplemented("admin-console")),
    updateDraft: consoleRoute
      .input(routeContract["admin.requests.updateDraft"].input)
      .output(routeContract["admin.requests.updateDraft"].output)
      .mutation(() => notImplemented("admin-console")),
  }),
  daily: createTRPCRouter({
    schedule: consoleRoute
      .input(routeContract["admin.daily.schedule"].input)
      .output(routeContract["admin.daily.schedule"].output)
      .query(() => notImplemented("admin-console")),
    override: consoleRoute
      .input(routeContract["admin.daily.override"].input)
      .output(routeContract["admin.daily.override"].output)
      .mutation(() => notImplemented("admin-console")),
    clearOverride: consoleRoute
      .input(routeContract["admin.daily.clearOverride"].input)
      .output(routeContract["admin.daily.clearOverride"].output)
      .mutation(() => notImplemented("admin-console")),
  }),
  themeFailRates: consoleRoute
    .input(routeContract["admin.themeFailRates"].input)
    .output(routeContract["admin.themeFailRates"].output)
    .query(() => notImplemented("admin-console")),
  staff: createTRPCRouter(staffRoutes),
});
