import { randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { callerAs } from "~/server/api/test-session";
import { db } from "~/server/db";
import { inventory, orderStatusAudit, orders } from "~/server/db/schema";
import { applyPortEvent } from "~/server/payments/port/apply";
import { createDbOrderStore } from "~/server/payments/port/db-store";
import { entitlementHook } from "~/server/payments/port/registry";
import { seedCatalogue } from "./catalogue-seed";
// Importing the server barrel registers the sponsor hook with the payment port.
import "./index";

beforeAll(async () => {
  await seedCatalogue(db);
});

async function pendingSponsorOrder(productKey = "sponsor_usd_4") {
  const playerId = randomUUID();
  await callerAs({
    id: playerId,
    linked: true,
    provider: "google",
    aal: "aal1",
    totpAt: null,
  }).points.balance();
  const id = randomUUID();
  await db.insert(orders).values({
    id,
    provider: "fake",
    providerRef: `ref-${id}`,
    playerId,
    productKey,
    amountMinor: 1500,
    currency: "SGD",
  });
  return { id, playerId };
}

const deps = { store: createDbOrderStore(db), hooks: entitlementHook, now: () => new Date() };
const held = (playerId: string) =>
  db
    .select()
    .from(inventory)
    .where(
      and(
        eq(inventory.playerId, playerId),
        eq(inventory.cosmeticId, "goldie"),
        isNull(inventory.revokedAt),
      ),
    );

describe("sponsor entitlement hook registered with the payment port", () => {
  it("grants the tier item when the port moves an order to paid, and audits it", async () => {
    const order = await pendingSponsorOrder();
    const result = await applyPortEvent(deps, {
      eventId: "evt-grant",
      provider: "fake",
      type: "checkout.completed",
      providerRef: `ref-${order.id}`,
      rawType: "test.event",
      payload: {},
    });
    expect(result).toBe("applied");
    expect(await held(order.playerId)).toHaveLength(1);
    const audit = await db
      .select()
      .from(orderStatusAudit)
      .where(eq(orderStatusAudit.orderId, order.id));
    expect(audit).toHaveLength(1);
  });

  it("revokes the item when the order is refunded in full", async () => {
    const order = await pendingSponsorOrder();
    const base = {
      provider: "fake",
      providerRef: `ref-${order.id}`,
      rawType: "test.event",
      payload: {},
    };
    await applyPortEvent(deps, { ...base, eventId: "e1", type: "checkout.completed" });
    await applyPortEvent(deps, {
      ...base,
      eventId: "e2",
      type: "payment.refunded",
      refundedMinor: 1500,
    });
    expect(await held(order.playerId)).toHaveLength(0);
  });

  it("grants nothing for a product that is not a sponsor tier, and does not throw", async () => {
    await expect(
      db.transaction((tx) =>
        entitlementHook.grant(
          {
            id: randomUUID(),
            provider: "fake",
            providerRef: null,
            playerId: randomUUID(),
            productKey: "other",
            cosmeticId: null,
            amountMinor: 1,
            currency: "SGD",
            status: "pending",
            refundedMinor: 0,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          tx,
        ),
      ),
    ).resolves.toBeUndefined();
  });

  it("leaves no grant when the transaction fails after the hook ran", async () => {
    const order = await pendingSponsorOrder();
    const record = await deps.store.findById(order.id);
    if (!record) throw new Error("order missing");
    await expect(
      deps.store.transition(
        { orderId: order.id, from: "pending", to: "paid", eventId: "evt-x", at: new Date() },
        async (tx) => {
          await entitlementHook.grant(record, tx);
          throw new Error("commit failed");
        },
      ),
    ).rejects.toThrow("commit failed");
    expect(await held(order.playerId)).toHaveLength(0);
    const [row] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(row?.status).toBe("pending");
  });
});
