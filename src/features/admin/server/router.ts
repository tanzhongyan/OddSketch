import { routeContract } from "@repo/shared/contract";
import { notImplemented } from "~/server/api/not-implemented";
import { limits } from "~/server/api/rate-limit";
import {
  adminGateProcedure,
  adminProcedure,
  createTRPCRouter,
  superAdminProcedure,
} from "~/server/api/trpc";
import { requestRoutes } from "./requests";

const staffRoute = superAdminProcedure.use(limits.admin);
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
    list: consoleRoute.query(() => notImplemented("admin-console")),
    get: consoleRoute.query(() => notImplemented("admin-console")),
    updateDraft: consoleRoute.mutation(() => notImplemented("admin-console")),
  }),
  daily: createTRPCRouter({
    schedule: consoleRoute.query(() => notImplemented("admin-console")),
    override: consoleRoute.mutation(() => notImplemented("admin-console")),
    clearOverride: consoleRoute.mutation(() => notImplemented("admin-console")),
  }),
  themeFailRates: consoleRoute.query(() => notImplemented("admin-console")),
  staff: createTRPCRouter({
    list: staffRoute.query(() => notImplemented("admin-access")),
    grant: staffRoute.mutation(() => notImplemented("admin-access")),
    revoke: staffRoute.mutation(() => notImplemented("admin-access")),
    resetFactor: staffRoute.mutation(() => notImplemented("admin-access")),
  }),
});
