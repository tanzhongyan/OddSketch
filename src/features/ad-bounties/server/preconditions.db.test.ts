import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "~/server/db";
import { adEntries, adReports, campaigns, players, votes } from "~/server/db/schema";
import { runRetention } from "~/server/retention";

const tracked = {
  players: [] as string[],
  campaigns: [] as string[],
  ads: [] as string[],
  reports: [] as number[],
  votes: [] as number[],
};

afterEach(async () => {
  if (tracked.votes.length > 0) {
    await db.delete(votes).where(inArray(votes.id, tracked.votes));
    tracked.votes = [];
  }
  if (tracked.reports.length > 0) {
    await db.delete(adReports).where(inArray(adReports.id, tracked.reports));
    tracked.reports = [];
  }
  if (tracked.ads.length > 0) {
    await db.delete(adReports).where(inArray(adReports.adId, tracked.ads));
    await db.delete(votes).where(inArray(votes.adLowId, tracked.ads));
    await db.delete(votes).where(inArray(votes.adHighId, tracked.ads));
    await db.delete(adEntries).where(inArray(adEntries.id, tracked.ads));
    tracked.ads = [];
  }
  if (tracked.campaigns.length > 0) {
    await db.delete(votes).where(inArray(votes.campaignId, tracked.campaigns));
    await db.delete(adEntries).where(inArray(adEntries.campaignId, tracked.campaigns));
    await db.delete(campaigns).where(inArray(campaigns.id, tracked.campaigns));
    tracked.campaigns = [];
  }
  if (tracked.players.length > 0) {
    await db.delete(adReports).where(inArray(adReports.reporterId, tracked.players));
    await db.delete(votes).where(inArray(votes.voterId, tracked.players));
    await db.delete(adEntries).where(inArray(adEntries.playerId, tracked.players));
    await db.delete(players).where(inArray(players.id, tracked.players));
    tracked.players = [];
  }
});

const expectPgError = (promise: Promise<unknown>, code: string) =>
  expect(promise).rejects.toMatchObject({ cause: { code } });

const createPlayer = async () => {
  const id = randomUUID();
  tracked.players.push(id);
  await db.insert(players).values({ id, handle: `precond-${id.slice(0, 8)}` });
  return id;
};

const createCampaign = async (overrides: Partial<typeof campaigns.$inferInsert> = {}) => {
  const startsAt = overrides.startsAt ?? new Date("2026-01-01T00:00:00Z");
  const endsAt = overrides.endsAt ?? new Date("2026-01-10T00:00:00Z");
  const votingEndsAt = overrides.votingEndsAt ?? new Date("2026-01-12T00:00:00Z");

  const [row] = await db
    .insert(campaigns)
    .values({
      brand: "Test Brand",
      brief: "Test Brief",
      link: "https://example.com",
      prize: "$100",
      startsAt,
      endsAt,
      votingEndsAt,
      slots: 3,
      ...overrides,
    })
    .returning();
  if (!row) {
    throw new Error("Failed to insert campaign");
  }
  tracked.campaigns.push(row.id);
  return row;
};

const createAd = async (
  campaignId: string,
  playerId: string,
  overrides: Partial<typeof adEntries.$inferInsert> = {},
) => {
  const [row] = await db
    .insert(adEntries)
    .values({
      campaignId,
      playerId,
      strokes: [],
      ...overrides,
    })
    .returning();
  if (!row) {
    throw new Error("Failed to insert ad");
  }
  tracked.ads.push(row.id);
  return row;
};

describe("ad-bounties platform schema preconditions", () => {
  it("campaigns.id and ad_entries.id are uuid columns", async () => {
    const result = await db.execute<{
      table_name: string;
      data_type: string;
    }>(sql`
      select table_name, data_type
      from information_schema.columns
      where table_schema = 'public' and column_name = 'id'
        and table_name in ('campaigns', 'ad_entries')
      order by table_name
    `);
    expect(result).toHaveLength(2);
    for (const row of result) {
      expect(row.data_type).toBe("uuid");
    }
  });

  it("a second ad_entries row for one campaign and player fails with 23505", async () => {
    const campaign = await createCampaign();
    const playerId = await createPlayer();
    await createAd(campaign.id, playerId);
    await expectPgError(createAd(campaign.id, playerId), "23505");
  });

  it("a campaign with status 'bogus' fails the check", async () => {
    await expectPgError(
      createCampaign({
        status: "bogus",
      }),
      "23514",
    );
  });

  it("two ad_reports rows for one ad and reporter fail with 23505", async () => {
    const campaign = await createCampaign();
    const authorId = await createPlayer();
    const reporterId = await createPlayer();
    const ad = await createAd(campaign.id, authorId);

    const [firstReport] = await db
      .insert(adReports)
      .values({ adId: ad.id, reporterId })
      .returning();
    if (firstReport) {
      tracked.reports.push(firstReport.id);
    }

    await expectPgError(db.insert(adReports).values({ adId: ad.id, reporterId }), "23505");
  });

  it("campaigns.voting_ends_at, campaigns.is_seed and ad_entries.pin_rank exist", async () => {
    const result = await db.execute<{
      table_name: string;
      column_name: string;
    }>(sql`
      select table_name, column_name
      from information_schema.columns
      where table_schema = 'public'
        and (
          (table_name = 'campaigns' and column_name in ('voting_ends_at', 'is_seed'))
          or (table_name = 'ad_entries' and column_name = 'pin_rank')
        )
    `);
    expect(result).toHaveLength(3);
    const found = result.map((r) => `${r.table_name}.${r.column_name}`);
    expect(found).toContain("campaigns.voting_ends_at");
    expect(found).toContain("campaigns.is_seed");
    expect(found).toContain("ad_entries.pin_rank");
  });

  it("a vote with ad_low_id >= ad_high_id fails the check", async () => {
    const campaign = await createCampaign();
    const voterId = await createPlayer();
    const authorA = await createPlayer();
    const authorB = await createPlayer();
    const adA = await createAd(campaign.id, authorA);
    const adB = await createAd(campaign.id, authorB);

    const [low, high] = [adA.id, adB.id].sort();
    if (!low || !high) {
      throw new Error("Expected ad IDs to be defined");
    }

    // ad_low_id > ad_high_id fails check constraint
    await expectPgError(
      db.insert(votes).values({
        campaignId: campaign.id,
        voterId,
        adLowId: high,
        adHighId: low,
        winnerId: high,
      }),
      "23514",
    );

    // ad_low_id = ad_high_id fails check constraint
    await expectPgError(
      db.insert(votes).values({
        campaignId: campaign.id,
        voterId,
        adLowId: low,
        adHighId: low,
        winnerId: low,
      }),
      "23514",
    );
  });

  it("runRetention keeps votes whose campaign's draw end was 40 days ago but voting end is yesterday, and deletes them 31 days after voting end", async () => {
    const now = new Date("2026-05-01T12:00:00Z");
    const startsAt = new Date(now.getTime() - 50 * 24 * 60 * 60 * 1000);
    const endsAt = new Date(now.getTime() - 40 * 24 * 60 * 60 * 1000);
    const votingEndsAt = new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000);

    const campaign = await createCampaign({ startsAt, endsAt, votingEndsAt });
    const voterId = await createPlayer();
    const authorA = await createPlayer();
    const authorB = await createPlayer();
    const adA = await createAd(campaign.id, authorA);
    const adB = await createAd(campaign.id, authorB);

    const [low, high] = [adA.id, adB.id].sort();
    if (!low || !high) {
      throw new Error("Expected ad IDs to be defined");
    }

    const [vote] = await db
      .insert(votes)
      .values({
        campaignId: campaign.id,
        voterId,
        adLowId: low,
        adHighId: high,
        winnerId: low,
      })
      .returning();
    if (!vote) {
      throw new Error("Failed to insert vote");
    }
    tracked.votes.push(vote.id);

    // Run retention at 'now': votingEndsAt is yesterday (not older than 30 days), so vote must be kept
    await runRetention(db, now);

    const [keptVote] = await db.select({ id: votes.id }).from(votes).where(eq(votes.id, vote.id));
    expect(keptVote).toBeDefined();

    // Run retention 31 days after voting end: votingEndsAt is > 30 days ago, so vote must be deleted
    const futureNow = new Date(votingEndsAt.getTime() + 31 * 24 * 60 * 60 * 1000);
    await runRetention(db, futureNow);

    const [deletedVote] = await db
      .select({ id: votes.id })
      .from(votes)
      .where(eq(votes.id, vote.id));
    expect(deletedVote).toBeUndefined();
  });

  it("runRetention keeps a pinned ad older than 90 days and deletes an unpinned one", async () => {
    const now = new Date("2026-05-01T12:00:00Z");
    const startsAt = new Date(now.getTime() - 120 * 24 * 60 * 60 * 1000);
    const endsAt = new Date(now.getTime() - 100 * 24 * 60 * 60 * 1000);
    const votingEndsAt = new Date(now.getTime() - 95 * 24 * 60 * 60 * 1000);

    const campaign = await createCampaign({ startsAt, endsAt, votingEndsAt });
    const authorA = await createPlayer();
    const authorB = await createPlayer();

    const oldCreatedAt = new Date(now.getTime() - 95 * 24 * 60 * 60 * 1000);

    const pinnedAd = await createAd(campaign.id, authorA, {
      pinned: true,
      createdAt: oldCreatedAt,
    });
    const unpinnedAd = await createAd(campaign.id, authorB, {
      pinned: false,
      createdAt: oldCreatedAt,
    });

    await runRetention(db, now);

    const [keptPinned] = await db
      .select({ id: adEntries.id })
      .from(adEntries)
      .where(eq(adEntries.id, pinnedAd.id));
    expect(keptPinned).toBeDefined();

    const [deletedUnpinned] = await db
      .select({ id: adEntries.id })
      .from(adEntries)
      .where(eq(adEntries.id, unpinnedAd.id));
    expect(deletedUnpinned).toBeUndefined();
  });
});
