import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PortEvent, VerifyResult } from "./types";

// One fake provider, named "stripe" so the handler accepts the route name. Tests set what a body verifies to.
const fake = vi.hoisted(() => {
  const bodies = new Map<string, VerifyResult>();
  return {
    bodies,
    configured: true,
    provider: {
      name: "stripe" as string,
      webhookAck: '{"received":true}' as string,
      isConfigured: () => fake.configured,
      createCheckout: async () => ({ providerRef: "unused", checkoutUrl: "https://x" }),
      getOrderStatus: async () => null,
      verifyWebhook: (raw: string): VerifyResult =>
        bodies.get(raw) ?? { ok: false, status: 400, reason: "Bad signature" },
      resolveOrderId: undefined as undefined | ((event: PortEvent) => Promise<string | null>),
    },
  };
});

vi.mock("~/server/payments/port/registry", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/server/payments/port/registry")>()),
  getOrderProvider: () => fake.provider,
}));

// The receipt would look up the buyer's email in Supabase. These tests only count the calls.
vi.mock("~/server/payments/receipt", () => ({ sendAdyenReceipt: vi.fn(async () => {}) }));

vi.mock("~/server/log", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/server/log")>();
  return { ...actual, logError: vi.fn(actual.logError) };
});

import { seedCatalogue } from "~/features/cosmetics/server";
import "~/features/cosmetics/server"; // registers the sponsor entitlement hook with the port
import { callerAs } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { orderStatusAudit, orders, webhookEvents } from "~/server/db/schema";
import { logError } from "~/server/log";
import { entitlementHook } from "~/server/payments/port/registry";
import { sendAdyenReceipt } from "~/server/payments/receipt";
import { handlePortWebhook } from "./webhook";

const linked = (): SessionUser => ({
  id: randomUUID(),
  linked: true,
  provider: "google",
  aal: "aal1",
  totpAt: null,
});

/** A pending sponsor order for a fresh player, with a provider reference the events can name. */
async function pendingOrder(provider: "stripe" | "adyen" = "stripe") {
  const session = linked();
  await callerAs(session).points.balance();
  const id = randomUUID();
  const providerRef = `cs_${id}`;
  await db.insert(orders).values({
    id,
    provider,
    providerRef,
    playerId: session.id,
    productKey: "sponsor_usd_2",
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

const paidEvent = (
  order: { id: string; providerRef: string },
  eventId: string,
  provider: "stripe" | "adyen" = "stripe",
): PortEvent => ({
  eventId,
  provider,
  type: "checkout.completed",
  providerRef: order.providerRef,
  orderId: order.id,
  rawType: provider === "adyen" ? "AUTHORISATION" : "checkout.session.completed",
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
  fake.configured = true;
  fake.provider.name = "stripe";
  fake.provider.webhookAck = '{"received":true}';
  fake.provider.resolveOrderId = undefined;
  vi.mocked(sendAdyenReceipt).mockClear();
  vi.mocked(logError).mockClear();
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

  it("logs webhook.unknown_order and still acknowledges a paid event for no known order", async () => {
    const missing = { id: randomUUID(), providerRef: `cs_${randomUUID()}` };
    const eventId = `evt_${randomUUID()}`;
    const body = deliver([paidEvent(missing, eventId)]);

    const response = await send(body);
    expect(response.status).toBe(200);
    expect(logError).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "webhook.unknown_order",
        eventId,
        type: "checkout.completed",
      }),
    );
    const [row] = await db
      .select({ status: webhookEvents.status })
      .from(webhookEvents)
      .where(and(eq(webhookEvents.provider, "stripe"), eq(webhookEvents.eventId, eventId)));
    expect(row?.status).toBe("processed");
  });

  it("acknowledges an Adyen batch with its fixed body, and answers 503 when Adyen is not configured", async () => {
    fake.provider.name = "adyen";
    fake.provider.webhookAck = "[accepted]";
    const order = await pendingOrder("adyen");
    const body = deliver([paidEvent(order, `evt_${randomUUID()}`, "adyen")]);

    const ok = await send(body, "adyen");
    expect(ok.status).toBe(200);
    expect(await ok.text()).toBe("[accepted]");

    fake.configured = false;
    const unset = await send(body, "adyen");
    expect(unset.status).toBe(503);
  });

  it("answers 500 for an Adyen batch whose second item fails, keeps the first applied, and applies only the second on retry", async () => {
    fake.provider.name = "adyen";
    fake.provider.webhookAck = "[accepted]";
    const first = await pendingOrder("adyen");
    const second = await pendingOrder("adyen");
    const body = deliver([
      paidEvent(first, `evt_${randomUUID()}`, "adyen"),
      paidEvent(second, `evt_${randomUUID()}`, "adyen"),
    ]);

    const realGrant = entitlementHook.grant.bind(entitlementHook);
    const grant = vi.spyOn(entitlementHook, "grant").mockImplementation(async (order, tx) => {
      if (order.id === second.id) throw new Error("transient database error");
      return realGrant(order, tx);
    });
    const failed = await send(body, "adyen");
    grant.mockRestore();
    expect(failed.status).toBe(500);
    expect(await statusOf(first.id)).toBe("paid");
    expect(await statusOf(second.id)).toBe("pending");

    const retried = await send(body, "adyen");
    expect(retried.status).toBe(200);
    expect(await statusOf(second.id)).toBe("paid");
    const firstAudits = await db
      .select()
      .from(orderStatusAudit)
      .where(eq(orderStatusAudit.orderId, first.id));
    expect(firstAudits).toHaveLength(1);
  });

  it("resolves the order of a Stripe dispute that carries no order id, and marks the order disputed", async () => {
    const order = await pendingOrder();
    await send(deliver([paidEvent(order, `evt_${randomUUID()}`)]));
    fake.provider.resolveOrderId = async () => order.id;

    const eventId = `evt_${randomUUID()}`;
    const dispute: PortEvent = {
      eventId,
      provider: "stripe",
      type: "payment.disputed",
      providerRef: null,
      rawType: "charge.dispute.created",
      payload: {},
    };
    const response = await send(deliver([dispute]));
    expect(response.status).toBe(200);
    expect(await statusOf(order.id)).toBe("disputed");
    const [row] = await db
      .select({ orderId: webhookEvents.orderId })
      .from(webhookEvents)
      .where(and(eq(webhookEvents.provider, "stripe"), eq(webhookEvents.eventId, eventId)));
    expect(row?.orderId).toBe(order.id);
  });

  it("sends the Adyen receipt once, on the first delivery of a paid event", async () => {
    fake.provider.name = "adyen";
    fake.provider.webhookAck = "[accepted]";
    const order = await pendingOrder("adyen");
    const body = deliver([paidEvent(order, `evt_${randomUUID()}`, "adyen")]);

    await send(body, "adyen");
    await send(body, "adyen");
    expect(sendAdyenReceipt).toHaveBeenCalledTimes(1);
  });

  it("answers 200 and logs webhook.post_commit_failed when a post-commit effect throws after the event applied", async () => {
    fake.provider.name = "adyen";
    fake.provider.webhookAck = "[accepted]";
    const order = await pendingOrder("adyen");
    const body = deliver([paidEvent(order, `evt_${randomUUID()}`, "adyen")]);
    vi.mocked(sendAdyenReceipt).mockRejectedValueOnce(new Error("mail relay down"));

    const response = await send(body, "adyen");
    expect(response.status).toBe(200);
    expect(await statusOf(order.id)).toBe("paid");
    expect(logError).toHaveBeenCalledWith(
      expect.objectContaining({ event: "webhook.post_commit_failed" }),
    );
  });
});

describe("handlePortWebhook: redelivery and receipt lookup branches", () => {
  it("applies a redelivered event whose earlier row was still only received", async () => {
    const order = await pendingOrder();
    const eventId = `evt_${randomUUID()}`;
    await db.insert(webhookEvents).values({
      provider: "stripe",
      eventId,
      type: "checkout.session.completed",
      payload: {},
      orderId: order.id,
      status: "received",
    });

    const response = await send(deliver([paidEvent(order, eventId)]));
    expect(response.status).toBe(200);
    expect(await statusOf(order.id)).toBe("paid");
    const [row] = await db
      .select({ status: webhookEvents.status })
      .from(webhookEvents)
      .where(and(eq(webhookEvents.provider, "stripe"), eq(webhookEvents.eventId, eventId)));
    expect(row?.status).toBe("processed");
  });

  it("answers 200 and changes no order for an event type the port does not use", async () => {
    const order = await pendingOrder();
    const eventId = `evt_${randomUUID()}`;
    const unused: PortEvent = {
      eventId,
      provider: "stripe",
      type: "unhandled",
      providerRef: order.providerRef,
      rawType: "customer.created",
      payload: {},
    };
    const response = await send(deliver([unused]));
    expect(response.status).toBe(200);
    expect(await statusOf(order.id)).toBe("pending");
    expect(sendAdyenReceipt).not.toHaveBeenCalled();
  });

  it("finds an Adyen order by its provider reference when the event names no order id", async () => {
    fake.provider.name = "adyen";
    fake.provider.webhookAck = "[accepted]";
    const order = await pendingOrder("adyen");
    const event: PortEvent = { ...paidEvent(order, `evt_${randomUUID()}`, "adyen"), orderId: null };
    const response = await send(deliver([event]), "adyen");
    expect(response.status).toBe(200);
    expect(await statusOf(order.id)).toBe("paid");
    expect(sendAdyenReceipt).toHaveBeenCalledWith(expect.objectContaining({ id: order.id }));
  });

  it("logs unknown_order and sends no receipt when an Adyen event matches no order", async () => {
    fake.provider.name = "adyen";
    fake.provider.webhookAck = "[accepted]";
    const event: PortEvent = {
      ...paidEvent(
        { id: randomUUID(), providerRef: `cs_missing_${randomUUID()}` },
        `evt_${randomUUID()}`,
        "adyen",
      ),
      orderId: null,
    };
    const response = await send(deliver([event]), "adyen");
    expect(response.status).toBe(200);
    expect(sendAdyenReceipt).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledWith(
      expect.objectContaining({ event: "webhook.unknown_order" }),
    );
  });

  it("sends no Adyen receipt for a Stripe payment", async () => {
    const order = await pendingOrder();
    await send(deliver([paidEvent(order, `evt_${randomUUID()}`)]));
    expect(await statusOf(order.id)).toBe("paid");
    expect(sendAdyenReceipt).not.toHaveBeenCalled();
  });
});
