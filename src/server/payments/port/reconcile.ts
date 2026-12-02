import { type ApplyDeps, applyStatusChange } from "./apply";
import type { OrderPaymentProvider, OrderStatus } from "./types";

const HOUR_MS = 3_600_000;
const STALE_AFTER_MS = 48 * HOUR_MS;
/** Statuses a pending order can move to: the only ones a provider can report as final. */
const FINAL: readonly OrderStatus[] = ["paid", "failed", "expired"];

export interface ReconcileDeps extends ApplyDeps {
  log: (line: Record<string, unknown>) => void;
}

/** Orders checked per run, oldest first. After an outage the rest wait for the next run. */
const BATCH_LIMIT = 200;

export interface ReconcileReport {
  checked: number;
  /** True when more pending orders were left for the next run. */
  hasMore: boolean;
  applied: number;
  expired: number;
  errors: number;
  /** Order ids whose provider status could not be applied; shown in the admin payments view. */
  mismatches: string[];
}

/**
 * The daily `payments.reconcile` job (requirement 5). Checks every order pending for over an hour,
 * applies a final provider status through the same path as a webhook, and expires orders pending
 * over 48 hours. A second run on the same data changes nothing.
 */
export async function reconcileOrders(
  deps: ReconcileDeps,
  provider: OrderPaymentProvider,
  limit = BATCH_LIMIT,
): Promise<ReconcileReport> {
  const now = deps.now();
  const found = await deps.store.listPendingBefore(
    provider.name,
    new Date(now.getTime() - HOUR_MS),
    limit + 1,
  );
  const pending = found.slice(0, limit);
  const report: ReconcileReport = {
    checked: pending.length,
    hasMore: found.length > limit,
    applied: 0,
    expired: 0,
    errors: 0,
    mismatches: [],
  };

  for (const order of pending) {
    const tooOld = now.getTime() - order.createdAt.getTime() > STALE_AFTER_MS;
    try {
      const reported = order.providerRef ? await provider.getOrderStatus(order.providerRef) : null;
      if (reported && FINAL.includes(reported)) {
        const result = await applyStatusChange(
          deps,
          order,
          reported,
          `reconcile:${order.id}:${reported}`,
        );
        if (result === "applied") report.applied += 1;
        continue;
      }
      if (reported && reported !== "pending" && !FINAL.includes(reported)) {
        // The provider reports a status a pending order cannot reach (for example refunded).
        report.mismatches.push(order.id);
        deps.log({
          level: "error",
          event: "payments.reconcile.mismatch",
          orderId: order.id,
          orderStatus: order.status,
          providerStatus: reported,
        });
        continue;
      }
      if (tooOld) {
        const result = await applyStatusChange(
          deps,
          order,
          "expired",
          `reconcile:${order.id}:expired`,
        );
        if (result === "applied") report.expired += 1;
      }
    } catch (error) {
      report.errors += 1;
      deps.log({
        level: "error",
        event: "payments.reconcile.failed",
        orderId: order.id,
        error: error instanceof Error ? error.message : "unknown",
      });
    }
  }
  return report;
}
