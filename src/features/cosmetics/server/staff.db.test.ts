import { randomUUID } from "node:crypto";
import type { Cosmetic } from "@repo/shared/contract";
import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { db } from "~/server/db";
import { adminAudit, cosmetics, inventory, players } from "~/server/db/schema";
import { seedCatalogue } from "./catalogue-seed";
import { grantEventItem, retireCosmetic, type StaffActor, upsertCosmetic } from "./service";

const actor = (): StaffActor => ({ id: randomUUID(), role: "staff", requestId: randomUUID() });

const draft = (): Cosmetic => ({
  id: `staff-pen-${randomUUID().slice(0, 8)}`,
  kind: "pen",
  name: "Staff Pen",
  description: "A pen made in the console",
  image: "/cosmetics/staff-pen.svg",
  rarity: "rare",
  obtain: "points",
  pricePoints: 800,
  sponsorTier: null,
  stock: null,
  endsAt: null,
  grantsPowerUp: null,
});

const auditOf = (requestId: string) =>
  db.select().from(adminAudit).where(eq(adminAudit.requestId, requestId));

const newPlayer = async () => {
  const id = randomUUID();
  await db.insert(players).values({ id, handle: "Owner" });
  return id;
};

beforeAll(async () => {
  await seedCatalogue(db);
});

describe("staff catalogue writes", () => {
  it("creates an item with an item.create audit row", async () => {
    const who = actor();
    const item = draft();
    await expect(upsertCosmetic(db, who, item)).resolves.toEqual(item);
    const audit = await auditOf(who.requestId);
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      action: "item.create",
      targetId: item.id,
      actorRole: "staff",
    });
  });

  it("refuses a write that breaks a catalogue rule and leaves no row and no audit row", async () => {
    const who = actor();
    const item = { ...draft(), pricePoints: null };
    await expect(upsertCosmetic(db, who, item)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(await db.select().from(cosmetics).where(eq(cosmetics.id, item.id))).toHaveLength(0);
    expect(await auditOf(who.requestId)).toHaveLength(0);
  });

  it("refuses a bad id slug", async () => {
    const who = actor();
    await expect(upsertCosmetic(db, who, { ...draft(), id: "Bad Id" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(await auditOf(who.requestId)).toHaveLength(0);
  });

  it("a price change applies and stores before and after in the audit row", async () => {
    const item = draft();
    await upsertCosmetic(db, actor(), item);
    const who = actor();
    await upsertCosmetic(db, who, { ...item, pricePoints: 900 });
    const [audit] = await auditOf(who.requestId);
    expect(audit).toMatchObject({
      action: "item.update",
      detail: { before: { pricePoints: 800 }, after: { pricePoints: 900 } },
    });
  });

  it("refuses a kind or obtain change once a player owns the item", async () => {
    const item = draft();
    await upsertCosmetic(db, actor(), item);
    await db
      .insert(inventory)
      .values({ playerId: await newPlayer(), cosmeticId: item.id, source: "shop" });
    const who = actor();
    await expect(upsertCosmetic(db, who, { ...item, kind: "tool" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(
      upsertCosmetic(db, who, {
        ...item,
        obtain: "event",
        rarity: "unobtainable",
        pricePoints: null,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(await auditOf(who.requestId)).toHaveLength(0);
  });

  it("retires an item with an item.retire audit row", async () => {
    const item = draft();
    await upsertCosmetic(db, actor(), item);
    const who = actor();
    await retireCosmetic(db, who, { cosmeticId: item.id, reason: "Out of season" });
    const [row] = await db.select().from(cosmetics).where(eq(cosmetics.id, item.id));
    expect(row?.retiredAt).not.toBeNull();
    expect((await auditOf(who.requestId))[0]).toMatchObject({
      action: "item.retire",
      detail: { reason: "Out of season" },
    });
  });

  it("grants an event item with source event and an audit row, once", async () => {
    const playerId = await newPlayer();
    const who = actor();
    await grantEventItem(db, who, {
      playerId,
      cosmeticId: "playtester-ribbon",
      reason: "Playtest",
    });
    await grantEventItem(db, who, {
      playerId,
      cosmeticId: "playtester-ribbon",
      reason: "Playtest",
    });
    const rows = await db
      .select()
      .from(inventory)
      .where(and(eq(inventory.playerId, playerId), eq(inventory.cosmeticId, "playtester-ribbon")));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.source).toBe("event");
    expect(await auditOf(who.requestId)).toHaveLength(1);
  });

  it("refuses to grant an item that is not an event item", async () => {
    const who = actor();
    await expect(
      grantEventItem(db, who, {
        playerId: await newPlayer(),
        cosmeticId: "big-spoon",
        reason: "x",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(await auditOf(who.requestId)).toHaveLength(0);
  });
});
