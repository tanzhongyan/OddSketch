import { createHmac, randomUUID } from "node:crypto";
import { and, count, eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { __setAnalyticsAdapterForTests } from "~/server/analytics";
import { db } from "~/server/db";
import { inventory, players, pointsLedger, webhookEvents } from "~/server/db/schema";
import { handlePaymentWebhook } from "~/server/payments/webhook";
import { POST } from "./route";

const sign = (body: string, secret: string, offsetSeconds = 0): string => {
  const timestamp = (Math.floor(Date.now() / 1000) + offsetSeconds).toString();
  const signature = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return `t=${timestamp},v1=${signature}`;
};

const postEvent = (body: string, signature: string) =>
  POST(
    new Request("http://localhost/api/webhooks/stripe", {
      method: "POST",
      headers: { "stripe-signature": signature },
      body,
    }),
  );

describe("stripe webhook route", () => {
  afterEach(() => {
    __setAnalyticsAdapterForTests(null);
  });

  it("rejects a bad signature and expired timestamps", async () => {
    const badRes = await postEvent('{"id":"evt_bad"}', "t=1,v1=deadbeef");
    expect(badRes.status).toBe(400);

    const body = JSON.stringify({
      id: "evt_stale",
      type: "checkout.session.completed",
      data: { object: {} },
    });
    const staleRes = await postEvent(body, sign(body, "whsec_test_secret", -400));
    expect(staleRes.status).toBe(400);
  });

  it("returns 400 on malformed JSON with a valid signature", async () => {
    const badJson = "{invalid-json";
    const res = await postEvent(badJson, sign(badJson, "whsec_test_secret"));
    expect(res.status).toBe(400);
  });

  it("records the event once across replays and runs analytics once outside the transaction", async () => {
    const tracked: string[] = [];
    __setAnalyticsAdapterForTests({
      async capture(payload) {
        tracked.push(`${payload.event}:${payload.distinctId}`);
      },
      async getFeatureFlag() {
        return false;
      },
    });

    const eventId = `evt_${Date.now()}`;
    const body = JSON.stringify({
      id: eventId,
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test",
          customer: "cus_test",
          payment_status: "paid",
          amount_total: 1500,
          currency: "sgd",
        },
      },
    });
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const validSig = createHmac("sha256", "whsec_test_secret")
      .update(`${timestamp}.${body}`)
      .digest("hex");
    const rotatedHeader = `t=${timestamp},v1=deadbeef,v1=${validSig}`;

    const first = await postEvent(body, rotatedHeader);
    expect(first.status).toBe(200);
    await expect(first.json()).resolves.toEqual({ received: true, deduped: false });

    const second = await postEvent(body, rotatedHeader);
    expect(second.status).toBe(200);
    await expect(second.json()).resolves.toEqual({ received: true, deduped: true });

    const rows = await db.select().from(webhookEvents).where(eq(webhookEvents.eventId, eventId));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe("processed");
    expect(tracked).toEqual(["subscription_started:cus_test"]);
  });

  it("rolls back idempotency row when transactional onEvent fails so retries process cleanly", async () => {
    const eventId = `evt_rollback_${Date.now()}`;
    const body = JSON.stringify({
      id: eventId,
      type: "checkout.session.completed",
      data: {
        object: {
          customer: "cus_retry",
          payment_status: "paid",
          amount_total: 1000,
          currency: "usd",
        },
      },
    });
    const makeReq = () =>
      new Request("http://localhost/api/webhooks/payments/stripe", {
        method: "POST",
        headers: { "stripe-signature": sign(body, "whsec_test_secret") },
        body,
      });

    await expect(
      handlePaymentWebhook(makeReq(), "stripe", {
        onEvent: async () => {
          throw new Error("domain write failed");
        },
      }),
    ).rejects.toThrow("domain write failed");

    const beforeRetry = await db
      .select({ value: count() })
      .from(webhookEvents)
      .where(eq(webhookEvents.eventId, eventId));
    expect(beforeRetry[0]?.value).toBe(0);

    const retryRes = await handlePaymentWebhook(makeReq(), "stripe", {
      onEvent: async () => undefined,
    });
    expect(retryRes.status).toBe(200);
    await expect(retryRes.json()).resolves.toEqual({ received: true, deduped: false });

    const afterRetry = await db
      .select()
      .from(webhookEvents)
      .where(eq(webhookEvents.eventId, eventId));
    expect(afterRetry).toHaveLength(1);
    expect(afterRetry[0]?.status).toBe("processed");
  });

  it("a paid sponsor checkout grants the item and bonus once per order, and a refund takes them back", async () => {
    const playerId = randomUUID();
    await db.insert(players).values({ id: playerId, handle: `sponsor-${playerId.slice(0, 8)}` });
    const metadata = {
      orderId: randomUUID(),
      playerId,
      tier: "sgd-15",
      productKey: "sponsor_sgd_15",
    };
    const send = (id: string, type: string, object: Record<string, unknown>) => {
      const body = JSON.stringify({ id, type, data: { object: { ...object, metadata } } });
      return postEvent(body, sign(body, "whsec_test_secret"));
    };
    const paid = { id: "cs_sponsor", payment_status: "paid", amount_total: 1500, currency: "sgd" };
    const goldie = () =>
      db
        .select()
        .from(inventory)
        .where(and(eq(inventory.playerId, playerId), eq(inventory.cosmeticId, "goldie")));
    const bonusRows = () =>
      db
        .select()
        .from(pointsLedger)
        .where(and(eq(pointsLedger.playerId, playerId), eq(pointsLedger.reason, "sponsor_bonus")));

    expect(
      (await send(`evt_paid_${randomUUID()}`, "checkout.session.completed", paid)).status,
    ).toBe(200);
    expect(
      (await send(`evt_paid_${randomUUID()}`, "checkout.session.completed", paid)).status,
    ).toBe(200);
    expect(await goldie()).toMatchObject([{ source: "sponsor", orderId: metadata.orderId }]);
    expect((await bonusRows()).map((row) => row.delta)).toEqual([1500]);

    const refund = {
      id: "ch_sponsor",
      amount: 1500,
      amount_refunded: 1500,
      refunded: true,
      currency: "sgd",
    };
    expect((await send(`evt_refund_${randomUUID()}`, "charge.refunded", refund)).status).toBe(200);
    expect((await goldie())[0]?.revokedAt).not.toBeNull();

    await db.delete(players).where(eq(players.id, playerId));
  });

  it("a refund webhook that arrives before the paid webhook leaves the order with nothing", async () => {
    const playerId = randomUUID();
    await db.insert(players).values({ id: playerId, handle: `sponsor-${playerId.slice(0, 8)}` });
    const metadata = {
      orderId: randomUUID(),
      playerId,
      tier: "sgd-5",
      productKey: "sponsor_sgd_5",
    };
    const send = (id: string, type: string, object: Record<string, unknown>) => {
      const body = JSON.stringify({ id, type, data: { object: { ...object, metadata } } });
      return postEvent(body, sign(body, "whsec_test_secret"));
    };

    await send(`evt_refund_${randomUUID()}`, "charge.refunded", {
      id: "ch_early",
      amount: 500,
      amount_refunded: 500,
      refunded: true,
      currency: "sgd",
    });
    await send(`evt_paid_${randomUUID()}`, "checkout.session.completed", {
      id: "cs_late",
      payment_status: "paid",
      amount_total: 500,
      currency: "sgd",
    });

    const owned = await db.select().from(inventory).where(eq(inventory.playerId, playerId));
    const ledger = await db.select().from(pointsLedger).where(eq(pointsLedger.playerId, playerId));
    expect(owned).toEqual([]);
    expect(ledger).toEqual([]);

    await db.delete(players).where(eq(players.id, playerId));
  });

  it("does not grant entitlement for unpaid async checkout until async_payment_succeeded arrives", async () => {
    const playerId = randomUUID();
    await db.insert(players).values({ id: playerId, handle: `paynow-${playerId.slice(0, 8)}` });
    const metadata = {
      orderId: randomUUID(),
      playerId,
      tier: "sgd-15",
      productKey: "sponsor_sgd_15",
    };
    const send = (id: string, type: string, object: Record<string, unknown>) => {
      const body = JSON.stringify({ id, type, data: { object: { ...object, metadata } } });
      return postEvent(body, sign(body, "whsec_test_secret"));
    };

    try {
      const pendingRes = await send(`evt_unpaid_${randomUUID()}`, "checkout.session.completed", {
        id: "cs_paynow",
        payment_status: "unpaid",
        amount_total: 1500,
        currency: "sgd",
      });
      expect(pendingRes.status).toBe(200);
      expect(await db.select().from(inventory).where(eq(inventory.playerId, playerId))).toEqual([]);
      expect(
        await db.select().from(pointsLedger).where(eq(pointsLedger.playerId, playerId)),
      ).toEqual([]);

      const settledRes = await send(
        `evt_async_ok_${randomUUID()}`,
        "checkout.session.async_payment_succeeded",
        {
          id: "cs_paynow",
          payment_status: "paid",
          amount_total: 1500,
          currency: "sgd",
        },
      );
      expect(settledRes.status).toBe(200);
      expect(
        await db.select().from(inventory).where(eq(inventory.playerId, playerId)),
      ).toMatchObject([{ cosmeticId: "goldie", source: "sponsor", orderId: metadata.orderId }]);
      const ledger = await db
        .select()
        .from(pointsLedger)
        .where(and(eq(pointsLedger.playerId, playerId), eq(pointsLedger.reason, "sponsor_bonus")));
      expect(ledger.map((row) => row.delta)).toEqual([1500]);
    } finally {
      await db.delete(players).where(eq(players.id, playerId));
    }
  });

  it("wires Stripe dispute lifecycle webhooks end-to-end: suspend on created, restore on won, revoke on lost", async () => {
    const playerId = randomUUID();
    await db.insert(players).values({ id: playerId, handle: `dispute-${playerId.slice(0, 8)}` });
    const metadata = {
      orderId: randomUUID(),
      playerId,
      tier: "sgd-15",
      productKey: "sponsor_sgd_15",
    };
    const send = (id: string, type: string, object: Record<string, unknown>) => {
      const body = JSON.stringify({ id, type, data: { object: { ...object, metadata } } });
      return postEvent(body, sign(body, "whsec_test_secret"));
    };
    const goldie = () =>
      db
        .select()
        .from(inventory)
        .where(and(eq(inventory.playerId, playerId), eq(inventory.cosmeticId, "goldie")));

    try {
      expect(
        (
          await send(`evt_paid_${randomUUID()}`, "checkout.session.completed", {
            id: "cs_disp",
            payment_status: "paid",
            amount_total: 1500,
            currency: "sgd",
          })
        ).status,
      ).toBe(200);

      expect(
        (
          await send(`evt_disp_open_${randomUUID()}`, "charge.dispute.created", {
            id: "dp_1",
            amount: 1500,
            currency: "sgd",
          })
        ).status,
      ).toBe(200);
      expect((await goldie())[0]?.suspendedAt).not.toBeNull();
      expect((await goldie())[0]?.revokedAt).toBeNull();

      expect(
        (
          await send(`evt_disp_won_${randomUUID()}`, "charge.dispute.closed", {
            id: "dp_1",
            status: "won",
            amount: 1500,
            currency: "sgd",
          })
        ).status,
      ).toBe(200);
      expect((await goldie())[0]?.suspendedAt).toBeNull();
      expect((await goldie())[0]?.revokedAt).toBeNull();

      expect(
        (
          await send(`evt_disp_open2_${randomUUID()}`, "charge.dispute.created", {
            id: "dp_2",
            amount: 1500,
            currency: "sgd",
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await send(`evt_disp_lost_${randomUUID()}`, "charge.dispute.closed", {
            id: "dp_2",
            status: "lost",
            amount: 1500,
            currency: "sgd",
          })
        ).status,
      ).toBe(200);
      expect((await goldie())[0]?.revokedAt).not.toBeNull();

      const revokes = await db
        .select()
        .from(pointsLedger)
        .where(
          and(eq(pointsLedger.playerId, playerId), eq(pointsLedger.reason, "sponsor_bonus_revoke")),
        );
      expect(revokes.map((row) => row.delta)).toEqual([-1500]);
    } finally {
      await db.delete(players).where(eq(players.id, playerId));
    }
  });

  it("resolves unexpanded Stripe Dispute metadata from the prior checkout webhook event", async () => {
    const playerId = randomUUID();
    await db.insert(players).values({ id: playerId, handle: `unexp-${playerId.slice(0, 8)}` });
    const metadata = {
      orderId: randomUUID(),
      playerId,
      tier: "sgd-15",
      productKey: "sponsor_sgd_15",
    };
    const piId = `pi_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const chId = `ch_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const eventIds: string[] = [];
    const postRaw = (id: string, type: string, object: Record<string, unknown>) => {
      eventIds.push(id);
      const body = JSON.stringify({ id, type, data: { object } });
      return postEvent(body, sign(body, "whsec_test_secret"));
    };
    const goldie = () =>
      db
        .select()
        .from(inventory)
        .where(and(eq(inventory.playerId, playerId), eq(inventory.cosmeticId, "goldie")));

    try {
      expect(
        (
          await postRaw(`evt_paid_${randomUUID()}`, "checkout.session.completed", {
            id: `cs_${randomUUID().slice(0, 8)}`,
            payment_status: "paid",
            payment_intent: piId,
            amount_total: 1500,
            currency: "sgd",
            metadata,
          })
        ).status,
      ).toBe(200);

      expect(
        (
          await postRaw(`evt_disp_unexp_${randomUUID()}`, "charge.dispute.created", {
            id: "dp_unexp",
            payment_intent: piId,
            charge: chId,
            metadata: {},
            amount: 1500,
            currency: "sgd",
          })
        ).status,
      ).toBe(200);
      expect((await goldie())[0]?.suspendedAt).not.toBeNull();

      expect(
        (
          await postRaw(`evt_disp_warn_${randomUUID()}`, "charge.dispute.closed", {
            id: "dp_unexp",
            status: "warning_closed",
            payment_intent: piId,
            charge: chId,
            metadata: {},
            amount: 1500,
            currency: "sgd",
          })
        ).status,
      ).toBe(200);
      expect((await goldie())[0]?.suspendedAt).toBeNull();
      expect((await goldie())[0]?.revokedAt).toBeNull();
    } finally {
      for (const id of eventIds) {
        await db.delete(webhookEvents).where(eq(webhookEvents.eventId, id));
      }
      await db.delete(players).where(eq(players.id, playerId));
    }
  });
});
