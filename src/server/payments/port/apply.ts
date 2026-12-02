import type {
  EntitlementHook,
  OrderRecord,
  OrderStatus,
  OrderStore,
  OrderTx,
  PortEvent,
} from "./types";

// The forward-only Order_Status transition table (requirement 3.6).
const NEXT: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ["paid", "failed", "expired"],
  paid: ["refunded", "partially_refunded", "disputed"],
  partially_refunded: ["refunded", "disputed"],
  disputed: ["paid", "refunded"],
  failed: [],
  expired: [],
  refunded: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return NEXT[from].includes(to);
}

export interface ApplyDeps {
  store: OrderStore;
  hooks: EntitlementHook;
  now: () => Date;
  /** Error-level JSON lines. Defaults to `console.error`. */
  log?: (line: Record<string, unknown>) => void;
}

const logLine = (deps: ApplyDeps, line: Record<string, unknown>) =>
  (deps.log ?? ((l) => console.error(JSON.stringify(l))))(line);

export type ApplyResult = "applied" | "stale" | "ignored" | "unknown_order";

/** The status an event asks for, given the order it targets. Null for an event that changes nothing. */
function targetStatus(event: PortEvent, order: OrderRecord, refunded: number): OrderStatus | null {
  switch (event.type) {
    case "checkout.completed":
      return "paid";
    case "checkout.expired":
      return "expired";
    case "payment.failed":
      return "failed";
    case "payment.refunded":
      return order.refundedMinor + refunded >= order.amountMinor
        ? "refunded"
        : "partially_refunded";
    case "payment.disputed":
      return "disputed";
    case "dispute.closed":
      return event.outcome === "won" ? "paid" : event.outcome === "lost" ? "refunded" : null;
    default:
      return null;
  }
}

async function runHook(
  hooks: EntitlementHook,
  order: OrderRecord,
  to: OrderStatus,
  tx: OrderTx,
): Promise<void> {
  if (to === "paid") {
    if (order.status === "disputed") await hooks.restore(order, tx);
    else await hooks.grant(order, tx);
  } else if (to === "refunded") await hooks.revoke(order, tx);
  else if (to === "disputed") await hooks.suspend(order, tx);
}

/**
 * Moves one order to `to` when the transition table allows it, calling the entitlement hook in the
 * same transaction. A change the table forbids is ignored as stale and calls no hook.
 * `refundedMinor` is what a refund event adds to the order's refunded total; a partial refund on a
 * partially refunded order keeps the status and only moves the total.
 */
export async function applyStatusChange(
  deps: ApplyDeps,
  order: OrderRecord,
  to: OrderStatus,
  eventId: string,
  refundedMinor = 0,
): Promise<"applied" | "stale"> {
  const sameStatusRefund =
    refundedMinor > 0 && order.status === "partially_refunded" && to === "partially_refunded";
  if (!sameStatusRefund && !canTransition(order.status, to)) {
    if (to === "paid" && (order.status === "failed" || order.status === "expired")) {
      // Money was taken for an order that can no longer be paid. Nothing repairs it, so say so.
      logLine(deps, {
        level: "error",
        event: "payments.paid_after_closed",
        orderId: order.id,
        eventId,
        orderStatus: order.status,
      });
    }
    return "stale";
  }
  const changed = await deps.store.transition(
    {
      orderId: order.id,
      from: order.status,
      to,
      eventId,
      at: deps.now(),
      ...(refundedMinor > 0
        ? { refund: { expected: order.refundedMinor, add: refundedMinor } }
        : {}),
    },
    (tx) => runHook(deps.hooks, order, to, tx),
  );
  return changed ? "applied" : "stale";
}

/** The one code path for webhooks and reconciliation. */
export async function applyPortEvent(deps: ApplyDeps, event: PortEvent): Promise<ApplyResult> {
  if (event.type === "unhandled") return "ignored";
  const order = event.orderId
    ? await deps.store.findById(event.orderId)
    : event.providerRef
      ? await deps.store.findByRef(event.provider, event.providerRef)
      : null;
  if (!order || order.provider !== event.provider) return "unknown_order";
  // A refund adds this event's amount (Adyen) or the part of the cumulative total not yet counted (Stripe).
  const refunded =
    event.type !== "payment.refunded"
      ? 0
      : (event.refundedMinor ?? Math.max(0, (event.refundedTotalMinor ?? 0) - order.refundedMinor));
  if (event.type === "payment.refunded" && refunded <= 0) return "stale";
  const to = targetStatus(event, order, refunded);
  if (!to) return "ignored";
  // A dispute can only close while the order is disputed; `pending -> paid` must not slip through.
  if (event.type === "dispute.closed" && order.status !== "disputed") return "stale";
  if (
    event.type === "checkout.completed" &&
    ((event.amountMinor !== undefined && event.amountMinor !== order.amountMinor) ||
      (event.currency !== undefined && event.currency !== order.currency))
  ) {
    logLine(deps, {
      level: "error",
      event: "payments.amount_mismatch",
      orderId: order.id,
      eventId: event.eventId,
    });
    return "ignored";
  }
  return applyStatusChange(deps, order, to, event.eventId, refunded);
}
