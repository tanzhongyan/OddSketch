import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { afterEach, describe, expect, it, vi } from "vitest";

const SUPER_ADMIN_ID = vi.hoisted(() => {
  const id = "9e9e9e9e-9e9e-4e9e-8e9e-9e9e9e9e9e9e";
  vi.stubEnv("SUPER_ADMIN_USER_IDS", id);
  return id;
});

// The provider's answer per reference, set by each test.
const provider = vi.hoisted(() => ({ statuses: new Map<string, string | null>() }));
vi.mock("~/server/payments/port/registry", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/server/payments/port/registry")>()),
  getOrderProvider: () => ({
    name: "stripe",
    isConfigured: () => true,
    webhookAck: "",
    createCheckout: async () => ({ checkoutUrl: "https://example.test", providerRef: "unused" }),
    verifyWebhook: () => ({ ok: false, status: 400, reason: "unused" }),
    getOrderStatus: async (providerRef: string) => {
      const status = provider.statuses.get(providerRef) ?? null;
      if (status === "__throw__") throw new Error("provider down");
      return status;
    },
  }),
}));

import { seedCatalogue } from "~/features/cosmetics/server";
import "~/features/cosmetics/server"; // registers the sponsor entitlement hook with the port
import { aal2Session, callerAs, grantStaffForTest } from "~/server/api/test-session";
import { recordAudit } from "~/server/auth/audit";
import { db } from "~/server/db";
import {
  adminAudit,
  flagSettings,
  inventory,
  orderStatusAudit,
  orders,
  players,
  webhookEvents,
} from "~/server/db/schema";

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
    await db.delete(orderStatusAudit).where(eq(orderStatusAudit.orderId, orderId));
    await db.delete(inventory).where(eq(inventory.orderId, orderId));
    await db.delete(orders).where(eq(orders.id, orderId));
  }
  for (const id of cleanup.players.splice(0)) {
    await db.delete(players).where(eq(players.id, id));
  }
});

const superCaller = () => callerAs(aal2Session(SUPER_ADMIN_ID));

/** A pending sponsor order for a new player, optionally with a stuck webhook an hour old. */
async function seedOrder(opts: {
  stuck?: boolean;
  providerStatus: string | null;
  status?: "pending" | "paid" | "disputed";
}) {
  await seedCatalogue(db);
  const playerId = randomUUID();
  const orderId = randomUUID();
  const providerRef = `cs_${orderId}`;
  cleanup.players.push(playerId);
  cleanup.orders.push(orderId);
  provider.statuses.set(providerRef, opts.providerStatus);
  await db.insert(players).values({ id: playerId, handle: "Payer", linkedProvider: "google" });
  await db.insert(orders).values({
    id: orderId,
    provider: "stripe",
    providerRef,
    playerId,
    status: opts.status ?? "pending",
    productKey: "sponsor_usd_4",
    amountMinor: 1500,
    currency: "SGD",
  });
  if (opts.stuck) {
    const eventId = `evt_${randomUUID()}`;
    cleanup.webhooks.push(eventId);
    await db.insert(webhookEvents).values({
      provider: "stripe",
      eventId,
      type: "checkout.session.completed",
      status: "received",
      orderId,
      createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
      payload: {},
    });
  }
  return orderId;
}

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

  it("admin.payments.issues surfaces a stuck pending order, and reconcile applies the provider status with one audit row", async () => {
    const orderId = await seedOrder({ stuck: true, providerStatus: "paid" });

    const issuesBefore = await superCaller().admin.payments.issues();
    expect(issuesBefore.items.find((item) => item.orderId === orderId)).toMatchObject({
      orderId,
      storedStatus: "pending",
      issue: "stuck_pending",
      tier: "usd-4",
      amountMinor: 1500,
    });

    await expect(superCaller().admin.payments.reconcile({ orderId })).resolves.toEqual({
      before: "pending",
      after: "paid",
    });

    const inv = await db.select().from(inventory).where(eq(inventory.orderId, orderId));
    expect(inv).toHaveLength(1);

    const issuesAfter = await superCaller().admin.payments.issues();
    expect(issuesAfter.items.find((item) => item.orderId === orderId)).toBeUndefined();

    const audits = await db
      .select()
      .from(orderStatusAudit)
      .where(and(eq(orderStatusAudit.orderId, orderId), eq(orderStatusAudit.toStatus, "paid")));
    expect(audits).toHaveLength(1);
  });

  it("reconcile leaves an order alone when the provider still reports it pending", async () => {
    const orderId = await seedOrder({ providerStatus: "pending" });
    await expect(superCaller().admin.payments.reconcile({ orderId })).resolves.toEqual({
      before: "pending",
      after: "pending",
    });
  });

  it("reconcile never moves a disputed order, even when the provider reports paid", async () => {
    const orderId = await seedOrder({ status: "disputed", providerStatus: "paid" });
    await expect(superCaller().admin.payments.reconcile({ orderId })).resolves.toEqual({
      before: "disputed",
      after: "disputed",
    });
    const audits = await db
      .select()
      .from(orderStatusAudit)
      .where(and(eq(orderStatusAudit.orderId, orderId), eq(orderStatusAudit.toStatus, "paid")));
    expect(audits).toHaveLength(0);
  });

  it("reconcile on a paid order leaves a stuck webhook event received, so it stays visible", async () => {
    const orderId = await seedOrder({ status: "paid", stuck: true, providerStatus: "paid" });
    await expect(superCaller().admin.payments.reconcile({ orderId })).resolves.toEqual({
      before: "paid",
      after: "paid",
    });
    const [row] = await db
      .select({ status: webhookEvents.status })
      .from(webhookEvents)
      .where(eq(webhookEvents.orderId, orderId));
    expect(row?.status).toBe("received");
  });

  it("admin.flags.list returns every registered flag with its safeDefault and source", async () => {
    const flags = await superCaller().admin.flags.list();
    expect(flags.map((f) => f.name)).toEqual([
      "cosmetics_shop",
      "sponsor_page",
      "password_login",
      "partner_form",
    ]);
    for (const flag of flags) {
      expect(flag.safeDefault).toBe(flag.name === "partner_form");
      expect(["global_config", "env_override", "console", "default"]).toContain(flag.source);
    }
  });

  it("admin.flags.set stores a console value, audits it and hides it from Staff", async () => {
    const staffId = randomUUID();
    await grantStaffForTest(staffId);
    await expect(
      callerAs(aal2Session(staffId)).admin.flags.set({ name: "partner_form", value: false }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    const caller = superCaller();
    await expect(caller.admin.flags.set({ name: "partner_form", value: false })).resolves.toEqual({
      name: "partner_form",
      value: false,
      safeDefault: true,
      source: "console",
    });
    const listed = await caller.admin.flags.list();
    expect(listed.find((f) => f.name === "partner_form")).toMatchObject({
      value: false,
      source: "console",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/board");
    await caller.admin.flags.set({ name: "partner_form", value: true });

    const audits = await db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.action, "flag.set"), eq(adminAudit.targetId, "partner_form")));
    expect(audits.map((a) => a.detail)).toEqual(
      expect.arrayContaining([
        { before: true, after: false },
        { before: false, after: true },
      ]),
    );
    await db.delete(flagSettings).where(eq(flagSettings.name, "partner_form"));
  });
});

describe("owner routes refusals and failure paths", () => {
  it("refuses an owner action without a session before any write", async () => {
    const orderId = await seedOrder({ providerStatus: "paid" });
    await expect(callerAs(null).admin.payments.reconcile({ orderId })).rejects.toThrow();
    await expect(
      callerAs(null).admin.flags.set({ name: "partner_form", value: false }),
    ).rejects.toThrow();
    const audits = await db
      .select()
      .from(orderStatusAudit)
      .where(and(eq(orderStatusAudit.orderId, orderId), eq(orderStatusAudit.toStatus, "paid")));
    expect(audits).toHaveLength(0);
    const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
    expect(order?.status).toBe("pending");
  });

  it("reconcile of an unknown order returns NOT_FOUND and writes no audit row", async () => {
    const missing = randomUUID();
    await expect(
      superCaller().admin.payments.reconcile({ orderId: missing }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    const audits = await db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.action, "payment.reconcile"), eq(adminAudit.targetId, missing)));
    expect(audits).toHaveLength(0);
  });

  it("a provider failure during reconcile is audited as error, logged, and leaves the order pending", async () => {
    const orderId = await seedOrder({ providerStatus: "__throw__" });
    await expect(superCaller().admin.payments.reconcile({ orderId })).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
      message: "Payment provider reconcile check failed",
    });
    const audits = await db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.action, "payment.reconcile"), eq(adminAudit.targetId, orderId)));
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      result: "error",
      detail: { before: "pending", error: "provider down" },
    });
    const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
    expect(order?.status).toBe("pending");
  });

  it("pages the payment issues list with a cursor, with no overlap between pages", async () => {
    const orderIds: string[] = [];
    for (let i = 0; i < 51; i += 1) {
      orderIds.push(await seedOrder({ stuck: true, providerStatus: "paid" }));
    }
    const first = await superCaller().admin.payments.issues();
    expect(first.items).toHaveLength(50);
    expect(first.nextCursor).not.toBeNull();

    const second = await superCaller().admin.payments.issues({
      cursor: first.nextCursor ?? undefined,
    });
    const firstIds = new Set(first.items.map((i) => i.orderId));
    expect(second.items.some((i) => firstIds.has(i.orderId))).toBe(false);
    const seen = new Set([...first.items, ...second.items].map((i) => i.orderId));
    for (const id of orderIds) expect(seen.has(id)).toBe(true);
  });
});

describe("owner audit paging and status mismatch", () => {
  it("flags an order whose latest audited status differs from the stored status", async () => {
    const orderId = await seedOrder({ providerStatus: null });
    await db.insert(orderStatusAudit).values({
      orderId,
      eventId: `evt_${randomUUID()}`,
      fromStatus: "pending",
      toStatus: "paid",
    });
    const issues = await superCaller().admin.payments.issues();
    expect(issues.items.find((i) => i.orderId === orderId)).toMatchObject({
      issue: "status_mismatch",
      storedStatus: "pending",
      providerStatus: "paid",
    });
  });

  it("pages the audit log with a cursor and returns every row once", async () => {
    const targetId = `cursor-${randomUUID()}`;
    for (let i = 0; i < 51; i += 1) {
      await recordAudit(db, {
        actorId: SUPER_ADMIN_ID,
        actorRole: "super_admin",
        action: "item.retire",
        targetType: "cosmetic",
        targetId,
        detail: { n: i },
        result: "ok",
        requestId: "req-audit-cursor",
      });
    }
    const today = new Date().toISOString().slice(0, 10);
    const first = await superCaller().admin.audit.list({ from: today, to: today, targetId });
    expect(first.items).toHaveLength(50);
    expect(first.nextCursor).not.toBeNull();

    const second = await superCaller().admin.audit.list({
      from: today,
      to: today,
      targetId,
      cursor: first.nextCursor ?? undefined,
    });
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    const firstIds = new Set(first.items.map((i) => i.id));
    expect(firstIds.has(second.items[0]?.id ?? -1)).toBe(false);
  });
});
