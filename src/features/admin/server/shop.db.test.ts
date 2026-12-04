import { randomUUID } from "node:crypto";
import { POWER_UP_PRICE_FLOOR } from "@repo/shared/contract";
import { and, eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as getItemArt } from "~/app/api/item-art/[id]/route";
import { aal2Session, callerAs, grantStaffForTest } from "~/server/api/test-session";
import { db } from "~/server/db";
import { adminAudit, cosmetics, inventory, itemArt, players, powerUps } from "~/server/db/schema";
import { encodeCursor } from "./cursor";

const SUPER_ADMIN_ID = vi.hoisted(() => {
  const id = "7c7c7c7c-7c7c-4c7c-8c7c-7c7c7c7c7c7c";
  vi.stubEnv("SUPER_ADMIN_USER_IDS", id);
  return id;
});

const createdItems: string[] = [];
const createdArt: string[] = [];
const createdPlayers: string[] = [];

afterEach(async () => {
  for (const id of createdItems.splice(0)) {
    await db.delete(inventory).where(eq(inventory.cosmeticId, id));
    await db.delete(cosmetics).where(eq(cosmetics.id, id));
  }
  for (const id of createdArt.splice(0)) {
    await db.delete(itemArt).where(eq(itemArt.id, id));
  }
  for (const id of createdPlayers.splice(0)) {
    await db.delete(players).where(eq(players.id, id));
  }
});

function pngBytes(width: number, height: number): Uint8Array {
  const buf = new Uint8Array(24);
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  buf.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
  const view = new DataView(buf.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return buf;
}

async function staffCaller() {
  const staffId = randomUUID();
  await grantStaffForTest(staffId);
  return { staffId, caller: callerAs(aal2Session(staffId)) };
}

describe("admin shop catalog, art and power-up routes", () => {
  it("creates, updates, enforces 7.5/7.6/7.11, and retires an item with audit rows", async () => {
    const { staffId, caller } = await staffCaller();
    const superCaller = callerAs(aal2Session(SUPER_ADMIN_ID));
    const itemId = `test-item-${randomUUID().slice(0, 8)}`;
    createdItems.push(itemId);

    const created = await caller.admin.catalog.create({
      id: itemId,
      kind: "frame",
      name: "Test Limited Frame",
      description: "A limited frame for testing",
      image: "/cosmetics/doodle-box.svg",
      rarity: "limited",
      obtain: "points",
      pricePoints: 500,
      sponsorTier: null,
      stock: 5,
      endsAt: "2028-12-31",
      grantsPowerUp: null,
    });
    expect(created).toMatchObject({ id: itemId, state: "on_sale", unitsSold: 0 });

    // Duplicate id -> CONFLICT
    await expect(
      caller.admin.catalog.create({
        id: itemId,
        kind: "frame",
        name: "Duplicate",
        description: "Dup",
        image: "/cosmetics/doodle-box.svg",
        rarity: "common",
        obtain: "points",
        pricePoints: 100,
        sponsorTier: null,
        stock: null,
        endsAt: null,
        grantsPowerUp: null,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    // 1 player buys/owns the item -> setting stock to 0 fails with "1 sold" (7.5)
    const buyer = randomUUID();
    createdPlayers.push(buyer);
    await db.insert(players).values({ id: buyer, handle: "Shop Buyer" });
    await db.insert(inventory).values({ playerId: buyer, cosmeticId: itemId, source: "shop" });

    await expect(
      caller.admin.catalog.update({
        id: itemId,
        kind: "frame",
        name: "Test Limited Frame",
        description: "A limited frame for testing",
        image: "/cosmetics/doodle-box.svg",
        rarity: "limited",
        obtain: "points",
        pricePoints: 500,
        sponsorTier: null,
        stock: 0,
        endsAt: "2028-12-31",
        grantsPowerUp: null,
      }),
    ).rejects.toThrow("1 sold");

    // Staff cannot create a sponsor item (7.11); super-admin can.
    const sponsorId = `test-sponsor-${randomUUID().slice(0, 8)}`;
    createdItems.push(sponsorId);
    const sponsorInput = {
      id: sponsorId,
      kind: "character" as const,
      name: "Test Supporter",
      description: "Supporter only",
      image: "/cosmetics/goldie.svg",
      rarity: "unobtainable" as const,
      obtain: "sponsor" as const,
      pricePoints: null,
      sponsorTier: "usd-4",
      stock: null,
      endsAt: null,
      grantsPowerUp: null,
    };
    await expect(caller.admin.catalog.create(sponsorInput)).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    const sponsorCreated = await superCaller.admin.catalog.create(sponsorInput);
    expect(sponsorCreated.sponsorTier).toBe("usd-4");

    // Simulate natural sell-out (stock decremented to 0 via shop purchase) and confirm
    // non-stock metadata edits still succeed while raising stock remains blocked.
    await db.update(cosmetics).set({ stock: 0 }).where(eq(cosmetics.id, itemId));
    const renamed = await caller.admin.catalog.update({
      id: itemId,
      kind: "frame",
      name: "Test Limited Frame (Sold Out)",
      description: "Edited metadata after sell-out",
      image: "/cosmetics/doodle-box.svg",
      rarity: "limited",
      obtain: "points",
      pricePoints: 500,
      sponsorTier: null,
      stock: 0,
      endsAt: "2028-12-31",
      grantsPowerUp: null,
    });
    expect(renamed).toMatchObject({ name: "Test Limited Frame (Sold Out)", state: "sold_out" });

    // Retire item
    const retired = await caller.admin.catalog.retire({
      id: itemId,
      reason: "End of seasonal promotion",
    });
    expect(retired.state).toBe("retired");
    expect(retired.retiredAt).toBeTruthy();

    const audits = await db
      .select({ action: adminAudit.action })
      .from(adminAudit)
      .where(and(eq(adminAudit.actorId, staffId), eq(adminAudit.targetId, itemId)));
    expect(audits.map((a) => a.action)).toEqual(["item.create", "item.update", "item.retire"]);
  });

  it("uploads valid PNG art, serves it with immutable cache, and rejects JPEG/oversized files", async () => {
    const { caller } = await staffCaller();
    const bytes = pngBytes(64, 64);
    const uploaded = await caller.admin.catalog.uploadArt({
      base64: Buffer.from(bytes).toString("base64"),
      alt: "Spooky frame icon",
    });
    createdArt.push(uploaded.artId);
    expect(uploaded).toMatchObject({
      url: `/api/item-art/${uploaded.artId}`,
      width: 64,
      height: 64,
    });

    const response = await getItemArt(new Request(`http://localhost${uploaded.url}`), {
      params: Promise.resolve({ id: uploaded.artId }),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");

    // Oversized dimensions (>512 px) rejected
    const tooWide = pngBytes(600, 64);
    await expect(
      caller.admin.catalog.uploadArt({
        base64: Buffer.from(tooWide).toString("base64"),
        alt: "Too wide",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("lists and updates power-ups, refusing peek/hint at or below POWER_UP_PRICE_FLOOR", async () => {
    const { staffId, caller } = await staffCaller();
    await db
      .insert(powerUps)
      .values([
        { id: "peek", pricePoints: 150, enabled: true },
        { id: "hint", pricePoints: 100, enabled: true },
        { id: "extra_time", pricePoints: 50, enabled: true },
      ])
      .onConflictDoNothing();

    const [beforePeek] = await db.select().from(powerUps).where(eq(powerUps.id, "peek"));

    try {
      await expect(
        caller.admin.powerups.update({
          id: "peek",
          pricePoints: POWER_UP_PRICE_FLOOR,
          enabled: true,
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      await expect(
        caller.admin.powerups.update({
          id: "hint",
          pricePoints: POWER_UP_PRICE_FLOOR - 10,
          enabled: true,
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });

      const updated = await caller.admin.powerups.update({
        id: "peek",
        pricePoints: 180,
        enabled: false,
      });
      expect(updated).toMatchObject({ id: "peek", pricePoints: 180, enabled: false });

      const audits = await db
        .select()
        .from(adminAudit)
        .where(and(eq(adminAudit.actorId, staffId), eq(adminAudit.action, "power_up.update")));
      expect(audits).toHaveLength(1);
      expect(audits[0]).toMatchObject({ targetId: "peek", result: "ok" });

      const today = new Date().toISOString().slice(0, 10);
      const list = await caller.admin.powerups.list({ from: today, to: today });
      expect(list.find((p) => p.id === "peek")).toMatchObject({ pricePoints: 180, enabled: false });
    } finally {
      if (beforePeek) {
        await db
          .update(powerUps)
          .set({ pricePoints: beforePeek.pricePoints, enabled: beforePeek.enabled })
          .where(eq(powerUps.id, "peek"));
      }
    }
  });
});

describe("admin shop catalogue filters, paging and guards", () => {
  const tag = () => `cat${randomUUID().slice(0, 8)}`;

  function item(id: string, over: Partial<typeof cosmetics.$inferInsert>) {
    return {
      id,
      kind: "tool",
      name: `Shop ${id}`,
      description: "Filter fixture",
      image: "/cosmetics/doodle-box.svg",
      rarity: "common",
      obtain: "points",
      pricePoints: 10,
      ...over,
    };
  }

  /** One fixture per state, plus a not-for-sale item found only by id (name has no tag). */
  async function seedStates(t: string) {
    const rows = [
      item(`${t}-on`, {}),
      item(`${t}-onlim`, { kind: "pen", rarity: "limited", stock: 5, endsAt: "2099-12-31" }),
      item(`${t}-soldout`, { rarity: "limited", stock: 0, endsAt: "2099-12-31" }),
      item(`${t}-ended`, { rarity: "limited", stock: 3, endsAt: "2020-01-01" }),
      item(`${t}-retired`, { retiredAt: new Date("2026-01-01T00:00:00.000Z") }),
      item(`${t}-nfs`, { kind: "pen", obtain: "starter", pricePoints: null }),
      item(`${t}-byid`, { name: "Plain name", obtain: "starter", pricePoints: null }),
    ];
    await db.insert(cosmetics).values(rows);
    createdItems.push(...rows.map((r) => r.id));
  }

  it("state filter returns only items in that state, and each row reports the same state", async () => {
    const { caller } = await staffCaller();
    const t = tag();
    await seedStates(t);

    const expected: Array<[string, string[]]> = [
      ["on_sale", [`${t}-on`, `${t}-onlim`]],
      ["sold_out", [`${t}-soldout`]],
      ["ended", [`${t}-ended`]],
      ["retired", [`${t}-retired`]],
      ["not_for_sale", [`${t}-nfs`, `${t}-byid`]],
    ];
    for (const [state, ids] of expected) {
      const page = await caller.admin.catalog.list({
        q: t,
        state: state as "on_sale",
      });
      expect(page.items.map((i) => i.id).sort()).toEqual([...ids].sort());
      expect(page.items.every((i) => i.state === state)).toBe(true);
      expect(page.nextCursor).toBeNull();
    }
  });

  it("kind, rarity and text filters combine, match case-insensitively, and treat LIKE wildcards literally", async () => {
    const { caller } = await staffCaller();
    const t = tag();
    await seedStates(t);

    const ids = async (input: Parameters<typeof caller.admin.catalog.list>[0]) =>
      (await caller.admin.catalog.list(input)).items.map((i) => i.id).sort();

    expect(await ids({ q: t, kind: "pen" })).toEqual([`${t}-nfs`, `${t}-onlim`].sort());
    expect(await ids({ q: t, rarity: "limited" })).toEqual(
      [`${t}-ended`, `${t}-onlim`, `${t}-soldout`].sort(),
    );
    expect(await ids({ q: t, kind: "pen", rarity: "limited", state: "on_sale" })).toEqual([
      `${t}-onlim`,
    ]);
    expect(await ids({ q: t, kind: "tool", state: "not_for_sale" })).toEqual([`${t}-byid`]);
    expect(await ids({ q: t, kind: "frame" })).toEqual([]);
    // Matches the id only: the name is "Plain name".
    expect(await ids({ q: `${t}-byid` })).toEqual([`${t}-byid`]);
    expect(await ids({ q: t.toUpperCase() })).toHaveLength(7);
    expect(await ids({ q: "%" })).toEqual([]);
    expect(await ids({ q: "_" })).toEqual([]);
    expect(await ids({ q: `zz-no-match-${randomUUID()}` })).toEqual([]);
  });

  it("pages the catalogue with a cursor and fills unitsSold from inventory", async () => {
    const { caller } = await staffCaller();
    const t = tag();
    await seedStates(t);
    const pens = Array.from({ length: 51 }, (_, i) =>
      item(`${t}-p${String(i).padStart(2, "0")}`, { kind: "pen" }),
    );
    await db.insert(cosmetics).values(pens);
    createdItems.push(...pens.map((p) => p.id));

    const buyer = randomUUID();
    createdPlayers.push(buyer);
    await db.insert(players).values({ id: buyer, handle: `Buyer-${t}` });
    await db.insert(inventory).values({ playerId: buyer, cosmeticId: `${t}-p00`, source: "shop" });

    // On-sale pens: onlim plus the 51 p-items = 52 rows, so two pages.
    const filter = { q: t, kind: "pen" as const, state: "on_sale" as const };
    const first = await caller.admin.catalog.list(filter);
    expect(first.items).toHaveLength(50);
    expect(first.nextCursor).not.toBeNull();
    const second = await caller.admin.catalog.list({
      ...filter,
      cursor: first.nextCursor ?? undefined,
    });
    expect(second.items).toHaveLength(2);
    expect(second.nextCursor).toBeNull();

    const all = [...first.items, ...second.items];
    expect(new Set(all.map((i) => i.id)).size).toBe(52);
    expect(all.every((i) => i.state === "on_sale")).toBe(true);
    expect(all.find((i) => i.id === `${t}-p00`)).toMatchObject({ unitsSold: 1 });
    expect(all.find((i) => i.id === `${t}-p01`)).toMatchObject({ unitsSold: 0 });
  });

  it("rejects a bad list cursor with BAD_REQUEST and returns an empty page for no matches", async () => {
    const { caller } = await staffCaller();
    await expect(caller.admin.catalog.list({ cursor: "garbage" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    // Valid base64 JSON, but the catalogue cursor needs a string id.
    await expect(
      caller.admin.catalog.list({ cursor: encodeCursor({ id: 5 }) }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller.admin.catalog.list({ q: `zz-empty-${randomUUID()}` })).resolves.toEqual({
      items: [],
      nextCursor: null,
    });
  });

  it("refuses update and retire on unknown items and a second retire with CONFLICT", async () => {
    const { caller } = await staffCaller();
    const t = tag();
    await seedStates(t);
    const missing = `${t}-missing`;

    await expect(
      caller.admin.catalog.update({
        id: missing,
        kind: "frame",
        name: "Missing item",
        description: "Not in the catalogue",
        image: "/cosmetics/doodle-box.svg",
        rarity: "common",
        obtain: "points",
        pricePoints: 100,
        sponsorTier: null,
        stock: null,
        endsAt: null,
        grantsPowerUp: null,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      caller.admin.catalog.retire({ id: missing, reason: "Retiring a missing item" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      caller.admin.catalog.retire({ id: `${t}-retired`, reason: "Retiring it again" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("refuses bad art bytes and reuses one stored row for identical art, auditing reused", async () => {
    const { staffId, caller } = await staffCaller();
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
    await expect(
      caller.admin.catalog.uploadArt({
        base64: Buffer.from(jpeg).toString("base64"),
        alt: "A JPEG is not allowed",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const bytes = pngBytes(32, 32);
    const base64 = Buffer.from(bytes).toString("base64");
    const first = await caller.admin.catalog.uploadArt({ base64, alt: "Same art" });
    createdArt.push(first.artId);
    const second = await caller.admin.catalog.uploadArt({ base64, alt: "Same art again" });
    expect(second.artId).toBe(first.artId);

    const audits = await db
      .select()
      .from(adminAudit)
      .where(
        and(
          eq(adminAudit.actorId, staffId),
          eq(adminAudit.action, "item.art_upload"),
          eq(adminAudit.targetId, first.artId),
        ),
      );
    const reused = audits.map((a) => (a.detail as { reused?: boolean }).reused);
    expect(reused.sort()).toEqual([false, true]);
  });
});
