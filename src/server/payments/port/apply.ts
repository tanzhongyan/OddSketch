import type { EntitlementHook, OrderRecord, OrderStatus, OrderStore, PortEvent } from "./types";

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
}

export type ApplyResult = "applied" | "stale" | "ignored" | "unknown_order";

/** The status an event asks for, given the order it targets. Null for an event that changes nothing. */
function targetStatus(event: PortEvent, order: OrderRecord): OrderStatus | null {
  switch (event.type) {
    case "checkout.completed":
      return "paid";
    case "checkout.expired":
      return "expired";
    case "payment.failed":
      return "failed";
    case "payment.refunded":
      return (event.refundedMinor ?? 0) >= order.amountMinor ? "refunded" : "partially_refunded";
    case "payment.disputed":
      return "disputed";
    case "dispute.closed":
      return event.outcome === "won" ? "paid" : event.outcome === "lost" ? "refunded" : null;
    default:
      return null;
  }
}

async function runHook(hooks: EntitlementHook, order: OrderRecord, to: OrderStatus): Promise<void> {
  if (to === "paid") {
    if (order.status === "disputed") await hooks.restore(order);
    else await hooks.grant(order);
  } else if (to === "refunded") await hooks.revoke(order);
  else if (to === "disputed") await hooks.suspend(order);
}

/**
 * Moves one order to `to` when the transition table allows it, calling the entitlement hook in the
 * same transaction. A change the table forbids is ignored as stale and calls no hook.
 */
export async function applyStatusChange(
  deps: ApplyDeps,
  order: OrderRecord,
  to: OrderStatus,
  eventId: string,
): Promise<"applied" | "stale"> {
  if (!canTransition(order.status, to)) return "stale";
  const changed = await deps.store.transition(
    { orderId: order.id, from: order.status, to, eventId, at: deps.now() },
    () => runHook(deps.hooks, order, to),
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
  const to = targetStatus(event, order);
  if (!to) return "ignored";
  // A dispute can only close while the order is disputed; `pending -> paid` must not slip through.
  if (event.type === "dispute.closed" && order.status !== "disputed") return "stale";
  return applyStatusChange(deps, order, to, event.eventId);
}
