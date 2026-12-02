import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PortEvent, VerifyResult } from "./types";

// One fake provider, named "stripe" so the handler accepts the route name. Tests set what a body verifies to.
const fake = vi.hoisted(() => {
  const bodies = new Map<string, VerifyResult>();
  return {
    bodies,
    provider: {
      name: "stripe",
      webhookAck: '{"received":true}',
      isConfigured: () => true,
      createCheckout: async () => ({ providerRef: "unused", checkoutUrl: "https://x" }),
      getOrderStatus: async () => null,
      verifyWebhook: (raw: string): VerifyResult =>
        bodies.get(raw) ?? { ok: false, status: 400, reason: "Bad signature" },
    },
  };
});

vi.mock("~/server/payments/port/registry", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/server/payments/port/registry")>()),
  getOrderProvider: () => fake.provider,
}));

import { seedCatalogue } from "~/features/cosmetics/server";
import "~/features/cosmetics/server"; // registers the sponsor entitlement hook with the port
import { callerAs } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { orderStatusAudit, orders, webhookEvents } from "~/server/db/schema";
import { entitlementHook } from "~/server/payments/port/registry";
import { handlePortWebhook } from "./webhook";

const linked = (): SessionUser => ({
  id: randomUUID(),
  linked: true,
  provider: "google",
  aal: "aal1",
  totpAt: null,
});

/** A pending sponsor order for a fresh player, with a provider reference the events can name. */
async function pendingOrder() {
  const session = linked();
  await callerAs(session).points.balance();
  const id = randomUUID();
  const providerRef = `cs_${id}`;
  await db.insert(orders).values({
    id,
    provider: "stripe",
    providerRef,
    playerId: session.id,
    productKey: "sponsor_sgd_5",
    amountMinor: 500,
    currency: "SGD",
  });
  return { id, providerRef, playerId: session.id };
}

/** Registers a body that verifies to these events, and returns the body. */
function deliver(events: PortEvent[]): string {
  const body = `body-${randomUUID()}`;
  fake.bodies.set(body, { ok: true, events });
  return body;
}

const send = (body: string, provider = "stripe") =>
  handlePortWebhook(
    new Request(`https://oddsketch.test/api/webhooks/payments/${provider}`, {
      method: "POST",
      body,
    }),
    provider,
  );

const paidEvent = (order: { id: string; providerRef: string }, eventId: string): PortEvent => ({
  eventId,
  provider: "stripe",
  type: "checkout.completed",
  providerRef: order.providerRef,
  orderId: order.id,
  rawType: "checkout.session.completed",
  payload: {},
  amountMinor: 500,
  currency: "SGD",
});

const statusOf = async (id: string) => {
  const [row] = await db.select().from(orders).where(eq(orders.id, id));
  return row?.status;
};

beforeAll(async () => {
  await seedCatalogue(db);
});

beforeEach(() => {
  fake.bodies.clear();
});

describe("handlePortWebhook", () => {
  it("applies a first delivery once, records the event with its order, and acknowledges", async () => {
    const order = await pendingOrder();
    const eventId = `evt_${randomUUID()}`;
    const body = deliver([paidEvent(order, eventId)]);

    const response = await send(body);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('{"received":true}');
    expect(await statusOf(order.id)).toBe("paid");

    const [row] = await db
      .select()
      .from(webhookEvents)
      .where(and(eq(webhookEvents.provider, "stripe"), eq(webhookEvents.eventId, eventId)));
    expect(row).toMatchObject({ status: "processed", orderId: order.id });
  });

  it("changes nothing when the same event is delivered again", async () => {
    const order = await pendingOrder();
    const body = deliver([paidEvent(order, `evt_${randomUUID()}`)]);
    await send(body);
    const again = await send(body);
    expect(again.status).toBe(200);
    expect(await statusOf(order.id)).toBe("paid");
    const audits = await db
      .select()
      .from(orderStatusAudit)
      .where(eq(orderStatusAudit.orderId, order.id));
    expect(audits).toHaveLength(1);
  });

  it("answers 500 when applying fails, and applies the retry", async () => {
    const order = await pendingOrder();
    const body = deliver([paidEvent(order, `evt_${randomUUID()}`)]);

    const grant = vi
      .spyOn(entitlementHook, "grant")
      .mockRejectedValueOnce(new Error("transient database error"));
    const failed = await send(body);
    expect(failed.status).toBe(500);
    expect(await statusOf(order.id)).toBe("pending");

    const retried = await send(body);
    expect(retried.status).toBe(200);
    expect(await statusOf(order.id)).toBe("paid");
    grant.mockRestore();
  });

  it("answers 400 for a body the provider does not verify, and changes nothing", async () => {
    const order = await pendingOrder();
    const response = await send("tampered body");
    expect(response.status).toBe(400);
    expect(await statusOf(order.id)).toBe("pending");
  });

  it("answers 404 for a provider name the app does not know", async () => {
    const response = await send("anything", "paddle");
    expect(response.status).toBe(404);
  });
});
