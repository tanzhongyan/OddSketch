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
  /** On `dispute.closed`. */
  outcome?: "won" | "lost";
}

export interface CheckoutRequest {
  orderId: string;
  productName: string;
  amountMinor: number;
  currency: string;
  returnUrl: string;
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
  /** Verifies the signature on the raw body first, then returns every normalised event. */
  verifyWebhook(rawBody: string, headers: Headers): VerifyResult;
  /** What the webhook route must answer on success (Adyen needs a fixed body). */
  readonly webhookAck: string;
}

export interface OrderRecord {
  id: string;
  provider: string;
  providerRef: string | null;
  playerId: string;
  productKey: string;
  amountMinor: number;
  currency: string;
  status: OrderStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface TransitionInput {
  orderId: string;
  from: OrderStatus;
  to: OrderStatus;
  eventId: string;
  at: Date;
}

/** Orders storage. `transition` is an atomic compare-and-set plus an audit row. */
export interface OrderStore {
  findByRef(provider: string, providerRef: string): Promise<OrderRecord | null>;
  findById(id: string): Promise<OrderRecord | null>;
  listPendingBefore(provider: string, cutoff: Date): Promise<OrderRecord[]>;
  /**
   * Moves the order from `from` to `to` only if it is still in `from`, writes the audit row, and
   * runs `afterChange` in the same transaction; a throw there rolls the whole change back.
   * Returns false when the order was no longer in `from`.
   */
  transition(input: TransitionInput, afterChange?: () => Promise<void>): Promise<boolean>;
}

/** What the sponsor-and-cosmetics spec registers to grant or revoke what an order bought. */
export interface EntitlementHook {
  grant(order: OrderRecord): Promise<void>;
  revoke(order: OrderRecord): Promise<void>;
  suspend(order: OrderRecord): Promise<void>;
  restore(order: OrderRecord): Promise<void>;
}
