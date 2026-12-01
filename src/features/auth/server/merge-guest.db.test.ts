import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import fc from "fast-check";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Claims } from "~/server/auth";

const verify = vi.hoisted(() => vi.fn());
vi.mock("~/server/auth/verify", () => ({ verifyAccessToken: verify }));

import { seedCatalogue } from "~/features/cosmetics/server";
import { balanceOf, earnPoints } from "~/features/points";
import { db } from "~/server/db";
import { adEntries, campaigns, inventory, players, pointsLedger } from "~/server/db/schema";
import { mergeGuest } from "./merge-guest";

const noDelete = vi.fn(async () => {});

const guestClaims = (sub: string): Claims => ({ sub, is_anonymous: true });

async function newPlayer(points = 0): Promise<string> {
  const id = randomUUID();
  await db.insert(players).values({ id, handle: "Merger" });
  if (points > 0) {
    await db.transaction((tx) =>
      earnPoints(tx, { playerId: id, amount: points, reason: "daily", refKey: randomUUID() }),
    );
  }
  return id;
}

/** A guest whose token verify maps to anonymous claims. Returns the id and the token. */
async function newGuest(points = 0): Promise<{ id: string; token: string }> {
  const id = await newPlayer(points);
  const token = `guest-${id}`;
  return { id, token };
}

const merge = (playerId: string, token: string) =>
  mergeGuest(db, { playerId, guestToken: token }, noDelete);

beforeAll(async () => {
  await seedCatalogue(db);
  verify.mockImplementation(async (token: string) =>
    token.startsWith("guest-") ? guestClaims(token.slice("guest-".length)) : null,
  );
});

describe("mergeGuest token check", () => {
  it("refuses a token that fails to verify, is linked, or is the caller's own", async () => {
    const player = await newPlayer();
    await expect(merge(player, "bad")).rejects.toMatchObject({ code: "BAD_REQUEST" });
    verify.mockResolvedValueOnce({ sub: randomUUID(), is_anonymous: false });
    await expect(merge(player, "linked")).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(merge(player, `guest-${player}`)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("mergeGuest", () => {
  it("moves the whole balance with one guest_merge pair and deletes the guest user", async () => {
    const player = await newPlayer(50);
    const guest = await newGuest(120);
    const result = await merge(player, guest.token);
    expect(result).toEqual({ merged: true, points: 120, items: 0 });
    expect(await balanceOf(db, guest.id)).toBe(0);
    expect(await balanceOf(db, player)).toBe(170);
    expect(noDelete).toHaveBeenCalledWith(guest.id);
    const [row] = await db.select().from(players).where(eq(players.id, guest.id));
    expect(row?.mergedInto).toBe(player);
  });

  it("moves event items the player lacks, skipping starters and duplicates", async () => {
    const player = await newPlayer();
    const guest = await newGuest();
    await db.insert(inventory).values([
      { playerId: guest.id, cosmeticId: "big-spoon", source: "starter" },
      { playerId: guest.id, cosmeticId: "playtester-ribbon", source: "event" },
      { playerId: guest.id, cosmeticId: "lil-cloud", source: "event" },
    ]);
    await db
      .insert(inventory)
      .values({ playerId: player, cosmeticId: "lil-cloud", source: "shop" });
    const result = await merge(player, guest.token);
    expect(result.items).toBe(1);
    const owned = await db.select().from(inventory).where(eq(inventory.playerId, player));
    expect(owned.map((r) => r.cosmeticId).sort()).toEqual(["lil-cloud", "playtester-ribbon"]);
    const left = await db.select().from(inventory).where(eq(inventory.playerId, guest.id));
    expect(left.map((r) => r.cosmeticId).sort()).toEqual(["big-spoon", "lil-cloud"]);
  });

  it("two racing calls move the points once", async () => {
    const player = await newPlayer();
    const guest = await newGuest(90);
    const [a, b] = await Promise.all([merge(player, guest.token), merge(player, guest.token)]);
    const merged = [a, b].filter((r) => r.merged);
    expect(merged).toHaveLength(1);
    expect(await balanceOf(db, player)).toBe(90);
    const pairs = await db
      .select()
      .from(pointsLedger)
      .where(and(eq(pointsLedger.playerId, player), eq(pointsLedger.reason, "guest_merge")));
    expect(pairs).toHaveLength(1);
  });

  it("a repeat after a finished merge moves nothing and retries the guest user delete", async () => {
    const player = await newPlayer();
    const guest = await newGuest(40);
    await merge(player, guest.token);
    noDelete.mockClear();
    await expect(merge(player, guest.token)).resolves.toEqual({
      merged: false,
      points: 0,
      items: 0,
    });
    expect(await balanceOf(db, player)).toBe(40);
    expect(noDelete).toHaveBeenCalledWith(guest.id);
  });

  it("returns merged false when the guest has no players row", async () => {
    const player = await newPlayer();
    const orphan = randomUUID();
    await expect(merge(player, `guest-${orphan}`)).resolves.toEqual({
      merged: false,
      points: 0,
      items: 0,
    });
    expect(noDelete).not.toHaveBeenCalledWith(orphan);
  });

  it("transfers guest ad_entries to the player and skips campaigns the player already entered", async () => {
    const player = await newPlayer();
    const guest = await newGuest();
    const now = Date.now();
    const [campaignOnlyGuest] = await db
      .insert(campaigns)
      .values({
        description: "Draw a haunted mug",
        startsAt: new Date(now - 60_000),
        endsAt: new Date(now + 60_000),
        votingEndsAt: new Date(now + 120_000),
        status: "live",
        slots: 3,
      })
      .returning({ id: campaigns.id });
    const [campaignBoth] = await db
      .insert(campaigns)
      .values({
        description: "Draw a sleepy bat",
        startsAt: new Date(now - 60_000),
        endsAt: new Date(now + 60_000),
        votingEndsAt: new Date(now + 120_000),
        status: "live",
        slots: 3,
      })
      .returning({ id: campaigns.id });
    if (!campaignOnlyGuest || !campaignBoth) throw new Error("campaign insert failed");

    try {
      const [guestTransferEntry] = await db
        .insert(adEntries)
        .values({
          campaignId: campaignOnlyGuest.id,
          playerId: guest.id,
          strokes: [{ points: [[1, 2]] }],
          moderationState: "approved",
        })
        .returning({ id: adEntries.id });
      const [guestConflictEntry] = await db
        .insert(adEntries)
        .values({
          campaignId: campaignBoth.id,
          playerId: guest.id,
          strokes: [{ points: [[3, 4]] }],
          moderationState: "approved",
        })
        .returning({ id: adEntries.id });
      const [playerExistingEntry] = await db
        .insert(adEntries)
        .values({
          campaignId: campaignBoth.id,
          playerId: player,
          strokes: [{ points: [[5, 6]] }],
          moderationState: "approved",
        })
        .returning({ id: adEntries.id });

      const result = await merge(player, guest.token);
      expect(result.merged).toBe(true);

      const playerEntries = await db
        .select({ id: adEntries.id, campaignId: adEntries.campaignId })
        .from(adEntries)
        .where(eq(adEntries.playerId, player));
      expect(playerEntries.map((r) => r.id).sort()).toEqual(
        [guestTransferEntry?.id, playerExistingEntry?.id].sort(),
      );

      const guestEntries = await db
        .select({ id: adEntries.id })
        .from(adEntries)
        .where(eq(adEntries.playerId, guest.id));
      expect(guestEntries.map((r) => r.id)).toEqual([guestConflictEntry?.id]);
    } finally {
      await db.delete(adEntries).where(eq(adEntries.campaignId, campaignOnlyGuest.id));
      await db.delete(adEntries).where(eq(adEntries.campaignId, campaignBoth.id));
      await db.delete(campaigns).where(eq(campaigns.id, campaignOnlyGuest.id));
      await db.delete(campaigns).where(eq(campaigns.id, campaignBoth.id));
    }
  });

  it("leaves the guest's daily rounds and ledger history with the guest", async () => {
    const player = await newPlayer();
    const guest = await newGuest(30);
    await merge(player, guest.token);
    const rows = await db.select().from(pointsLedger).where(eq(pointsLedger.playerId, guest.id));
    expect(rows.some((r) => r.reason === "daily")).toBe(true);
  });

  it("P9: a merge conserves the total balance and a second merge changes nothing", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 0, max: 5000 }),
        fc.integer({ min: 0, max: 5000 }),
        async (g, p) => {
          const player = await newPlayer(p);
          const guest = await newGuest(g);
          const total = g + p;
          const first = await merge(player, guest.token);
          expect(first).toEqual({ merged: true, points: g, items: 0 });
          expect(await balanceOf(db, guest.id)).toBe(0);
          expect(await balanceOf(db, player)).toBe(total);
          const second = await merge(player, guest.token);
          expect(second.merged).toBe(false);
          expect(await balanceOf(db, player)).toBe(total);
        },
      ),
      { numRuns: 12 },
    );
  });
});
