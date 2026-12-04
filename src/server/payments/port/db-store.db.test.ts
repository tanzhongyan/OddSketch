import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "~/server/db";
import { orderStatusAudit, orders, players } from "~/server/db/schema";
import { createDbOrderStore } from "./db-store";

const playerIds: string[] = [];

async function pendingOrder() {
  const playerId = randomUUID();
  playerIds.push(playerId);
  await db
    .insert(players)
    .values({ id: playerId, handle: `ord-${playerId.slice(0, 8)}`, linkedProvider: "google" });
  const id = randomUUID();
  await db.insert(orders).values({
    id,
    provider: "adyen",
    providerRef: `ref-${id}`,
    playerId,
    productKey: "sponsor_usd_4",
    amountMinor: 1500,
    currency: "SGD",
  });
  return id;
}

afterEach(async () => {
  for (const playerId of playerIds.splice(0)) {
    const mine = await db
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.playerId, playerId));
    for (const { id } of mine) {
      await db.delete(orderStatusAudit).where(eq(orderStatusAudit.orderId, id));
      await db.delete(orders).where(eq(orders.id, id));
    }
    await db.delete(players).where(eq(players.id, playerId));
  }
});

const audit = (orderId: string) =>
  db.select().from(orderStatusAudit).where(eq(orderStatusAudit.orderId, orderId));

describe("createDbOrderStore.transition", () => {
  const store = createDbOrderStore(db);

  it("writes one audit row with event id, old status and new status", async () => {
    const orderId = await pendingOrder();
    const moved = await store.transition({
      orderId,
      from: "pending",
      to: "paid",
      eventId: "evt-1",
      at: new Date(),
    });
    expect(moved).toBe(true);
    const rows = await audit(orderId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ eventId: "evt-1", fromStatus: "pending", toStatus: "paid" });
  });

  it("writes no audit row when the order is no longer in `from`", async () => {
    const orderId = await pendingOrder();
    const moved = await store.transition({
      orderId,
      from: "paid",
      to: "refunded",
      eventId: "evt-2",
      at: new Date(),
    });
    expect(moved).toBe(false);
    expect(await audit(orderId)).toHaveLength(0);
  });

  it("rolls the status change and the audit row back when afterChange throws", async () => {
    const orderId = await pendingOrder();
    await expect(
      store.transition(
        { orderId, from: "pending", to: "paid", eventId: "evt-3", at: new Date() },
        async () => {
          throw new Error("hook failed");
        },
      ),
    ).rejects.toThrow("hook failed");
    expect(await audit(orderId)).toHaveLength(0);
    const [row] = await db.select().from(orders).where(eq(orders.id, orderId));
    expect(row?.status).toBe("pending");
  });

  it("refuses a second audit row for the same order, event and target status", async () => {
    const orderId = await pendingOrder();
    await db
      .insert(orderStatusAudit)
      .values({ orderId, eventId: "evt-4", fromStatus: "pending", toStatus: "paid" });
    await expect(
      db
        .insert(orderStatusAudit)
        .values({ orderId, eventId: "evt-4", fromStatus: "pending", toStatus: "paid" }),
    ).rejects.toThrow();
  });

  it("adds a refund to refunded_minor on a same-status move and refuses the same event twice", async () => {
    const orderId = await pendingOrder();
    const at = new Date();
    await store.transition({ orderId, from: "pending", to: "paid", eventId: "p", at });
    const first = {
      orderId,
      from: "paid" as const,
      to: "partially_refunded" as const,
      eventId: "r1",
      at,
      refund: { expected: 0, add: 500 },
    };
    expect(await store.transition(first)).toBe(true);
    expect(await store.transition(first)).toBe(false);
    expect(
      await store.transition({
        ...first,
        from: "partially_refunded",
        eventId: "r2",
        refund: { expected: 500, add: 400 },
      }),
    ).toBe(true);
    // A move that read an older total loses the compare-and-set.
    expect(
      await store.transition({
        ...first,
        from: "partially_refunded",
        eventId: "r3",
        refund: { expected: 500, add: 100 },
      }),
    ).toBe(false);
    const [row] = await db.select().from(orders).where(eq(orders.id, orderId));
    expect(row).toMatchObject({ status: "partially_refunded", refundedMinor: 900 });
    expect(await audit(orderId)).toHaveLength(3);
  });

  it("lists pending orders oldest first, at most `limit`", async () => {
    const a = await pendingOrder();
    const b = await pendingOrder();
    await db
      .update(orders)
      .set({ createdAt: new Date("2020-01-01") })
      .where(eq(orders.id, b));
    const rows = await store.listPendingBefore("adyen", new Date(), 1);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe(b);
    expect(a).not.toBe(b);
  });
});

describe("createDbOrderStore lookups", () => {
  const store = createDbOrderStore(db);

  it("finds an order by id and returns null for an id that does not exist", async () => {
    const orderId = await pendingOrder();
    const found = await store.findById(orderId);
    expect(found).toMatchObject({
      id: orderId,
      status: "pending",
      amountMinor: 1500,
      currency: "SGD",
    });
    await expect(store.findById(randomUUID())).resolves.toBeNull();
  });

  it("finds an order by provider and reference, and not under a different provider", async () => {
    const orderId = await pendingOrder();
    const [row] = await db.select().from(orders).where(eq(orders.id, orderId));
    expect(await store.findByRef("adyen", row?.providerRef ?? "")).toMatchObject({ id: orderId });
    expect(await store.findByRef("stripe", row?.providerRef ?? "")).toBeNull();
    await expect(store.findByRef("adyen", `missing-${randomUUID()}`)).resolves.toBeNull();
  });
});
