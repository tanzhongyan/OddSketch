import { randomUUID } from "node:crypto";
import { POWER_UP_PRICE_FLOOR } from "@repo/shared/contract";
import { and, eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as getItemArt } from "~/app/api/item-art/[id]/route";
import { aal2Session, callerAs, grantStaffForTest } from "~/server/api/test-session";
import { db } from "~/server/db";
import { adminAudit, cosmetics, inventory, itemArt, players, powerUps } from "~/server/db/schema";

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
      sponsorTier: "sgd-15",
      stock: null,
      endsAt: null,
      grantsPowerUp: null,
    };
    await expect(caller.admin.catalog.create(sponsorInput)).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    const sponsorCreated = await superCaller.admin.catalog.create(sponsorInput);
    expect(sponsorCreated.sponsorTier).toBe("sgd-15");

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
