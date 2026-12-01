import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { eq, inArray, sql } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "~/server/db";
import {
  adEntries,
  adReports,
  campaigns,
  cosmetics,
  dailySubmissions,
  inventory,
  players,
  pointsLedger,
  votes,
} from "~/server/db/schema";
import { unseed } from "./unseed";

const testCosmetic = {
  id: "test-crayon",
  kind: "pen",
  name: "Test Crayon",
  description: "A crayon for tests",
  image: "/cosmetics/test-crayon.svg",
  rarity: "common",
  obtain: "points",
  pricePoints: 300,
};

const trackedPlayers: string[] = [];
const trackedCampaigns: string[] = [];

afterEach(async () => {
  if (trackedCampaigns.length > 0) {
    await db.delete(votes).where(inArray(votes.campaignId, trackedCampaigns));
    await db
      .delete(adReports)
      .where(
        inArray(
          adReports.adId,
          db
            .select({ id: adEntries.id })
            .from(adEntries)
            .where(inArray(adEntries.campaignId, trackedCampaigns)),
        ),
      );
    await db.delete(adEntries).where(inArray(adEntries.campaignId, trackedCampaigns));
    await db.delete(campaigns).where(inArray(campaigns.id, trackedCampaigns));
    trackedCampaigns.length = 0;
  }
  if (trackedPlayers.length > 0) {
    await db.delete(votes).where(inArray(votes.voterId, trackedPlayers));
    await db.delete(adReports).where(inArray(adReports.reporterId, trackedPlayers));
    await db.delete(dailySubmissions).where(inArray(dailySubmissions.playerId, trackedPlayers));
    await db.delete(inventory).where(inArray(inventory.playerId, trackedPlayers));
    await db.delete(adEntries).where(inArray(adEntries.playerId, trackedPlayers));
    await db.delete(players).where(inArray(players.id, trackedPlayers));
    trackedPlayers.length = 0;
  }
});

const createCampaign = async (overrides: Partial<typeof campaigns.$inferInsert> = {}) => {
  const now = new Date();
  const startsAt = new Date(now.getTime() - 3600_000);
  const endsAt = new Date(now.getTime() + 3600_000);
  const votingEndsAt = new Date(now.getTime() + 7200_000);
  const [c] = await db
    .insert(campaigns)
    .values({
      description: "Draw a test cup",
      requesterName: "Test Requester",
      link: "https://example.com",
      startsAt,
      endsAt,
      votingEndsAt,
      status: "live",
      slots: 10,
      ...overrides,
    })
    .returning();
  if (!c) throw new Error("Failed to insert campaign");
  trackedCampaigns.push(c.id);
  return c;
};

const createPlayer = async (overrides: Partial<typeof players.$inferInsert> = {}) => {
  const id = overrides.id ?? randomUUID();
  const [p] = await db
    .insert(players)
    .values({
      id,
      handle: `player-${id.slice(0, 8)}`,
      character: "ghost",
      ...overrides,
    })
    .returning();
  if (!p) throw new Error("Failed to insert player");
  trackedPlayers.push(p.id);
  return p;
};

describe("unseed script", () => {
  it("deletes seed players and everything dependent on them, leaving the normal player's other rows", async () => {
    const normalCampaign = await createCampaign({ isSeed: false });

    // Seed player 1: has submission, ad, vote, report, ledger, inventory
    const seedPlayer1 = await createPlayer({ isSeed: true });
    // Seed player 2: has nothing else
    const seedPlayer2 = await createPlayer({ isSeed: true });
    // Normal player: has their own rows, and a vote on a seed ad
    const normalPlayer = await createPlayer({ isSeed: false });

    // Create ads for voting: seedPlayer1's ad, normalPlayer's ad, and a third ad to enable paired voting
    const [seedAd] = await db
      .insert(adEntries)
      .values({
        campaignId: normalCampaign.id,
        playerId: seedPlayer1.id,
        strokes: { lines: [] },
        moderationState: "approved",
      })
      .returning();
    if (!seedAd) throw new Error("Failed to insert seed ad");

    const [normalAd] = await db
      .insert(adEntries)
      .values({
        campaignId: normalCampaign.id,
        playerId: normalPlayer.id,
        strokes: { lines: [] },
        moderationState: "approved",
      })
      .returning();
    if (!normalAd) throw new Error("Failed to insert normal ad");

    // Seed player 1 submission
    const [seedSub] = await db
      .insert(dailySubmissions)
      .values({
        playerId: seedPlayer1.id,
        date: "2026-11-20",
        round: 1,
        confidence: 0.9,
        valid: true,
        tier: 3,
        depth: 15,
        strokes: {},
      })
      .returning();
    if (!seedSub) throw new Error("Failed to insert seed submission");

    // Normal player submission
    const [normalSub] = await db
      .insert(dailySubmissions)
      .values({
        playerId: normalPlayer.id,
        date: "2026-11-21",
        round: 1,
        confidence: 0.8,
        valid: true,
        tier: 2,
        depth: 8,
        strokes: {},
      })
      .returning();
    if (!normalSub) throw new Error("Failed to insert normal submission");

    // Seed player 1 inventory
    await db.insert(cosmetics).values(testCosmetic).onConflictDoNothing();
    await db.insert(inventory).values({
      playerId: seedPlayer1.id,
      cosmeticId: testCosmetic.id,
      source: "shop",
    });

    // Normal player inventory
    await db.insert(inventory).values({
      playerId: normalPlayer.id,
      cosmeticId: testCosmetic.id,
      source: "shop",
    });

    // Seed player 1 ledger row
    await db.insert(pointsLedger).values({
      playerId: seedPlayer1.id,
      delta: 100,
      reason: "daily",
    });

    // Normal player ledger row
    await db.insert(pointsLedger).values({
      playerId: normalPlayer.id,
      delta: 50,
      reason: "daily",
    });

    // Seed player 1 reports normalAd
    await db.insert(adReports).values({
      adId: normalAd.id,
      reporterId: seedPlayer1.id,
    });

    // Normal player reports normalAd (to verify normal player's report stays)
    const [normalReport] = await db
      .insert(adReports)
      .values({
        adId: normalAd.id,
        reporterId: normalPlayer.id,
      })
      .returning();
    if (!normalReport) throw new Error("Failed to insert normal report");

    // Votes:
    // 1. Seed player 1 voted on [seedAd, normalAd]
    const [low1, high1] = [seedAd.id, normalAd.id].sort();
    if (!low1 || !high1) throw new Error("Failed to sort ad ids");
    await db.insert(votes).values({
      campaignId: normalCampaign.id,
      voterId: seedPlayer1.id,
      adLowId: low1,
      adHighId: high1,
      winnerId: low1,
      winnerSide: "left",
    });

    // 2. Normal player voted on [seedAd, normalAd] (vote referencing seed ad)
    // Note: voter_pair_uniq on (voterId, adLowId, adHighId)
    await db.insert(votes).values({
      campaignId: normalCampaign.id,
      voterId: normalPlayer.id,
      adLowId: low1,
      adHighId: high1,
      winnerId: high1,
      winnerSide: "left",
    });

    // Run unseed
    const result = await unseed(db);

    expect(result.players).toBe(2);

    // Verify seed players are gone
    const remainingSeedPlayers = await db
      .select()
      .from(players)
      .where(inArray(players.id, [seedPlayer1.id, seedPlayer2.id]));
    expect(remainingSeedPlayers).toHaveLength(0);

    // Verify seed player 1's dependent rows are gone
    const remainingSeedAds = await db.select().from(adEntries).where(eq(adEntries.id, seedAd.id));
    expect(remainingSeedAds).toHaveLength(0);

    const remainingSeedSubs = await db
      .select()
      .from(dailySubmissions)
      .where(eq(dailySubmissions.id, seedSub.id));
    expect(remainingSeedSubs).toHaveLength(0);

    const remainingSeedInventory = await db
      .select()
      .from(inventory)
      .where(eq(inventory.playerId, seedPlayer1.id));
    expect(remainingSeedInventory).toHaveLength(0);

    const remainingSeedLedger = await db
      .select()
      .from(pointsLedger)
      .where(eq(pointsLedger.playerId, seedPlayer1.id));
    expect(remainingSeedLedger).toHaveLength(0);

    // Verify the vote referencing the seed ad is gone
    const remainingVotes = await db
      .select()
      .from(votes)
      .where(eq(votes.campaignId, normalCampaign.id));
    expect(remainingVotes).toHaveLength(0);

    // Verify the report made by seed player 1 is gone
    const remainingReports = await db
      .select()
      .from(adReports)
      .where(eq(adReports.adId, normalAd.id));
    expect(remainingReports).toHaveLength(1);
    expect(remainingReports[0]?.reporterId).toBe(normalPlayer.id);

    // Verify normal player and their rows are kept
    const remainingNormalPlayers = await db
      .select()
      .from(players)
      .where(eq(players.id, normalPlayer.id));
    expect(remainingNormalPlayers).toHaveLength(1);

    const remainingNormalSubs = await db
      .select()
      .from(dailySubmissions)
      .where(eq(dailySubmissions.id, normalSub.id));
    expect(remainingNormalSubs).toHaveLength(1);

    const remainingNormalAds = await db
      .select()
      .from(adEntries)
      .where(eq(adEntries.id, normalAd.id));
    expect(remainingNormalAds).toHaveLength(1);

    const remainingNormalInventory = await db
      .select()
      .from(inventory)
      .where(eq(inventory.playerId, normalPlayer.id));
    expect(remainingNormalInventory).toHaveLength(1);

    const remainingNormalLedger = await db
      .select()
      .from(pointsLedger)
      .where(eq(pointsLedger.playerId, normalPlayer.id));
    expect(remainingNormalLedger).toHaveLength(1);
  });

  it("deletes a seed campaign and its remaining ads, keeps a normal campaign", async () => {
    const seedCampaign = await createCampaign({ isSeed: true });
    const normalCampaign = await createCampaign({ isSeed: false });
    const normalPlayer = await createPlayer({ isSeed: false });

    // Normal player places an ad on the seed campaign
    const [seedCampAd] = await db
      .insert(adEntries)
      .values({
        campaignId: seedCampaign.id,
        playerId: normalPlayer.id,
        strokes: { lines: [] },
        moderationState: "approved",
      })
      .returning();
    if (!seedCampAd) throw new Error("Failed to insert ad on seed campaign");

    // Normal player places an ad on the normal campaign
    const [normCampAd] = await db
      .insert(adEntries)
      .values({
        campaignId: normalCampaign.id,
        playerId: normalPlayer.id,
        strokes: { lines: [] },
        moderationState: "approved",
      })
      .returning();
    if (!normCampAd) throw new Error("Failed to insert ad on normal campaign");

    const result = await unseed(db);

    expect(result.campaigns).toBe(1);

    // Seed campaign and its ad are gone
    const remainingSeedCamps = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, seedCampaign.id));
    expect(remainingSeedCamps).toHaveLength(0);

    const remainingSeedCampAds = await db
      .select()
      .from(adEntries)
      .where(eq(adEntries.id, seedCampAd.id));
    expect(remainingSeedCampAds).toHaveLength(0);

    // Normal campaign, its ad, and normal player still exist
    const remainingNormCamps = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, normalCampaign.id));
    expect(remainingNormCamps).toHaveLength(1);

    const remainingNormCampAds = await db
      .select()
      .from(adEntries)
      .where(eq(adEntries.id, normCampAd.id));
    expect(remainingNormCampAds).toHaveLength(1);

    const remainingPlayers = await db.select().from(players).where(eq(players.id, normalPlayer.id));
    expect(remainingPlayers).toHaveLength(1);
  });

  it("a second run deletes nothing and returns 0 for both counts", async () => {
    const result = await unseed(db);
    expect(result).toEqual({ players: 0, campaigns: 0 });
  });

  it("the append-only trigger is enabled again afterwards", async () => {
    const testPlayer = await createPlayer({ isSeed: false });
    const [row] = await db
      .insert(pointsLedger)
      .values({
        playerId: testPlayer.id,
        delta: 25,
        reason: "daily",
      })
      .returning();
    if (!row) throw new Error("Failed to insert points_ledger row");

    await expect(
      db.update(pointsLedger).set({ delta: 50 }).where(eq(pointsLedger.id, row.id)),
    ).rejects.toMatchObject({
      cause: { message: expect.stringMatching(/append-only/) },
    });
  });

  it("propagates the original error and leaves the append-only trigger enabled when the body throws", async () => {
    await createPlayer({ isSeed: true });

    const failingDb = {
      transaction: (fn: Parameters<typeof db.transaction>[0]) =>
        db.transaction(async (tx) => {
          const proxyTx = new Proxy(tx, {
            get(target, prop, receiver) {
              if (prop === "delete") {
                return () => ({
                  where: async () => {
                    await target.execute(sql`select 1 / 0`).catch(() => {
                      throw new Error("boom");
                    });
                  },
                });
              }
              return Reflect.get(target, prop, receiver);
            },
          });
          return await fn(proxyTx);
        }),
    } as unknown as typeof db;

    await expect(unseed(failingDb)).rejects.toThrow("boom");

    const triggerRows = await db.execute<{ tgenabled: string }>(
      sql`select tgenabled from pg_trigger where tgname = 'points_ledger_append_only'`,
    );
    expect(triggerRows[0]?.tgenabled).toBeDefined();
    expect(triggerRows[0]?.tgenabled).not.toBe("D");
  });

  it("no app code reads isSeed", () => {
    const root = resolve(import.meta.dirname, "../src");
    const getTsFiles = (dir: string): string[] => {
      const entries = readdirSync(dir);
      const files: string[] = [];
      for (const entry of entries) {
        const full = join(dir, entry);
        const stat = statSync(full);
        if (stat.isDirectory()) {
          files.push(...getTsFiles(full));
        } else if (
          entry.endsWith(".ts") &&
          !entry.endsWith(".test.ts") &&
          !entry.endsWith(".db.test.ts") &&
          !full.replaceAll("\\", "/").endsWith("src/server/db/schema.ts")
        ) {
          files.push(full);
        }
      }
      return files;
    };

    const files = getTsFiles(root);
    const violatingFiles: string[] = [];
    const markerRegex = /\b(isSeed|is_seed)\b/;

    for (const file of files) {
      const content = readFileSync(file, "utf8");
      if (markerRegex.test(content)) {
        violatingFiles.push(file);
      }
    }

    expect(violatingFiles).toEqual([]);
  });
});
