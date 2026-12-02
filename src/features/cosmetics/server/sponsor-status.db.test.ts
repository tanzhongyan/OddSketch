import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("~/server/payments", () => ({
  getPaymentProvider: () => ({
    name: "fake",
    isConfigured: () => true,
    createCheckout: async () => ({
      checkoutUrl: "https://checkout.example.com/session/cs_test_1",
      sessionId: `cs_${randomUUID()}`,
    }),
  }),
}));

import { callerAs } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { orders } from "~/server/db/schema";
import type { NormalizedPaymentEvent } from "~/server/payments/types";
import { seedCatalogue } from "./catalogue-seed";
import { sponsorPaymentHook } from "./entitlement";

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
  await caller.sponsor.checkout({ tier: "sgd-15", ageConfirmed: true });
  const [order] = await db.select().from(orders).where(eq(orders.playerId, session.id));
  if (!order?.providerRef) throw new Error("checkout stored no order");
  return { session, caller, order, sessionId: order.providerRef };
}

const event = (
  order: { id: string; playerId: string },
  over: Partial<NormalizedPaymentEvent>,
): NormalizedPaymentEvent => ({
  eventId: randomUUID(),
  provider: "fake",
  type: "checkout.completed",
  rawType: "checkout.session.completed",
  customerId: null,
  clientReferenceId: null,
  amountMinor: 1500,
  currency: "SGD",
  metadata: {
    orderId: order.id,
    playerId: order.playerId,
    tier: "sgd-15",
    productKey: "sponsor_sgd_15",
  },
  refund: null,
  dispute: null,
  payload: {},
  ...over,
});

const hook = (e: NormalizedPaymentEvent) => db.transaction((tx) => sponsorPaymentHook(tx, e));

beforeAll(async () => {
  await seedCatalogue(db);
});

describe("sponsor.checkoutStatus", () => {
  it("stores a pending Order at checkout and reports pending", async () => {
    const { caller, order, sessionId } = await checkedOut();
    expect(order).toMatchObject({ status: "pending", amountMinor: 1500, currency: "SGD" });
    expect(await caller.sponsor.checkoutStatus({ sessionId })).toEqual({ status: "pending" });
  });

  it("reports paid only after the webhook, and keeps paid through a partial refund", async () => {
    const { caller, order, sessionId } = await checkedOut();
    await hook(event(order, {}));
    expect(await caller.sponsor.checkoutStatus({ sessionId })).toEqual({ status: "paid" });
    await hook(event(order, { type: "payment.refunded", refund: "partial" }));
    expect(await caller.sponsor.checkoutStatus({ sessionId })).toEqual({ status: "paid" });
  });

  it("ignores an event that is not a forward transition", async () => {
    const { order } = await checkedOut();
    await hook(event(order, { type: "payment.refunded", refund: "full" }));
    const [row] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(row?.status).toBe("pending");
  });

  it("answers pending for another player's session and for an unknown one", async () => {
    const { sessionId, order } = await checkedOut();
    await hook(event(order, {}));
    const stranger = callerAs(linked());
    await stranger.points.balance();
    expect(await stranger.sponsor.checkoutStatus({ sessionId })).toEqual({ status: "pending" });
    expect(await stranger.sponsor.checkoutStatus({ sessionId: "cs_unknown" })).toEqual({
      status: "pending",
    });
  });

  it.each([
    ["checkout.session.expired"],
    ["payment_intent.payment_failed"],
    ["checkout.session.async_payment_failed"],
  ])("reports failed after %s", async (rawType) => {
    const { caller, order, sessionId } = await checkedOut();
    await hook(event(order, { type: "unhandled", rawType, amountMinor: null, currency: null }));
    expect(await caller.sponsor.checkoutStatus({ sessionId })).toEqual({ status: "failed" });
    const [row] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(row?.status).toBe(rawType === "checkout.session.expired" ? "expired" : "failed");
  });

  it("still lets a paid event through after a failed attempt, and never moves a paid order back", async () => {
    const { caller, order, sessionId } = await checkedOut();
    await hook(event(order, { type: "unhandled", rawType: "payment_intent.payment_failed" }));
    await hook(event(order, {}));
    expect(await caller.sponsor.checkoutStatus({ sessionId })).toEqual({ status: "paid" });
    await hook(event(order, { type: "unhandled", rawType: "checkout.session.expired" }));
    const [row] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(row?.status).toBe("paid");
  });
});
