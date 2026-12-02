import "~/features/cosmetics/server"; // registers the sponsor entitlement hook with the payment port
import { cronAuthorized } from "~/server/cron";
import { db } from "~/server/db";
import { logError } from "~/server/log";
import { createDbOrderStore } from "~/server/payments/port/db-store";
import { createReconcileHandler } from "~/server/payments/port/reconcile-handler";
import { entitlementHook, getOrderProvider } from "~/server/payments/port/registry";

/** Hourly `payments.reconcile`: finds stuck or mismatched orders. Guarded by `CRON_SECRET`. */
export const GET = createReconcileHandler({
  authorized: cronAuthorized,
  provider: getOrderProvider,
  deps: () => ({
    store: createDbOrderStore(db),
    hooks: entitlementHook,
    now: () => new Date(),
    log: (line) =>
      logError({
        ...line,
        requestId: "payments.reconcile",
        event: String(line.event),
        error: String(line.error ?? line.event),
      }),
  }),
});
