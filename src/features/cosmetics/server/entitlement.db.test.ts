import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const payments = vi.hoisted(() => ({
  configured: true,
  createCheckout: vi.fn(async (_params: unknown) => ({
    checkoutUrl: "https://checkout.example.com/session/cs_test_1",
    providerRef: `cs_test_${crypto.randomUUID()}`,
  })),
}));
vi.mock("~/server/payments/port/registry", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/server/payments/port/registry")>()),
  getOrderProvider: () => ({
    name: "fake",
    isConfigured: () => payments.configured,
    createCheckout: payments.createCheckout,
  }),
}));

import { earnPoints, spendPoints } from "~/features/points";
import { callerAs } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { inventory, playerEquipped, pointsLedger } from "~/server/db/schema";
import { seedCatalogue } from "./catalogue-seed";
import { applySponsorEvent, type SponsorEvent } from "./entitlement";
import { checkoutOrderId } from "./sponsor";

const linked = (): SessionUser => ({
  id: randomUUID(),
  linked: true,
  provider: "google",
  aal: "aal1",
  totpAt: null,
});

async function player() {
  const session = linked();
  const caller = callerAs(session);
  await caller.points.balance();
  return { id: session.id, caller };
}

const apply = (event: SponsorEvent, order: { orderId: string; playerId: string }) =>
  db.transaction((tx) =>
    applySponsorEvent(tx, event, { ...order, tier: "usd-4", cosmeticId: null }),
  );

const goldieRow = async (playerId: string) => {
  const [row] = await db
    .select()
    .from(inventory)
    .where(and(eq(inventory.playerId, playerId), eq(inventory.cosmeticId, "goldie")));
  return row;
};

const equippedCharacter = async (playerId: string) => {
  const [row] = await db
    .select()
    .from(playerEquipped)
    .where(and(eq(playerEquipped.playerId, playerId), eq(playerEquipped.kind, "character")));
  return row?.cosmeticId;
};

const ledgerRows = (playerId: string, reason: string) =>
  db
    .select()
    .from(pointsLedger)
    .where(and(eq(pointsLedger.playerId, playerId), eq(pointsLedger.reason, reason)));

beforeAll(async () => {
  await seedCatalogue(db);
});

beforeEach(() => {
  payments.configured = true;
  payments.createCheckout.mockClear();
});

describe("sponsor entitlement hook", () => {
  it("paid grants the item and the bonus once per order", async () => {
    const { id, caller } = await player();
    const order = { orderId: randomUUID(), playerId: id };
    await apply("paid", order);
    await apply("paid", order);
    expect(await goldieRow(id)).toMatchObject({ source: "sponsor", orderId: order.orderId });
    expect((await caller.points.balance()).balance).toBe(1500);
    expect(await ledgerRows(id, "sponsor_bonus")).toHaveLength(1);
  });

  it("a full refund revokes the item, re-equips the starter and takes back at most the balance, once", async () => {
    const { id, caller } = await player();
    const order = { orderId: randomUUID(), playerId: id };
    await apply("paid", order);
    await caller.cosmetics.equip({ cosmeticId: "goldie" });
    await db.transaction((tx) =>
      spendPoints(tx, { playerId: id, cost: 1000, reason: "shop_purchase" }),
    );
    await apply("refunded", order);
    await apply("refunded", order);
    expect((await goldieRow(id))?.revokedAt).not.toBeNull();
    expect(await equippedCharacter(id)).toBe("blobby");
    expect((await caller.points.balance()).balance).toBe(0);
    const taken = await ledgerRows(id, "sponsor_bonus_revoke");
    expect(taken.map((row) => row.delta)).toEqual([-500]);
  });

  it("a refund with a full balance takes back exactly the bonus", async () => {
    const { id, caller } = await player();
    await db.transaction((tx) =>
      earnPoints(tx, { playerId: id, amount: 300, reason: "daily", refKey: randomUUID() }),
    );
    const order = { orderId: randomUUID(), playerId: id };
    await apply("paid", order);
    await apply("refunded", order);
    expect((await caller.points.balance()).balance).toBe(300);
  });

  it("a dispute suspends the item and keeps the points; won restores, lost revokes", async () => {
    const { id, caller } = await player();
    const order = { orderId: randomUUID(), playerId: id };
    await apply("paid", order);
    await caller.cosmetics.equip({ cosmeticId: "goldie" });
    await apply("dispute_opened", order);
    expect((await goldieRow(id))?.suspendedAt).not.toBeNull();
    expect(await equippedCharacter(id)).toBe("blobby");
    expect((await caller.points.balance()).balance).toBe(1500);
    await expect(caller.cosmetics.equip({ cosmeticId: "goldie" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });

    await apply("dispute_won", order);
    expect((await goldieRow(id))?.suspendedAt).toBeNull();

    await apply("dispute_opened", order);
    await apply("dispute_lost", order);
    expect((await goldieRow(id))?.revokedAt).not.toBeNull();
    expect((await caller.points.balance()).balance).toBe(0);
  });

  it("a refund that arrives before paid makes the later paid grant nothing", async () => {
    const { id, caller } = await player();
    const order = { orderId: randomUUID(), playerId: id };
    await apply("refunded", order);
    await apply("paid", order);
    expect(await goldieRow(id)).toBeUndefined();
    expect((await caller.points.balance()).balance).toBe(0);
  });

  it("a paid that arrives again after a refund of a spent bonus grants nothing back", async () => {
    const { id, caller } = await player();
    const order = { orderId: randomUUID(), playerId: id };
    await apply("paid", order);
    await db.transaction((tx) =>
      spendPoints(tx, { playerId: id, cost: 1500, reason: "shop_purchase" }),
    );
    await apply("refunded", order);
    await apply("paid", order);
    expect((await goldieRow(id))?.revokedAt).not.toBeNull();
    expect((await caller.points.balance()).balance).toBe(0);
  });

  it("a new order after a refund grants the item again", async () => {
    const { id } = await player();
    const first = { orderId: randomUUID(), playerId: id };
    await apply("paid", first);
    await apply("refunded", first);
    const second = { orderId: randomUUID(), playerId: id };
    await apply("paid", second);
    expect(await goldieRow(id)).toMatchObject({ orderId: second.orderId, revokedAt: null });
  });

  it("a partial refund keeps the item and the points", async () => {
    const { id, caller } = await player();
    const order = { orderId: randomUUID(), playerId: id };
    await apply("paid", order);
    await apply("partially_refunded", order);
    expect((await goldieRow(id))?.revokedAt).toBeNull();
    expect((await caller.points.balance()).balance).toBe(1500);
  });
});

describe("sponsor routes", () => {
  it("sponsor.tiers lists the three tiers with prices, items and bonus points", async () => {
    const view = await callerAs(null).sponsor.tiers();
    expect(view.open).toBe(true);
    expect(
      view.tiers.map((t) => [
        t.tier,
        t.priceMinor,
        t.items.map((i) => i.cosmetic.id),
        t.bonusPoints,
      ]),
    ).toEqual([
      ["usd-2", 200, ["gold-sticker-pack", "gold-leaf-crayon", "cobweb-corner", "bat-trail"], 200],
      ["usd-4", 400, ["goldie", "sir-coinsworth", "chesty", "count-boo"], 500],
      ["usd-10", 1000, ["golden-spoon", "reaper-scoop"], 1500],
    ]);
  });

  it("sponsor.tiers shows Owned for a tier the player holds", async () => {
    const { id, caller } = await player();
    await apply("paid", { orderId: randomUUID(), playerId: id });
    const view = await caller.sponsor.tiers();
    expect(
      view.tiers.find((t) => t.tier === "usd-4")?.items.find((i) => i.cosmetic.id === "goldie")
        ?.owned,
    ).toBe(true);
  });

  it("checkout refuses a call without the age tick and starts no checkout", async () => {
    const { caller } = await player();
    await expect(
      caller.sponsor.checkout({
        tier: "usd-2",
        cosmeticId: "gold-sticker-pack",
        ageConfirmed: false,
      } as never),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller.sponsor.checkout({ tier: "usd-2", cosmeticId: "gold-sticker-pack" } as never),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(payments.createCheckout).not.toHaveBeenCalled();
  });

  it("checkout refuses a guest with link_required", async () => {
    const guest = { ...linked(), linked: false, provider: null };
    await expect(
      callerAs(guest).sponsor.checkout({
        tier: "usd-2",
        cosmeticId: "gold-sticker-pack",
        ageConfirmed: true,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(payments.createCheckout).not.toHaveBeenCalled();
  });

  it("checkout starts the hosted page with the server price and a stable order id", async () => {
    const { id, caller } = await player();
    await expect(
      caller.sponsor.checkout({ tier: "usd-10", cosmeticId: "golden-spoon", ageConfirmed: true }),
    ).resolves.toEqual({
      url: "https://checkout.example.com/session/cs_test_1",
    });
    const params = payments.createCheckout.mock.calls[0]?.[0] as {
      amountMinor: number;
      currency: string;
      metadata: Record<string, string>;
      idempotencyKey: string;
    };
    expect(params).toMatchObject({ amountMinor: 1000, currency: "USD" });
    expect(params.metadata).toMatchObject({
      playerId: id,
      tier: "usd-10",
      productKey: "sponsor_usd_10",
    });
    expect(params.idempotencyKey).toBe(params.metadata.orderId);
  });

  it("checkout refuses already_owned for a tier the player holds", async () => {
    const { id, caller } = await player();
    await apply("paid", { orderId: randomUUID(), playerId: id });
    await expect(
      caller.sponsor.checkout({ tier: "usd-4", cosmeticId: "goldie", ageConfirmed: true }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("the order id is a uuid, the same inside a 10-minute bucket and new after it", () => {
    const at = Date.parse("2026-12-01T10:00:00.000Z");
    const first = checkoutOrderId("p", "sponsor_usd_2", "gold-sticker-pack", at);
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(checkoutOrderId("p", "sponsor_usd_2", "gold-sticker-pack", at + 60_000)).toBe(first);
    expect(checkoutOrderId("p", "sponsor_usd_2", "gold-sticker-pack", at + 10 * 60_000)).not.toBe(
      first,
    );
  });
});
