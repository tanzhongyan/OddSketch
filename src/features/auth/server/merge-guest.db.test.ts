import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import fc from "fast-check";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Claims } from "~/server/auth";

const verify = vi.hoisted(() => vi.fn());
vi.mock("~/server/auth/verify", () => ({ verifyAccessToken: verify }));

import { seedCatalogue } from "~/features/cosmetics/server";
import { currentStreak } from "~/features/daily-dig";
import { balanceOf, earnPoints } from "~/features/points";
import { db } from "~/server/db";
import {
  adEntries,
  campaigns,
  dailySubmissions,
  inventory,
  players,
  pointsLedger,
} from "~/server/db/schema";
import { mergeGuest } from "./merge-guest";

const noDelete = vi.fn(async () => {});

const guestClaims = (sub: string): Claims => ({ sub, is_anonymous: true });

/** A calendar date, `n` days after a fixed base day. */
const dayAt = (n: number): string => new Date(Date.UTC(2031, 2, 1 + n)).toISOString().slice(0, 10);

/** Inserts round 1 daily rows for a player on the given dates. */
async function playDaily(playerId: string, dates: string[], round = 1): Promise<void> {
  if (dates.length === 0) return;
  await db.insert(dailySubmissions).values(
    dates.map((date) => ({
      playerId,
      date,
      round,
      confidence: 0.5,
      valid: true,
      depth: 3,
    })),
  );
}

/** A player's daily rows as sorted "date/round" strings. */
async function roundsOf(playerId: string): Promise<string[]> {
  const rows = await db
    .select({ date: dailySubmissions.date, round: dailySubmissions.round })
    .from(dailySubmissions)
    .where(eq(dailySubmissions.playerId, playerId));
  return rows.map((r) => `${r.date}/${r.round}`).sort();
}

/** The player's distinct played dates, the input the daily-dig streak is computed from. */
async function playedDatesOf(playerId: string): Promise<string[]> {
  const rows = await db
    .selectDistinct({ date: dailySubmissions.date })
    .from(dailySubmissions)
    .where(eq(dailySubmissions.playerId, playerId));
  return rows.map((r) => r.date);
}

/** Every points_ledger row of a player, as sorted JSON strings, to compare before and after. */
async function ledgerOf(playerId: string): Promise<string[]> {
  const rows = await db.select().from(pointsLedger).where(eq(pointsLedger.playerId, playerId));
  return rows.map((r) => JSON.stringify(r)).sort();
}

/** Removes the daily_submissions rows the tests inserted for these players. */
async function clearDaily(...playerIds: string[]): Promise<void> {
  await db.delete(dailySubmissions).where(inArray(dailySubmissions.playerId, playerIds));
}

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

  it("moves the guest's daily rounds on dates the player did not play", async () => {
    const player = await newPlayer();
    const guest = await newGuest(30);
    try {
      await playDaily(guest.id, [dayAt(0), dayAt(1)]);
      await playDaily(player, [dayAt(2)]);
      await merge(player, guest.token);
      expect(await roundsOf(player)).toEqual([`${dayAt(0)}/1`, `${dayAt(1)}/1`, `${dayAt(2)}/1`]);
      expect(await roundsOf(guest.id)).toEqual([]);
      const rows = await db.select().from(pointsLedger).where(eq(pointsLedger.playerId, guest.id));
      expect(rows.some((r) => r.reason === "daily")).toBe(true);
    } finally {
      await clearDaily(player, guest.id);
    }
  });

  it("keeps the player's rounds on a date both played, and the guest's rounds stay with the guest", async () => {
    const player = await newPlayer();
    const guest = await newGuest();
    try {
      await playDaily(guest.id, [dayAt(0)], 1);
      await playDaily(guest.id, [dayAt(0)], 2);
      await playDaily(player, [dayAt(0)], 1);
      await merge(player, guest.token);
      expect(await roundsOf(player)).toEqual([`${dayAt(0)}/1`]);
      expect(await roundsOf(guest.id)).toEqual([`${dayAt(0)}/1`, `${dayAt(0)}/2`]);
    } finally {
      await clearDaily(player, guest.id);
    }
  });

  it("writes no daily_streak row when the moved rounds complete a streak", async () => {
    const player = await newPlayer();
    const guest = await newGuest();
    try {
      await playDaily(
        guest.id,
        [4, 5, 6, 7, 8, 9].map((n) => dayAt(n)),
      );
      await playDaily(player, [dayAt(10)]);
      const ledgerBefore = await ledgerOf(player);
      await merge(player, guest.token);
      expect(await ledgerOf(player)).toEqual(ledgerBefore);
      const streaks = await db
        .select()
        .from(pointsLedger)
        .where(and(eq(pointsLedger.playerId, player), eq(pointsLedger.reason, "daily_streak")));
      expect(streaks).toHaveLength(0);
      expect(await roundsOf(player)).toHaveLength(7);
    } finally {
      await clearDaily(player, guest.id);
    }
  });

  it("the player's streak after a merge counts the moved days as one run", async () => {
    const player = await newPlayer();
    const guest = await newGuest();
    try {
      await playDaily(guest.id, [dayAt(0), dayAt(1), dayAt(2)]);
      await playDaily(player, [dayAt(3), dayAt(4), dayAt(5)]);
      for (let round = 1; round <= 7; round++) await playDaily(player, [dayAt(6)], round);
      expect(currentStreak(await playedDatesOf(player), dayAt(6))).toBe(4);
      await merge(player, guest.token);
      expect(currentStreak(await playedDatesOf(player), dayAt(6))).toBe(7);
    } finally {
      await clearDaily(player, guest.id);
    }
  });

  it("P10: after a merge the player holds the union of both dates and the guest keeps the shared dates", async () => {
    const dates = Array.from({ length: 10 }, (_, i) => dayAt(i));
    await fc.assert(
      fc.asyncProperty(fc.subarray(dates), fc.subarray(dates), async (guestDates, playerDates) => {
        const player = await newPlayer();
        const guest = await newGuest();
        try {
          await playDaily(guest.id, guestDates);
          await playDaily(player, playerDates);
          await merge(player, guest.token);
          const union = [...new Set([...guestDates, ...playerDates])].sort();
          const shared = guestDates.filter((d) => playerDates.includes(d)).sort();
          expect((await roundsOf(player)).map((r) => r.split("/")[0])).toEqual(union);
          expect((await roundsOf(guest.id)).map((r) => r.split("/")[0])).toEqual(shared);
        } finally {
          await clearDaily(player, guest.id);
        }
      }),
      { numRuns: 12 },
    );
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

describe("mergeGuest display name", () => {
  const handleOf = async (id: string) =>
    (await db.select({ handle: players.handle }).from(players).where(eq(players.id, id)))[0]
      ?.handle;
  const withHandle = async (id: string, handle: string) => {
    await db.update(players).set({ handle }).where(eq(players.id, id));
  };

  it("carries a guest's chosen name to a player who still has a generated one", async () => {
    const player = await newPlayer();
    await withHandle(player, "Moody Teapot 4821");
    const guest = await newGuest();
    await withHandle(guest.id, "Pixel Pal");
    await merge(player, guest.token);
    expect(await handleOf(player)).toBe("Pixel Pal");
  });

  it("keeps the player's own chosen name", async () => {
    const player = await newPlayer();
    await withHandle(player, "Captain Crayon");
    const guest = await newGuest();
    await withHandle(guest.id, "Pixel Pal");
    await merge(player, guest.token);
    expect(await handleOf(player)).toBe("Captain Crayon");
  });

  it("keeps the player's name when the guest never chose one", async () => {
    const player = await newPlayer();
    await withHandle(player, "Sleepy Otter 0042");
    const guest = await newGuest();
    await withHandle(guest.id, "Jolly Waffle 1234");
    await merge(player, guest.token);
    expect(await handleOf(player)).toBe("Sleepy Otter 0042");
  });
});
