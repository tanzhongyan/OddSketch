import { type ReconcileDeps, reconcileOrders } from "./reconcile";
import type { OrderPaymentProvider } from "./types";

export interface ReconcileHandlerOptions {
  authorized: (request: Request) => boolean;
  deps: () => ReconcileDeps;
  /** Null when the configured provider has no secrets yet. */
  provider: () => OrderPaymentProvider | null;
}

/** The hourly `payments.reconcile` route (GET, guarded by the cron secret). */
export function createReconcileHandler(options: ReconcileHandlerOptions) {
  return async (request: Request): Promise<Response> => {
    if (!options.authorized(request)) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    const provider = options.provider();
    if (!provider?.isConfigured()) {
      return Response.json({ error: "Payments are not configured" }, { status: 503 });
    }
    const report = await reconcileOrders(options.deps(), provider);
    return Response.json(report, { status: report.errors > 0 ? 500 : 200 });
  };
}
