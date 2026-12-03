import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

const requests = vi.hoisted(() => [] as Array<Record<string, unknown>>);

vi.mock("~/server/payments/port/registry", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/server/payments/port/registry")>()),
  getOrderProvider: () => ({
    name: "fake",
    isConfigured: () => true,
    webhookAck: "[accepted]",
    createCheckout: async (request: { orderId: string }) => {
      // Records whether the pending Order row already existed when the provider was called.
      const { db: liveDb } = await import("~/server/db");
      const { orders: orderRows } = await import("~/server/db/schema");
      const [row] = await liveDb.select().from(orderRows).where(eq(orderRows.id, request.orderId));
      requests.push({ ...request, pendingBeforeCall: row?.status === "pending" });
      return {
        checkoutUrl: "https://checkout.example.com/session/cs_test_1",
        providerRef: `cs_${request.orderId}`,
      };
    },
    getOrderStatus: async () => null,
    verifyWebhook: () => ({ ok: false, status: 400, reason: "unused" }),
  }),
}));

import { callerAs } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { orders } from "~/server/db/schema";
import { applyPortEvent } from "~/server/payments/port/apply";
import { createDbOrderStore } from "~/server/payments/port/db-store";
import type { PortEvent } from "~/server/payments/port/types";
import { seedCatalogue } from "./catalogue-seed";
import { sponsorEntitlementHook } from "./entitlement";
import { startSponsorCheckout } from "./sponsor";

const linked = (): SessionUser => ({
  id: randomUUID(),
  linked: true,
  provider: "google",
  aal: "aal1",
  totpAt: null,
});

async function checkedOut() {
  const session = linked();
  const caller = callerAs(session);
  await caller.points.balance();
  await caller.sponsor.checkout({ tier: "usd-4", cosmeticId: "goldie", ageConfirmed: true });
  const [order] = await db.select().from(orders).where(eq(orders.playerId, session.id));
  if (!order?.providerRef) throw new Error("checkout stored no provider ref");
  return { session, caller, order, sessionId: order.providerRef };
}

const event = (
  order: { id: string; providerRef: string | null },
  over: Partial<PortEvent>,
): PortEvent => ({
  eventId: randomUUID(),
  provider: "fake",
  type: "checkout.completed",
  providerRef: order.providerRef,
  orderId: order.id,
  rawType: "test.event",
  payload: {},
  amountMinor: 1500,
  currency: "SGD",
  ...over,
});

const apply = (e: PortEvent) =>
  applyPortEvent(
    { store: createDbOrderStore(db), hooks: sponsorEntitlementHook, now: () => new Date() },
    e,
  );

beforeAll(async () => {
  await seedCatalogue(db);
});

describe("sponsor.checkoutStatus", () => {
  it("stores a pending Order at checkout and reports pending", async () => {
    const { caller, order, sessionId } = await checkedOut();
    expect(order).toMatchObject({ status: "pending", amountMinor: 1500, currency: "SGD" });
    expect(await caller.sponsor.checkoutStatus({ sessionId })).toEqual({ status: "pending" });
  });

  it("finds the Order by its id, which is the return URL's session id", async () => {
    const { caller, order } = await checkedOut();
    expect(await caller.sponsor.checkoutStatus({ sessionId: order.id })).toEqual({
      status: "pending",
    });
  });

  it("reports paid only after the webhook, and keeps paid through a partial refund", async () => {
    const { caller, order, sessionId } = await checkedOut();
    await apply(event(order, {}));
    expect(await caller.sponsor.checkoutStatus({ sessionId })).toEqual({ status: "paid" });
    await apply(event(order, { type: "payment.refunded", refundedTotalMinor: 500 }));
    expect(await caller.sponsor.checkoutStatus({ sessionId })).toEqual({ status: "paid" });
  });

  it("ignores a refund on a pending order, since pending cannot be refunded", async () => {
    const { order } = await checkedOut();
    await apply(event(order, { type: "payment.refunded", refundedTotalMinor: 1500 }));
    const [row] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(row?.status).toBe("pending");
  });

  it("answers pending for another player's session and for an unknown one", async () => {
    const { sessionId, order } = await checkedOut();
    await apply(event(order, {}));
    const stranger = callerAs(linked());
    await stranger.points.balance();
    expect(await stranger.sponsor.checkoutStatus({ sessionId })).toEqual({ status: "pending" });
    expect(await stranger.sponsor.checkoutStatus({ sessionId: "cs_unknown" })).toEqual({
      status: "pending",
    });
  });

  it.each([
    ["checkout.expired", "expired"],
    ["payment.failed", "failed"],
  ] as const)("reports failed after %s", async (type, status) => {
    const { caller, order, sessionId } = await checkedOut();
    await apply(event(order, { type, amountMinor: undefined, currency: undefined }));
    expect(await caller.sponsor.checkoutStatus({ sessionId })).toEqual({ status: "failed" });
    const [row] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(row?.status).toBe(status);
  });

  it("never moves an expired order to paid", async () => {
    const { caller, order, sessionId } = await checkedOut();
    await apply(
      event(order, { type: "checkout.expired", amountMinor: undefined, currency: undefined }),
    );
    await apply(event(order, {}));
    expect(await caller.sponsor.checkoutStatus({ sessionId })).toEqual({ status: "failed" });
    const [row] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(row?.status).toBe("expired");
  });
});

describe("startSponsorCheckout", () => {
  it("inserts the pending Order before the provider call, then stores the provider ref", async () => {
    const session = linked();
    await callerAs(session).points.balance();
    const before = requests.length;

    const { url } = await startSponsorCheckout(db, {
      playerId: session.id,
      tier: "usd-4",
      cosmeticId: "goldie",
      now: Date.now(),
    });

    expect(url).toBe("https://checkout.example.com/session/cs_test_1");
    const request = requests[before];
    expect(request).toMatchObject({ pendingBeforeCall: true, idempotencyKey: request?.orderId });
    expect(String(request?.returnUrl)).toContain(
      `/sponsor?checkout=done&session_id=${request?.orderId}`,
    );
    const [order] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, String(request?.orderId)));
    expect(order).toMatchObject({
      status: "pending",
      providerRef: `cs_${request?.orderId}`,
      provider: "fake",
    });
  });
});
