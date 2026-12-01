import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { earnPoints } from "~/features/points";
import { callerAs } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { cosmetics, inventory } from "~/server/db/schema";
import { seedCatalogue } from "./catalogue-seed";
import { buyCosmetic } from "./service";

const linked = (id = randomUUID()): SessionUser => ({
  id,
  linked: true,
  provider: "google",
  aal: "aal1",
  totpAt: null,
});
const guest = (id = randomUUID()): SessionUser => ({
  ...linked(id),
  linked: false,
  provider: null,
});

const fund = (playerId: string, amount: number) =>
  db.transaction((tx) =>
    earnPoints(tx, { playerId, amount, reason: "daily", refKey: randomUUID() }),
  );

/** A linked player with a players row, the starter set and `points` points. */
async function player(points = 0) {
  const session = linked();
  const caller = callerAs(session);
  await caller.points.balance();
  if (points > 0) await fund(session.id, points);
  return { id: session.id, caller };
}

/** A fresh limited item, so stock tests never share a row. */
async function limitedItem(stock: number, endsAt = "2099-01-31", pricePoints = 100) {
  const id = `test-limited-${randomUUID().slice(0, 8)}`;
  await db.insert(cosmetics).values({
    id,
    kind: "pen",
    name: "Test Limited",
    description: "A limited pen for tests",
    image: "/cosmetics/test.svg",
    rarity: "limited",
    obtain: "points",
    pricePoints,
    stock,
    endsAt,
  });
  return id;
}

type Caller = Awaited<ReturnType<typeof player>>["caller"];

const buy = (caller: Caller, cosmeticId: string, key = randomUUID()) =>
  caller.cosmetics.buy({ cosmeticId, idempotencyKey: key });

const appCodeOf = (error: unknown) => (error as { cause?: { appCode?: string } }).cause?.appCode;

beforeAll(async () => {
  await seedCatalogue(db);
});

describe("cosmetics.list", () => {
  it("shows the catalogue, the starter set equipped and the balance", async () => {
    const { caller } = await player(120);
    const list = await caller.cosmetics.list();
    expect(list.balance).toBe(120);
    expect(list.catalogue.some((item) => item.id === "big-spoon")).toBe(true);
    const equipped = list.inventory.filter((item) => item.equipped).map((item) => item.cosmeticId);
    expect(equipped.sort()).toEqual(["blobby", "doodle-box", "plain-crayon", "wobble-spade"]);
  });

  it("hides a retired item from players who do not own it, and keeps it for its owner", async () => {
    const id = await limitedItem(5);
    const owner = await player(500);
    await buy(owner.caller, id);
    await db.update(cosmetics).set({ retiredAt: new Date() }).where(eq(cosmetics.id, id));
    const other = await player();
    expect((await other.caller.cosmetics.list()).catalogue.some((c) => c.id === id)).toBe(false);
    expect((await owner.caller.cosmetics.list()).catalogue.some((c) => c.id === id)).toBe(true);
  });

  it("a guest can list", async () => {
    await expect(callerAs(guest()).cosmetics.list()).resolves.toMatchObject({ balance: 0 });
  });
});

describe("cosmetics.buy", () => {
  it("debits the price, adds the item and takes one from the stock", async () => {
    const id = await limitedItem(3);
    const { caller, id: playerId } = await player(250);
    const result = await buy(caller, id);
    expect(result).toMatchObject({ balance: 150, item: { cosmeticId: id, source: "shop" } });
    const [row] = await db.select().from(cosmetics).where(eq(cosmetics.id, id));
    expect(row?.stock).toBe(2);
    const owned = await db
      .select()
      .from(inventory)
      .where(and(eq(inventory.playerId, playerId), eq(inventory.cosmeticId, id)));
    expect(owned).toHaveLength(1);
  });

  it("a key reused for an item the player already owns is already_owned, not a free success", async () => {
    const first = await limitedItem(3);
    const second = await limitedItem(3);
    const { caller } = await player(250);
    const key = randomUUID();
    await buy(caller, first, key);
    await buy(caller, second);
    const error = await buy(caller, second, key).catch((caught: unknown) => caught);
    expect(appCodeOf(error)).toBe("already_owned");
  });

  it("a key reused for another item buys that item and charges for it", async () => {
    const first = await limitedItem(3);
    const second = await limitedItem(3);
    const { caller } = await player(250);
    const key = randomUUID();
    await buy(caller, first, key);
    await expect(buy(caller, second, key)).resolves.toMatchObject({
      balance: 50,
      item: { cosmeticId: second },
    });
    await expect(buy(caller, second, key)).resolves.toMatchObject({ balance: 50 });
  });

  it("refuses insufficient_points and changes nothing", async () => {
    const id = await limitedItem(3);
    const { caller } = await player(50);
    const error = await buy(caller, id).catch((e: unknown) => e);
    expect(error).toMatchObject({ code: "BAD_REQUEST" });
    expect(appCodeOf(error)).toBe("insufficient_points");
    const [row] = await db.select().from(cosmetics).where(eq(cosmetics.id, id));
    expect(row?.stock).toBe(3);
    expect((await caller.cosmetics.list()).balance).toBe(50);
  });

  it("refuses sold_out at stock 0", async () => {
    const id = await limitedItem(0);
    const { caller } = await player(500);
    expect(appCodeOf(await buy(caller, id).catch((e: unknown) => e))).toBe("sold_out");
  });

  it("refuses not_for_sale for an ended, retired or sponsor item", async () => {
    const ended = await limitedItem(3, "2020-01-01");
    const { caller } = await player(5000);
    expect(appCodeOf(await buy(caller, ended).catch((e: unknown) => e))).toBe("not_for_sale");
    expect(appCodeOf(await buy(caller, "goldie").catch((e: unknown) => e))).toBe("not_for_sale");
    const retired = await limitedItem(3);
    await db.update(cosmetics).set({ retiredAt: new Date() }).where(eq(cosmetics.id, retired));
    expect(appCodeOf(await buy(caller, retired).catch((e: unknown) => e))).toBe("not_for_sale");
  });

  it("refuses already_owned", async () => {
    const { caller } = await player(5000);
    expect(appCodeOf(await buy(caller, "wobble-spade").catch((e: unknown) => e))).toBe(
      "not_for_sale",
    );
    await buy(caller, "big-spoon");
    const error = await buy(caller, "big-spoon").catch((e: unknown) => e);
    expect(error).toMatchObject({ code: "CONFLICT" });
    expect(appCodeOf(error)).toBe("already_owned");
  });

  it("refuses a guest with link_required", async () => {
    const error = await buy(callerAs(guest()), "big-spoon").catch((e: unknown) => e);
    expect(error).toMatchObject({ code: "FORBIDDEN" });
    expect(appCodeOf(error)).toBe("link_required");
  });

  it("a repeated idempotency key returns the first result and charges once", async () => {
    const { caller } = await player(1000);
    const key = randomUUID();
    const first = await buy(caller, "big-spoon", key);
    const second = await buy(caller, "big-spoon", key);
    expect(second).toEqual(first);
    expect((await caller.cosmetics.list()).balance).toBe(700);
  });

  it("concurrent buys never oversell a limited item or overdraw a balance", async () => {
    const id = await limitedItem(3, "2099-01-31", 100);
    const buyers = await Promise.all(Array.from({ length: 6 }, () => player(150)));
    const results = await Promise.allSettled(
      buyers.map((buyer) =>
        buyCosmetic(db, {
          playerId: buyer.id,
          cosmeticId: id,
          idempotencyKey: randomUUID(),
          today: "2026-12-01",
        }),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    const [row] = await db.select().from(cosmetics).where(eq(cosmetics.id, id));
    expect(row?.stock).toBe(0);

    const rich = await player(150);
    const spree = await Promise.allSettled(
      ["big-spoon", "lil-cloud", "washi-tape"].map((cosmeticId) =>
        buyCosmetic(db, {
          playerId: rich.id,
          cosmeticId,
          idempotencyKey: randomUUID(),
          today: "2026-12-01",
        }),
      ),
    );
    expect(spree.filter((r) => r.status === "fulfilled").length).toBeLessThanOrEqual(1);
    expect((await rich.caller.cosmetics.list()).balance).toBeGreaterThanOrEqual(0);
  });
});

describe("cosmetics.equip", () => {
  it("equips an owned item in its kind's slot", async () => {
    const { caller } = await player(500);
    await buy(caller, "big-spoon");
    await expect(caller.cosmetics.equip({ cosmeticId: "big-spoon" })).resolves.toEqual({
      equipped: {
        tool: "big-spoon",
        character: "blobby",
        pen: "plain-crayon",
        frame: "doodle-box",
      },
    });
  });

  it("refuses an item the player does not own, or owns only revoked", async () => {
    const { caller, id } = await player(500);
    await expect(caller.cosmetics.equip({ cosmeticId: "big-spoon" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await buy(caller, "big-spoon");
    await db
      .update(inventory)
      .set({ revokedAt: new Date() })
      .where(and(eq(inventory.playerId, id), eq(inventory.cosmeticId, "big-spoon")));
    await expect(caller.cosmetics.equip({ cosmeticId: "big-spoon" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("one player cannot equip another player's item", async () => {
    const owner = await player(500);
    await buy(owner.caller, "big-spoon");
    const other = await player();
    await expect(other.caller.cosmetics.equip({ cosmeticId: "big-spoon" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    const list = await other.caller.cosmetics.list();
    expect(list.inventory.some((item) => item.cosmeticId === "big-spoon")).toBe(false);
  });
});
