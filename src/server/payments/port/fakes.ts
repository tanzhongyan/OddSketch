import type {
  CheckoutRequest,
  CheckoutResponse,
  OrderPaymentProvider,
  OrderRecord,
  OrderStatus,
  OrderStore,
  OrderTx,
  PortEvent,
  TransitionInput,
  VerifyResult,
} from "./types";

export function makeOrder(overrides: Partial<OrderRecord> = {}): OrderRecord {
  return {
    id: "order-1",
    provider: "fake",
    providerRef: "ref-1",
    playerId: "11111111-1111-4111-8111-111111111111",
    productKey: "sponsor_usd_2",
    cosmeticId: null,
    amountMinor: 200,
    currency: "USD",
    status: "pending",
    refundedMinor: 0,
    createdAt: new Date("2026-12-01T00:00:00Z"),
    updatedAt: new Date("2026-12-01T00:00:00Z"),
    ...overrides,
  };
}

export interface FakeOrderStore extends OrderStore {
  get(id: string): OrderRecord | undefined;
  audit: (TransitionInput & { at: Date })[];
}

/** In-memory order store. A throw in `afterChange` leaves the order and audit untouched. */
export function createFakeOrderStore(initial: OrderRecord[] = []): FakeOrderStore {
  const orders = new Map(initial.map((o) => [o.id, { ...o }]));
  const audit: FakeOrderStore["audit"] = [];
  return {
    audit,
    get: (id) => orders.get(id),
    async findById(id) {
      const o = orders.get(id);
      return o ? { ...o } : null;
    },
    async findByRef(provider, providerRef) {
      for (const o of orders.values()) {
        if (o.provider === provider && o.providerRef === providerRef) return { ...o };
      }
      return null;
    },
    async listPendingBefore(provider, cutoff, limit) {
      return [...orders.values()]
        .filter((o) => o.provider === provider && o.status === "pending" && o.createdAt < cutoff)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .slice(0, limit)
        .map((o) => ({ ...o }));
    },
    async transition(input, afterChange) {
      const order = orders.get(input.orderId);
      if (!order || order.status !== input.from) return false;
      if (input.refund && order.refundedMinor !== input.refund.expected) return false;
      const seen = audit.some(
        (a) => a.orderId === input.orderId && a.eventId === input.eventId && a.to === input.to,
      );
      if (seen) return false;
      const before = { ...order };
      order.status = input.to;
      order.updatedAt = input.at;
      if (input.refund) order.refundedMinor += input.refund.add;
      try {
        // The fake has no database; hooks under test only need a value to pass along.
        await afterChange?.({} as OrderTx);
      } catch (error) {
        orders.set(order.id, before);
        throw error;
      }
      audit.push({ ...input });
      return true;
    },
  };
}

export interface FakeProvider extends OrderPaymentProvider {
  /** Sets what `getOrderStatus` answers for a reference. */
  setStatus(providerRef: string, status: OrderStatus | null): void;
  /** Event lists `verifyWebhook` returns when the body equals the key. */
  events: Map<string, PortEvent[]>;
  statusCalls: string[];
}

/** In-memory provider. A body is valid only when it is a key of `events`. */
export function createFakeProvider(name = "fake"): FakeProvider {
  const statuses = new Map<string, OrderStatus | null>();
  const events = new Map<string, PortEvent[]>();
  const statusCalls: string[] = [];
  return {
    name,
    events,
    statusCalls,
    webhookAck: "[accepted]",
    isConfigured: () => true,
    setStatus: (ref, status) => void statuses.set(ref, status),
    async createCheckout(request: CheckoutRequest): Promise<CheckoutResponse> {
      const providerRef = `fake_${request.idempotencyKey}`;
      return { providerRef, checkoutUrl: `https://fake.test/pay/${providerRef}` };
    },
    async getOrderStatus(providerRef) {
      statusCalls.push(providerRef);
      return statuses.get(providerRef) ?? null;
    },
    verifyWebhook(rawBody): VerifyResult {
      const list = events.get(rawBody);
      return list
        ? { ok: true, events: list }
        : { ok: false, status: 400, reason: "bad signature" };
    },
  };
}
