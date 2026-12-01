import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { pairKey } from "~/features/ad-bounties/lib/pairing";
import { listBillboard } from "~/features/ad-bounties/server/ads";
import { getDuel } from "~/features/ad-bounties/server/votes";
import { db } from "~/server/db";
import { adEntries, campaigns, players, pointsLedger } from "~/server/db/schema";
import { SEED_BRAND, seedDemoCampaign } from "./seed-campaign";
import { unseed } from "./unseed";

const extraPlayers: string[] = [];

afterEach(async () => {
  await unseed(db);
  if (extraPlayers.length > 0) {
    await db.delete(players).where(inArray(players.id, extraPlayers));
    extraPlayers.length = 0;
  }
});

describe("seedDemoCampaign", () => {
  it("creates one voting campaign with 6 approved ads by 6 is_seed players", async () => {
    const now = new Date("2026-11-27T00:00:00Z");
    const result = await seedDemoCampaign(db, now);

    expect(result.created).toBe(true);

    const [campaign] = await db.select().from(campaigns).where(eq(campaigns.id, result.campaignId));

    expect(campaign).toBeDefined();
    expect(campaign?.requesterName).toBe(SEED_BRAND);
    expect(campaign?.status).toBe("voting");
    expect(campaign?.isSeed).toBe(true);
    expect(campaign?.slots).toBe(3);
    expect(campaign?.endsAt.getTime()).toBe(now.getTime() - 3600_000);
    expect(campaign?.votingEndsAt.getTime()).toBe(now.getTime() + 48 * 3600_000);

    const ads = await db
      .select()
      .from(adEntries)
      .where(eq(adEntries.campaignId, result.campaignId));

    expect(ads).toHaveLength(6);
    for (const ad of ads) {
      expect(ad.moderationState).toBe("approved");
      expect(ad.mu).toBeCloseTo(25, 10);
      expect(ad.sigma).toBeCloseTo(25 / 3, 10);
      expect(ad.pinned).toBe(false);
    }

    const artistIds = [...new Set(ads.map((a) => a.playerId))];
    expect(artistIds).toHaveLength(6);

    const seedPlayers = await db.select().from(players).where(inArray(players.id, artistIds));

    expect(seedPlayers).toHaveLength(6);
    for (const player of seedPlayers) {
      expect(player.isSeed).toBe(true);
    }
  });

  it("running twice leaves exactly one seeded campaign and 6 seeded ads", async () => {
    const now = new Date("2026-11-27T00:00:00Z");
    const first = await seedDemoCampaign(db, now);
    const second = await seedDemoCampaign(db, now);

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.campaignId).toBe(first.campaignId);

    const matchingCampaigns = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.requesterName, SEED_BRAND));
    expect(matchingCampaigns).toHaveLength(1);

    const ads = await db.select().from(adEntries).where(eq(adEntries.campaignId, first.campaignId));
    expect(ads).toHaveLength(6);
  });

  it("after platform unseed, no seeded campaign is left, and running again restores one campaign with 6 ads", async () => {
    const now = new Date("2026-11-27T00:00:00Z");
    const first = await seedDemoCampaign(db, now);
    expect(first.created).toBe(true);

    await unseed(db);

    const remainingCampaigns = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.requesterName, SEED_BRAND));
    expect(remainingCampaigns).toHaveLength(0);

    const restored = await seedDemoCampaign(db, now);
    expect(restored.created).toBe(true);

    const restoredAds = await db
      .select()
      .from(adEntries)
      .where(eq(adEntries.campaignId, restored.campaignId));
    expect(restoredAds).toHaveLength(6);
  });

  it("the seeded campaign is listed by listBillboard with status voting and no ad is leaked", async () => {
    const now = new Date("2026-11-27T00:00:00Z");
    const { campaignId } = await seedDemoCampaign(db, now);

    const allBillboard = await listBillboard(db);
    const listed = allBillboard.requests.find((c) => c.id === campaignId);
    expect(listed).toBeDefined();
    expect(listed?.status).toBe("voting");
    expect(listed?.requesterName).toBe(SEED_BRAND);
    expect(allBillboard.pinned.some((ad) => ad.campaignId === campaignId)).toBe(false);

    const singleBillboard = await listBillboard(db, campaignId);
    expect(singleBillboard.requests).toHaveLength(1);
    expect(singleBillboard.requests[0]?.status).toBe("voting");
    expect(singleBillboard.pinned).toEqual([]);
  });

  it("the seeded ads are all eligible for votes.duel for a different linked player", async () => {
    const now = new Date("2026-11-27T00:00:00Z");
    const { campaignId } = await seedDemoCampaign(db, now);

    const voterId = randomUUID();
    extraPlayers.push(voterId);
    await db.insert(players).values({
      id: voterId,
      handle: `voter-${voterId.slice(0, 8)}`,
      character: "ghost",
      linkedProvider: "google",
    });

    const seenAdIds = new Set<string>();
    const skip: string[] = [];

    for (let i = 0; i < 15 && seenAdIds.size < 6; i++) {
      const duel = await getDuel(db, voterId, { campaignId, skip });
      expect(duel.done).toBe(false);
      if (!duel.done) {
        seenAdIds.add(duel.left.adId);
        seenAdIds.add(duel.right.adId);
        skip.push(pairKey(duel.left.adId, duel.right.adId));
      }
    }

    expect(seenAdIds.size).toBe(6);
  });

  it("seeding writes no points_ledger row", async () => {
    const now = new Date("2026-11-27T00:00:00Z");
    const { campaignId } = await seedDemoCampaign(db, now);

    const ads = await db
      .select({ id: adEntries.id, playerId: adEntries.playerId })
      .from(adEntries)
      .where(eq(adEntries.campaignId, campaignId));

    const playerIds = ads.map((a) => a.playerId);
    const ledgerRows = await db
      .select()
      .from(pointsLedger)
      .where(inArray(pointsLedger.playerId, playerIds));

    expect(ledgerRows).toHaveLength(0);
  });
});
