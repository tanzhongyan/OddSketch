import { describe, expect, it, vi } from "vitest";
import { createFakeOrderStore, createFakeProvider, makeOrder } from "./fakes";
import { reconcileOrders } from "./reconcile";

const NOW = new Date("2026-12-02T12:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000);

const setup = (orders = [makeOrder({ createdAt: hoursAgo(2) })]) => {
  const store = createFakeOrderStore(orders);
  const provider = createFakeProvider();
  const hooks = {
    grant: vi.fn(async () => {}),
    revoke: vi.fn(async () => {}),
    suspend: vi.fn(async () => {}),
    restore: vi.fn(async () => {}),
  };
  const log = vi.fn();
  const run = () => reconcileOrders({ store, hooks, now: () => NOW, log }, provider);
  return { store, provider, hooks, log, run };
};

describe("reconcileOrders", () => {
  it("skips orders pending for less than an hour", async () => {
    const s = setup([makeOrder({ createdAt: hoursAgo(0.5) })]);
    await expect(s.run()).resolves.toMatchObject({ checked: 0 });
    expect(s.provider.statusCalls).toEqual([]);
  });

  it("applies a final provider status through the webhook path and grants", async () => {
    const s = setup();
    s.provider.setStatus("ref-1", "paid");
    await expect(s.run()).resolves.toMatchObject({ checked: 1, applied: 1 });
    expect(s.store.get("order-1")?.status).toBe("paid");
    expect(s.hooks.grant).toHaveBeenCalledTimes(1);
  });

  it("leaves a still-pending order alone before 48 hours", async () => {
    const s = setup([makeOrder({ createdAt: hoursAgo(47) })]);
    s.provider.setStatus("ref-1", "pending");
    await expect(s.run()).resolves.toMatchObject({ applied: 0, expired: 0 });
    expect(s.store.get("order-1")?.status).toBe("pending");
  });

  it("expires an order pending for more than 48 hours", async () => {
    const s = setup([makeOrder({ createdAt: hoursAgo(49) })]);
    s.provider.setStatus("ref-1", "pending");
    await expect(s.run()).resolves.toMatchObject({ expired: 1 });
    expect(s.store.get("order-1")?.status).toBe("expired");
    expect(s.hooks.grant).not.toHaveBeenCalled();
  });

  it("expires an old order that never got a provider reference", async () => {
    const s = setup([makeOrder({ providerRef: null, createdAt: hoursAgo(50) })]);
    await expect(s.run()).resolves.toMatchObject({ expired: 1 });
  });

  it("is idempotent: a second run changes nothing", async () => {
    const s = setup();
    s.provider.setStatus("ref-1", "paid");
    await s.run();
    const auditAfterFirst = s.store.audit.length;
    await expect(s.run()).resolves.toMatchObject({ checked: 0, applied: 0 });
    expect(s.store.audit).toHaveLength(auditAfterFirst);
    expect(s.hooks.grant).toHaveBeenCalledTimes(1);
  });

  it("logs an error line when the provider status cannot be applied", async () => {
    const s = setup();
    s.provider.setStatus("ref-1", "refunded");
    const result = await s.run();
    expect(result.mismatches).toEqual(["order-1"]);
    expect(s.log).toHaveBeenCalledWith(
      expect.objectContaining({ event: "payments.reconcile.mismatch", orderId: "order-1" }),
    );
  });

  it("keeps going when the provider throws for one order", async () => {
    const s = setup([
      makeOrder({ id: "o1", providerRef: "r1", createdAt: hoursAgo(3) }),
      makeOrder({ id: "o2", providerRef: "r2", createdAt: hoursAgo(3) }),
    ]);
    const original = s.provider.getOrderStatus;
    s.provider.getOrderStatus = async (ref) => {
      if (ref === "r1") throw new Error("down");
      return original(ref);
    };
    s.provider.setStatus("r2", "paid");
    await expect(s.run()).resolves.toMatchObject({ checked: 2, applied: 1, errors: 1 });
    expect(s.store.get("o2")?.status).toBe("paid");
  });

  it("checks the oldest pending orders first, up to the limit, and reports the rest", async () => {
    const s = setup([
      makeOrder({ id: "new", providerRef: "ref-new", createdAt: hoursAgo(3) }),
      makeOrder({ id: "old", providerRef: "ref-old", createdAt: hoursAgo(30) }),
      makeOrder({ id: "mid", providerRef: "ref-mid", createdAt: hoursAgo(10) }),
    ]);
    const report = await reconcileOrders(
      { store: s.store, hooks: s.hooks, now: () => NOW, log: s.log },
      s.provider,
      2,
    );
    expect(s.provider.statusCalls).toEqual(["ref-old", "ref-mid"]);
    expect(report).toMatchObject({ checked: 2, hasMore: true });
  });
});
