import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { applyPortEvent, canTransition } from "./apply";
import { createFakeOrderStore, makeOrder } from "./fakes";
import type { EntitlementHook, OrderStatus, PortEvent } from "./types";

const ALL: OrderStatus[] = [
  "pending",
  "paid",
  "failed",
  "expired",
  "refunded",
  "partially_refunded",
  "disputed",
];

const ALLOWED: Record<OrderStatus, OrderStatus[]> = {
  pending: ["paid", "failed", "expired"],
  paid: ["refunded", "partially_refunded", "disputed"],
  partially_refunded: ["refunded", "disputed"],
  disputed: ["paid", "refunded"],
  failed: [],
  expired: [],
  refunded: [],
};

const hooks = () => {
  const h = {
    grant: vi.fn(async () => {}),
    revoke: vi.fn(async () => {}),
    suspend: vi.fn(async () => {}),
    restore: vi.fn(async () => {}),
  };
  return h satisfies EntitlementHook;
};

const ev = (type: PortEvent["type"], extra: Partial<PortEvent> = {}): PortEvent => ({
  eventId: `e-${type}-${Math.random()}`,
  provider: "fake",
  type,
  providerRef: "ref-1",
  rawType: type,
  payload: {},
  ...extra,
});

const setup = (status: OrderStatus = "pending", amountMinor = 1500) => {
  const store = createFakeOrderStore([makeOrder({ providerRef: "ref-1", status, amountMinor })]);
  const h = hooks();
  const log = vi.fn();
  const run = (event: PortEvent) =>
    applyPortEvent({ store, hooks: h, now: () => new Date(), log }, event);
  return { store, h, log, run, order: () => store.get("order-1") };
};

describe("transition table", () => {
  it.each(ALL.flatMap((from) => ALL.map((to) => [from, to] as const)))("%s -> %s", (from, to) => {
    expect(canTransition(from, to)).toBe(ALLOWED[from].includes(to));
  });
});

describe("applyPortEvent", () => {
  it("pays a pending order and grants once", async () => {
    const s = setup();
    await expect(s.run(ev("checkout.completed"))).resolves.toBe("applied");
    expect(s.order()?.status).toBe("paid");
    expect(s.h.grant).toHaveBeenCalledTimes(1);
    expect(s.store.audit).toHaveLength(1);
    expect(s.store.audit[0]).toMatchObject({ from: "pending", to: "paid" });
  });

  it("ignores a repeated checkout.completed as stale", async () => {
    const s = setup();
    await s.run(ev("checkout.completed"));
    await expect(s.run(ev("checkout.completed"))).resolves.toBe("stale");
    expect(s.h.grant).toHaveBeenCalledTimes(1);
    expect(s.store.audit).toHaveLength(1);
  });

  it("sets failed and expired without granting", async () => {
    const a = setup();
    await a.run(ev("payment.failed"));
    expect(a.order()?.status).toBe("failed");
    const b = setup();
    await b.run(ev("checkout.expired"));
    expect(b.order()?.status).toBe("expired");
    expect(a.h.grant).not.toHaveBeenCalled();
    expect(b.h.grant).not.toHaveBeenCalled();
  });

  it("a full refund revokes; a partial refund keeps the entitlement", async () => {
    const full = setup("paid");
    await full.run(ev("payment.refunded", { refundedMinor: 1500 }));
    expect(full.order()?.status).toBe("refunded");
    expect(full.h.revoke).toHaveBeenCalledTimes(1);

    const part = setup("paid");
    await part.run(ev("payment.refunded", { refundedMinor: 500 }));
    expect(part.order()?.status).toBe("partially_refunded");
    expect(part.h.revoke).not.toHaveBeenCalled();
  });

  it("a dispute suspends, a won dispute restores, a lost dispute refunds and revokes", async () => {
    const won = setup("paid");
    await won.run(ev("payment.disputed"));
    expect(won.order()?.status).toBe("disputed");
    expect(won.h.suspend).toHaveBeenCalledTimes(1);
    await won.run(ev("dispute.closed", { outcome: "won" }));
    expect(won.order()?.status).toBe("paid");
    expect(won.h.restore).toHaveBeenCalledTimes(1);

    const lost = setup("paid");
    await lost.run(ev("payment.disputed"));
    await lost.run(ev("dispute.closed", { outcome: "lost" }));
    expect(lost.order()?.status).toBe("refunded");
    expect(lost.h.revoke).toHaveBeenCalledTimes(1);
  });

  it("ignores out-of-order events and calls no hook", async () => {
    const s = setup("pending");
    await expect(s.run(ev("payment.refunded", { refundedMinor: 1500 }))).resolves.toBe("stale");
    await expect(s.run(ev("dispute.closed", { outcome: "won" }))).resolves.toBe("stale");
    expect(s.order()?.status).toBe("pending");
    for (const fn of Object.values(s.h)) expect(fn).not.toHaveBeenCalled();
  });

  it("returns unknown for an unhandled type or a reference with no order", async () => {
    const s = setup();
    await expect(s.run(ev("unhandled"))).resolves.toBe("ignored");
    await expect(s.run(ev("checkout.completed", { providerRef: "nope" }))).resolves.toBe(
      "unknown_order",
    );
    await expect(s.run(ev("checkout.completed", { providerRef: null }))).resolves.toBe(
      "unknown_order",
    );
  });

  it("finds the order by the echoed order id when the provider reference is unknown", async () => {
    const s = setup();
    await expect(
      s.run(ev("checkout.completed", { providerRef: null, orderId: "order-1" })),
    ).resolves.toBe("applied");
    expect(s.order()?.status).toBe("paid");
  });

  it("rolls the status back when the entitlement hook throws", async () => {
    const s = setup();
    s.h.grant.mockRejectedValueOnce(new Error("boom"));
    await expect(s.run(ev("checkout.completed"))).rejects.toThrow("boom");
    expect(s.order()?.status).toBe("pending");
    expect(s.store.audit).toHaveLength(0);
  });

  it("two partial refunds that add up to the price end refunded and revoke once", async () => {
    const s = setup("paid", 1500);
    await expect(s.run(ev("payment.refunded", { refundedMinor: 500 }))).resolves.toBe("applied");
    expect(s.order()).toMatchObject({ status: "partially_refunded", refundedMinor: 500 });
    await expect(s.run(ev("payment.refunded", { refundedMinor: 400 }))).resolves.toBe("applied");
    expect(s.order()).toMatchObject({ status: "partially_refunded", refundedMinor: 900 });
    expect(s.h.revoke).not.toHaveBeenCalled();
    await expect(s.run(ev("payment.refunded", { refundedMinor: 600 }))).resolves.toBe("applied");
    expect(s.order()).toMatchObject({ status: "refunded", refundedMinor: 1500 });
    expect(s.h.revoke).toHaveBeenCalledTimes(1);
  });

  it("a cumulative refund total adds only the part above what is counted", async () => {
    const s = setup("paid", 1500);
    await expect(s.run(ev("payment.refunded", { refundedTotalMinor: 500 }))).resolves.toBe(
      "applied",
    );
    expect(s.order()?.refundedMinor).toBe(500);
    await expect(s.run(ev("payment.refunded", { refundedTotalMinor: 400 }))).resolves.toBe("stale");
    expect(s.order()?.refundedMinor).toBe(500);
  });

  it("any order of cumulative refund totals never counts more than the price", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.integer({ min: 0, max: 1500 }), { minLength: 1, maxLength: 12 }),
        async (totals) => {
          const s = setup("paid", 1500);
          for (const total of totals) {
            await s.run(ev("payment.refunded", { refundedTotalMinor: total }));
          }
          const counted = s.order()?.refundedMinor ?? -1;
          expect(counted).toBe(Math.max(0, ...totals));
          expect(counted).toBeLessThanOrEqual(1500);
        },
      ),
      { numRuns: 100 },
    );
  });

  it("does not count a redelivered refund event twice", async () => {
    const s = setup("paid", 1500);
    const refund = ev("payment.refunded", { refundedMinor: 500 });
    await s.run(refund);
    await expect(s.run(refund)).resolves.toBe("stale");
    expect(s.order()?.refundedMinor).toBe(500);
  });

  it("a paid event on a failed or expired order is stale, grants nothing and logs an error", async () => {
    for (const status of ["failed", "expired"] as const) {
      const s = setup(status);
      const paid = ev("checkout.completed", { eventId: "evt-late" });
      await expect(s.run(paid)).resolves.toBe("stale");
      expect(s.order()?.status).toBe(status);
      expect(s.h.grant).not.toHaveBeenCalled();
      expect(s.log).toHaveBeenCalledTimes(1);
      expect(s.log).toHaveBeenCalledWith(
        expect.objectContaining({
          level: "error",
          orderId: "order-1",
          eventId: "evt-late",
        }),
      );
    }
  });

  it("refuses a paid event whose amount or currency differs from the order", async () => {
    const s = setup("pending", 1500);
    await expect(
      s.run(ev("checkout.completed", { amountMinor: 1, currency: "SGD" })),
    ).resolves.toBe("ignored");
    await expect(
      s.run(ev("checkout.completed", { amountMinor: 1500, currency: "USD" })),
    ).resolves.toBe("ignored");
    expect(s.order()?.status).toBe("pending");
    expect(s.log).toHaveBeenCalledTimes(2);
    await expect(
      s.run(ev("checkout.completed", { amountMinor: 1500, currency: "SGD" })),
    ).resolves.toBe("applied");
  });

  it("hands the store's transaction to the hook", async () => {
    const s = setup();
    await s.run(ev("checkout.completed"));
    const [, tx] = s.h.grant.mock.calls[0] as unknown as [unknown, unknown];
    expect(tx).toBeDefined();
  });
});
