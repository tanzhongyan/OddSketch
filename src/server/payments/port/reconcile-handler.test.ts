import { describe, expect, it, vi } from "vitest";
import { createFakeOrderStore, createFakeProvider, makeOrder } from "./fakes";
import { createReconcileHandler } from "./reconcile-handler";

const hooks = {
  grant: vi.fn(async () => {}),
  revoke: vi.fn(async () => {}),
  suspend: vi.fn(async () => {}),
  restore: vi.fn(async () => {}),
};

const req = () => new Request("http://localhost/api/cron/payments-reconcile");

const build = (
  authorized: boolean,
  provider = createFakeProvider() as ReturnType<typeof createFakeProvider> | null,
) => {
  const store = createFakeOrderStore([makeOrder({ createdAt: new Date("2026-12-01T00:00:00Z") })]);
  const handler = createReconcileHandler({
    authorized: () => authorized,
    deps: () => ({ store, hooks, now: () => new Date("2026-12-02T12:00:00Z"), log: () => {} }),
    provider: () => provider,
  });
  return { handler, store, provider };
};

describe("payments reconcile route handler", () => {
  it("answers 401 without the cron secret and touches nothing", async () => {
    const { handler, provider } = build(false);
    const response = await handler(req());
    expect(response.status).toBe(401);
    expect(provider?.statusCalls).toEqual([]);
  });

  it("answers 503 when no provider is configured", async () => {
    const { handler } = build(true, null);
    expect((await handler(req())).status).toBe(503);
  });

  it("runs the reconcile and returns its report", async () => {
    const { handler, provider, store } = build(true);
    provider?.setStatus("ref-1", "paid");
    const response = await handler(req());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ checked: 1, applied: 1 });
    expect(store.get("order-1")?.status).toBe("paid");
  });

  it("answers 500 with the report when an order fails", async () => {
    const { handler, provider } = build(true);
    if (provider)
      provider.getOrderStatus = async () => {
        throw new Error("down");
      };
    const response = await handler(req());
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ errors: 1 });
  });
});
