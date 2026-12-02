import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

const SUPER_ADMIN_ID = vi.hoisted(() => {
  const id = "9e9e9e9e-9e9e-4e9e-8e9e-9e9e9e9e9e9e";
  vi.stubEnv("SUPER_ADMIN_USER_IDS", id);
  return id;
});

import { aal2Session, callerAs, grantStaffForTest } from "~/server/api/test-session";
import { recordAudit } from "~/server/auth/audit";
import { db } from "~/server/db";
import {
  adminAudit,
  inventory,
  players,
  sponsorRevocations,
  webhookEvents,
} from "~/server/db/schema";
import { registerPaymentProvider } from "~/server/payments";

const cleanup = {
  players: [] as string[],
  orders: [] as string[],
  webhooks: [] as string[],
};

afterEach(async () => {
  for (const id of cleanup.webhooks.splice(0)) {
    await db.delete(webhookEvents).where(eq(webhookEvents.eventId, id));
  }
  for (const orderId of cleanup.orders.splice(0)) {
    await db.delete(sponsorRevocations).where(eq(sponsorRevocations.orderId, orderId));
    await db.delete(inventory).where(eq(inventory.orderId, orderId));
  }
  for (const id of cleanup.players.splice(0)) {
    await db.delete(players).where(eq(players.id, id));
  }
});

const superCaller = () => callerAs(aal2Session(SUPER_ADMIN_ID));

describe("super-admin owner routes (audit, payments, flags)", () => {
  it("denies Staff with NOT_FOUND on all owner routes", async () => {
    const staffId = randomUUID();
    await grantStaffForTest(staffId);
    const staff = callerAs(aal2Session(staffId));
    const today = new Date().toISOString().slice(0, 10);

    await expect(staff.admin.audit.list({ from: today, to: today })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(staff.admin.payments.issues()).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(staff.admin.payments.reconcile({ orderId: randomUUID() })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(staff.admin.flags.list()).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("admin.audit.list filters by actor, action, target, result and looks up by id", async () => {
    const targetId = `target-${randomUUID().slice(0, 8)}`;
    const id = await recordAudit(db, {
      actorId: SUPER_ADMIN_ID,
      actorRole: "super_admin",
      action: "item.retire",
      targetType: "cosmetic",
      targetId,
      detail: { reason: "Testing owner audit browser" },
      result: "ok",
      requestId: "req-owner-test",
    });

    const today = new Date().toISOString().slice(0, 10);
    const filtered = await superCaller().admin.audit.list({
      from: today,
      to: today,
      actorId: SUPER_ADMIN_ID,
      action: "item.retire",
      targetId,
      result: "ok",
    });
    expect(filtered.items).toHaveLength(1);
    expect(filtered.items[0]).toMatchObject({ id, targetId, action: "item.retire" });

    // Direct lookup by id even with a different date range
    const byId = await superCaller().admin.audit.list({
      from: "2020-01-01",
      to: "2020-01-02",
      id,
    });
    expect(byId.items.map((r) => r.id)).toEqual([id]);
  });

  it("admin.payments.issues surfaces stuck pending orders and reconcile applies provider status with an audit row", async () => {
    const playerId = randomUUID();
    const orderId = randomUUID();
    const eventId = `evt_${randomUUID()}`;
    const providerName = `mock-reconcile-${randomUUID().slice(0, 6)}`;
    cleanup.players.push(playerId);
    cleanup.orders.push(orderId);
    cleanup.webhooks.push(eventId);

    await db
      .insert(players)
      .values({ id: playerId, handle: "Payer One", linkedProvider: "google" });

    // Seed a stuck received webhook older than 1 hour
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    await db.insert(webhookEvents).values({
      provider: providerName,
      eventId,
      type: "checkout.session.completed",
      status: "received",
      createdAt: twoHoursAgo,
      payload: {
        data: {
          object: {
            amount_total: 1500,
            currency: "sgd",
            metadata: {
              orderId,
              playerId,
              tier: "sgd-15",
              productKey: "sponsor_sgd_15",
            },
          },
        },
      },
    });

    registerPaymentProvider({
      name: providerName,
      isConfigured: () => true,
      createCheckout: async () => ({ checkoutUrl: "https://example.test", sessionId: "s1" }),
      createBillingPortal: async () => ({ portalUrl: "https://example.test" }),
      verifyWebhook: () => ({ ok: false, status: 400, reason: "unused" }),
      getOrderStatus: async (id) => (id === orderId ? "paid" : null),
    });

    const issuesBefore = await superCaller().admin.payments.issues();
    const found = issuesBefore.items.find((item) => item.orderId === orderId);
    expect(found).toMatchObject({
      orderId,
      storedStatus: "pending",
      issue: "stuck_pending",
      tier: "sgd-15",
      amountMinor: 1500,
    });

    const reconciled = await superCaller().admin.payments.reconcile({ orderId });
    expect(reconciled).toEqual({ before: "pending", after: "paid" });

    // Entitlement was granted and issue is now cleared
    const inv = await db.select().from(inventory).where(eq(inventory.orderId, orderId));
    expect(inv).toHaveLength(1);

    const issuesAfter = await superCaller().admin.payments.issues();
    expect(issuesAfter.items.find((item) => item.orderId === orderId)).toBeUndefined();

    const audits = await db
      .select()
      .from(adminAudit)
      .where(
        and(
          eq(adminAudit.actorId, SUPER_ADMIN_ID),
          eq(adminAudit.action, "payment.reconcile"),
          eq(adminAudit.targetId, orderId),
        ),
      );
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      result: "ok",
      detail: { before: "pending", after: "paid", providerStatus: "paid" },
    });
  });

  it("admin.flags.list returns every registered flag with its safeDefault and source", async () => {
    const flags = await superCaller().admin.flags.list();
    expect(flags.map((f) => f.name)).toEqual(["cosmetics_shop", "sponsor_page"]);
    for (const flag of flags) {
      expect(flag.safeDefault).toBe(false);
      expect(["global_config", "env_override", "default"]).toContain(flag.source);
    }
  });

  it("ignores unpaid checkout.session.completed and tracks async_payment_succeeded + charge.dispute.closed accurately", async () => {
    const playerId = randomUUID();
    const unpaidOrderId = randomUUID();
    const wonOrderId = randomUUID();
    const lostOrderId = randomUUID();
    const evUnpaid = `evt_${randomUUID()}`;
    const evAsync = `evt_${randomUUID()}`;
    const evWonPaid = `evt_${randomUUID()}`;
    const evWonOpen = `evt_${randomUUID()}`;
    const evWonClose = `evt_${randomUUID()}`;
    const evLostPaid = `evt_${randomUUID()}`;
    const evLostOpen = `evt_${randomUUID()}`;
    const evLostClose = `evt_${randomUUID()}`;

    cleanup.players.push(playerId);
    cleanup.orders.push(unpaidOrderId, wonOrderId, lostOrderId);
    cleanup.webhooks.push(
      evUnpaid,
      evAsync,
      evWonPaid,
      evWonOpen,
      evWonClose,
      evLostPaid,
      evLostOpen,
      evLostClose,
    );

    await db
      .insert(players)
      .values({ id: playerId, handle: "Owner Edge Payer", linkedProvider: "google" });

    const t0 = Date.now() - 10_000;
    await db.insert(webhookEvents).values([
      {
        provider: "stripe",
        eventId: evUnpaid,
        type: "checkout.session.completed",
        status: "processed",
        createdAt: new Date(t0),
        payload: {
          data: {
            object: {
              payment_status: "unpaid",
              amount_total: 1500,
              currency: "sgd",
              metadata: {
                orderId: unpaidOrderId,
                playerId,
                tier: "sgd-15",
                productKey: "sponsor_sgd_15",
              },
            },
          },
        },
      },
      {
        provider: "stripe",
        eventId: evAsync,
        type: "checkout.session.async_payment_succeeded",
        status: "processed",
        createdAt: new Date(t0 + 1000),
        payload: {
          data: {
            object: {
              payment_status: "paid",
              amount_total: 500,
              currency: "sgd",
              metadata: {
                orderId: wonOrderId,
                playerId,
                tier: "sgd-5",
                productKey: "sponsor_sgd_5",
              },
            },
          },
        },
      },
      {
        provider: "stripe",
        eventId: evWonOpen,
        type: "charge.dispute.created",
        status: "processed",
        createdAt: new Date(t0 + 2000),
        payload: {
          _resolvedMetadata: {
            orderId: wonOrderId,
            playerId,
            tier: "sgd-5",
            productKey: "sponsor_sgd_5",
          },
          data: { object: { amount: 500, currency: "sgd", metadata: {} } },
        },
      },
      {
        provider: "stripe",
        eventId: evWonClose,
        type: "charge.dispute.closed",
        status: "processed",
        createdAt: new Date(t0 + 3000),
        payload: {
          _resolvedMetadata: {
            orderId: wonOrderId,
            playerId,
            tier: "sgd-5",
            productKey: "sponsor_sgd_5",
          },
          data: { object: { status: "won", amount: 500, currency: "sgd", metadata: {} } },
        },
      },
      {
        provider: "stripe",
        eventId: evLostPaid,
        type: "checkout.session.completed",
        status: "processed",
        createdAt: new Date(t0 + 4000),
        payload: {
          data: {
            object: {
              payment_status: "paid",
              amount_total: 1500,
              currency: "sgd",
              metadata: {
                orderId: lostOrderId,
                playerId,
                tier: "sgd-15",
                productKey: "sponsor_sgd_15",
              },
            },
          },
        },
      },
      {
        provider: "stripe",
        eventId: evLostOpen,
        type: "charge.dispute.created",
        status: "processed",
        createdAt: new Date(t0 + 5000),
        payload: {
          _resolvedMetadata: {
            orderId: lostOrderId,
            playerId,
            tier: "sgd-15",
            productKey: "sponsor_sgd_15",
          },
          data: { object: { amount: 1500, currency: "sgd", metadata: {} } },
        },
      },
      {
        provider: "stripe",
        eventId: evLostClose,
        type: "charge.dispute.closed",
        status: "processed",
        createdAt: new Date(t0 + 6000),
        payload: {
          _resolvedMetadata: {
            orderId: lostOrderId,
            playerId,
            tier: "sgd-15",
            productKey: "sponsor_sgd_15",
          },
          data: { object: { status: "lost", amount: 1500, currency: "sgd", metadata: {} } },
        },
      },
    ]);

    await db.insert(inventory).values({
      playerId,
      cosmeticId: "gold-sticker-pack",
      source: "sponsor",
      orderId: wonOrderId,
    });
    await db.insert(sponsorRevocations).values({
      orderId: lostOrderId,
      playerId,
    });

    const issues = await superCaller().admin.payments.issues();
    const issueOrderIds = new Set(issues.items.map((item) => item.orderId));
    expect(issueOrderIds.has(unpaidOrderId)).toBe(false);
    expect(issueOrderIds.has(wonOrderId)).toBe(false);
    expect(issueOrderIds.has(lostOrderId)).toBe(false);

    const noopReconcile = await superCaller().admin.payments.reconcile({ orderId: unpaidOrderId });
    expect(noopReconcile).toEqual({ before: "pending", after: "pending" });
    expect(
      await db.select().from(inventory).where(eq(inventory.orderId, unpaidOrderId)),
    ).toHaveLength(0);
  });

  it("does not misclassify or revoke partial refunds and reports truthful post-mutation reconcile state", async () => {
    const playerId = randomUUID();
    const partialOrderId = randomUUID();
    const incompleteOrderId = randomUUID();
    const evPartialPaid = `evt_${randomUUID()}`;
    const evPartialRefund = `evt_${randomUUID()}`;
    const evIncomplete = `evt_${randomUUID()}`;

    cleanup.players.push(playerId);
    cleanup.orders.push(partialOrderId, incompleteOrderId);
    cleanup.webhooks.push(evPartialPaid, evPartialRefund, evIncomplete);

    await db
      .insert(players)
      .values({ id: playerId, handle: "Partial Refund Payer", linkedProvider: "google" });

    const twoHoursAgo = Date.now() - 2 * 60 * 60 * 1000;
    await db.insert(webhookEvents).values([
      {
        provider: "stripe",
        eventId: evPartialPaid,
        type: "checkout.session.completed",
        status: "processed",
        createdAt: new Date(twoHoursAgo),
        payload: {
          data: {
            object: {
              payment_status: "paid",
              amount_total: 1500,
              currency: "sgd",
              metadata: {
                orderId: partialOrderId,
                playerId,
                tier: "sgd-15",
                productKey: "sponsor_sgd_15",
              },
            },
          },
        },
      },
      {
        provider: "stripe",
        eventId: evPartialRefund,
        type: "charge.refunded",
        status: "processed",
        createdAt: new Date(twoHoursAgo + 5000),
        payload: {
          _resolvedMetadata: {
            orderId: partialOrderId,
            playerId,
            tier: "sgd-15",
            productKey: "sponsor_sgd_15",
          },
          data: {
            object: { refunded: false, amount_refunded: 500, currency: "sgd", metadata: {} },
          },
        },
      },
      {
        provider: "stripe",
        eventId: evIncomplete,
        type: "checkout.session.completed",
        status: "received",
        createdAt: new Date(twoHoursAgo),
        payload: {
          data: {
            object: {
              payment_status: "paid",
              amount_total: 1500,
              currency: "sgd",
              metadata: { orderId: incompleteOrderId },
            },
          },
        },
      },
    ]);

    await db.insert(inventory).values({
      playerId,
      cosmeticId: "gold-sticker-pack",
      source: "sponsor",
      orderId: partialOrderId,
    });

    const issues = await superCaller().admin.payments.issues();
    expect(issues.items.find((item) => item.orderId === partialOrderId)).toBeUndefined();
    expect(issues.items.find((item) => item.orderId === incompleteOrderId)).toMatchObject({
      issue: "stuck_pending",
      storedStatus: "pending",
    });

    const partialReconcile = await superCaller().admin.payments.reconcile({
      orderId: partialOrderId,
    });
    expect(partialReconcile).toEqual({ before: "paid", after: "paid" });
    expect(
      await db
        .select()
        .from(sponsorRevocations)
        .where(eq(sponsorRevocations.orderId, partialOrderId)),
    ).toHaveLength(0);

    // Order lacking playerId/tier cannot apply grant, so reconcile reports honest after: "pending"
    // and leaves the stuck webhook queued instead of marking it processed.
    const incompleteReconcile = await superCaller().admin.payments.reconcile({
      orderId: incompleteOrderId,
    });
    expect(incompleteReconcile).toEqual({ before: "pending", after: "pending" });
    const [incompleteWebhook] = await db
      .select({ status: webhookEvents.status })
      .from(webhookEvents)
      .where(eq(webhookEvents.eventId, evIncomplete));
    expect(incompleteWebhook?.status).toBe("received");

    const badCursor = Buffer.from(JSON.stringify({ at: "not-a-timestamp", id: 1 })).toString(
      "base64url",
    );
    await expect(
      superCaller().admin.audit.list({
        from: "2028-01-01",
        to: "2028-01-02",
        cursor: badCursor,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
