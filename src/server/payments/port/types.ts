import type { db } from "~/server/db";

/** The database transaction a status change runs in; hooks write through it. */
export type OrderTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type OrderStatus =
  | "pending"
  | "paid"
  | "failed"
  | "expired"
  | "refunded"
  | "partially_refunded"
  | "disputed";

export type PortEventType =
  | "checkout.completed"
  | "checkout.expired"
  | "payment.failed"
  | "payment.refunded"
  | "payment.disputed"
  | "dispute.closed"
  | "unhandled";

/** A provider-neutral event. No provider types leak through this shape. */
export interface PortEvent {
  eventId: string;
  provider: string;
  type: PortEventType;
  /** The provider's checkout or payment reference, matching `orders.provider_ref`. */
  providerRef: string | null;
  /** The order id the provider echoes back (Adyen `merchantReference`). Wins over `providerRef`. */
  orderId?: string | null;
  /** On `payment.refunded`: the amount refunded by this event, integer minor units. */
  refundedMinor?: number;
  /** On `payment.refunded`: the cumulative amount refunded so far (Stripe), integer minor units. */
  refundedTotalMinor?: number;
  /** The provider's own event type, kept on the webhook_events row. */
  rawType: string;
  /** The verified provider payload, kept on the webhook_events row. */
  payload: Record<string, unknown>;
  /** On `checkout.completed`: what the provider says was paid. A mismatch with the order refuses the event. */
  amountMinor?: number;
  currency?: string;
  /** On `dispute.closed`. */
  outcome?: "won" | "lost";
}

export interface CheckoutRequest {
  orderId: string;
  productName: string;
  amountMinor: number;
  currency: string;
  returnUrl: string;
  /** Where Stripe sends the buyer when they cancel. Adyen ignores it. */
  cancelUrl?: string;
  metadata: Record<string, string>;
  idempotencyKey: string;
}

export interface CheckoutResponse {
  checkoutUrl: string;
  providerRef: string;
}

export type VerifyResult =
  | { ok: true; events: PortEvent[] }
  | { ok: false; status: 400 | 503; reason: string };

/** The provider-neutral payment port (payments-provider-port requirement 1). */
export interface OrderPaymentProvider {
  readonly name: string;
  isConfigured(): boolean;
  createCheckout(request: CheckoutRequest): Promise<CheckoutResponse>;
  /** Reads the provider's current view of an order by its reference. Null when unknown. */
  getOrderStatus(providerRef: string): Promise<OrderStatus | null>;
  /** Verifies the signature on the raw body first, then returns every normalised event. `nowSeconds` is for tests. */
  verifyWebhook(rawBody: string, headers: Headers, nowSeconds?: number): VerifyResult;
  /** What the webhook route must answer on success (Adyen needs a fixed body). */
  readonly webhookAck: string;
  /** Finds the order id for an event that does not carry one (Stripe disputes). */
  resolveOrderId?(event: PortEvent): Promise<string | null>;
}

export interface OrderRecord {
  id: string;
  provider: string;
  providerRef: string | null;
  playerId: string;
  productKey: string;
  /** The sponsor item the buyer picked at checkout. */
  cosmeticId: string | null;
  amountMinor: number;
  currency: string;
  status: OrderStatus;
  /** Sum of partial refunds applied so far, integer minor units. */
  refundedMinor: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface TransitionInput {
  orderId: string;
  from: OrderStatus;
  to: OrderStatus;
  eventId: string;
  at: Date;
  /** A refund to add to `refundedMinor`; `expected` is the total the caller read, checked in the compare-and-set. */
  refund?: { expected: number; add: number };
}

/** Orders storage. `transition` is an atomic compare-and-set plus an audit row. */
export interface OrderStore {
  findByRef(provider: string, providerRef: string): Promise<OrderRecord | null>;
  findById(id: string): Promise<OrderRecord | null>;
  /** Oldest first, at most `limit` rows. */
  listPendingBefore(provider: string, cutoff: Date, limit: number): Promise<OrderRecord[]>;
  /**
   * Moves the order from `from` to `to` only if it is still in `from`, writes the audit row, and
   * runs `afterChange(tx)` in the same transaction; a throw there rolls the whole change back.
   * `from` may equal `to` for a partial refund. Returns false when the order was no longer in
   * `from` (or its refund total moved), or when this event id already made this change.
   */
  transition(
    input: TransitionInput,
    afterChange?: (tx: OrderTx) => Promise<void>,
  ): Promise<boolean>;
}

/**
 * What the sponsor-and-cosmetics spec registers to grant or revoke what an order bought. Hooks
 * write through the `tx` they are given, so a failed commit leaves no entitlement.
 */
export interface EntitlementHook {
  grant(order: OrderRecord, tx: OrderTx): Promise<void>;
  revoke(order: OrderRecord, tx: OrderTx): Promise<void>;
  suspend(order: OrderRecord, tx: OrderTx): Promise<void>;
  restore(order: OrderRecord, tx: OrderTx): Promise<void>;
}
