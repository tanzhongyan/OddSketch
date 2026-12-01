import { randomUUID } from "node:crypto";
import { DAILY_POINTS_CAP } from "@repo/shared/contract";
import { and, eq, inArray, sql } from "drizzle-orm";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import * as pointsModule from "~/features/points";
import { db } from "~/server/db";
import { adEntries, adReports, campaigns, players, pointsLedger, votes } from "~/server/db/schema";
import { advanceCampaign, pinCampaign, runCampaignTransitions, seedCampaign } from "./campaigns";

const tracked = {
  players: [] as string[],
  campaigns: [] as string[],
  ads: [] as string[],
  reports: [] as number[],
  votes: [] as number[],
};

afterEach(async () => {
  vi.restoreAllMocks();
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

const createPlayer = async () => {
  const id = randomUUID();
  tracked.players.push(id);
  await db.insert(players).values({ id, handle: `camp-${id.slice(0, 8)}` });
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
      prize: "$100 Gift Card",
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
      strokes: makeFakeDrawing(1),
      moderationState: "approved",
      elo: 1000,
      ...overrides,
    })
    .returning();
  if (!row) {
    throw new Error("Failed to insert ad");
  }
  tracked.ads.push(row.id);
  return row;
};

const createVote = async (
  campaignId: string,
  voterId: string,
  ad1Id: string,
  ad2Id: string,
  winnerId: string,
) => {
  const [adLowId, adHighId] = ad1Id < ad2Id ? [ad1Id, ad2Id] : [ad2Id, ad1Id];
  const [row] = await db
    .insert(votes)
    .values({
      campaignId,
      voterId,
      adLowId,
      adHighId,
      winnerId,
    })
    .returning();
  if (!row) {
    throw new Error("Failed to insert vote");
  }
  tracked.votes.push(row.id);
  return row;
};

describe("campaign service", () => {
  it("seedCampaign creates a draft and stores the prize line unchanged", async () => {
    const startsAt = new Date("2026-02-01T00:00:00Z");
    const endsAt = new Date("2026-02-05T00:00:00Z");
    const votingEndsAt = new Date("2026-02-08T00:00:00Z");

    const result = await seedCampaign(db, {
      brand: "Acme Corp",
      brief: "Draw a funny gadget",
      link: "https://acme.example.com/bounty",
      prize: "Exclusive Gold Badge & 5000 XP",
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      votingEndsAt: votingEndsAt.toISOString(),
      slots: 4,
    });

    tracked.campaigns.push(result.id);
    expect(result.id).toBeDefined();

    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, result.id));
    expect(row).toBeDefined();
    expect(row?.brand).toBe("Acme Corp");
    expect(row?.status).toBe("draft");
    expect(row?.prize).toBe("Exclusive Gold Badge & 5000 XP");
    expect(row?.slots).toBe(4);
    expect(row?.isSeed).toBe(false);
  });

  it("advanceCampaign publishes a draft, then moves live to voting to pinned, and a fourth call is CONFLICT", async () => {
    const campaign = await createCampaign({ status: "draft" });

    const s1 = await advanceCampaign(db, campaign.id);
    expect(s1).toBe("live");

    const s2 = await advanceCampaign(db, campaign.id);
    expect(s2).toBe("voting");

    const s3 = await advanceCampaign(db, campaign.id);
    expect(s3).toBe("pinned");

    await expect(advanceCampaign(db, campaign.id)).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });

  it("advanceCampaign moves a campaign before its end time", async () => {
    const campaign = await createCampaign({
      status: "live",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt: new Date("2026-01-10T00:00:00Z"),
      votingEndsAt: new Date("2026-01-12T00:00:00Z"),
    });

    const status = await advanceCampaign(db, campaign.id);
    expect(status).toBe("voting");

    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, campaign.id));
    expect(row?.status).toBe("voting");
  });

  it("advanceCampaign with expectedStatus live on a campaign already in voting changes nothing and returns voting", async () => {
    const campaign = await createCampaign({ status: "voting" });

    const status = await advanceCampaign(db, campaign.id, "live");
    expect(status).toBe("voting");

    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, campaign.id));
    expect(row?.status).toBe("voting");
  });

  it("two advanceCampaign calls with the same expectedStatus move one step", async () => {
    const campaign = await createCampaign({ status: "draft" });

    const [r1, r2] = await Promise.all([
      advanceCampaign(db, campaign.id, "draft"),
      advanceCampaign(db, campaign.id, "draft"),
    ]);

    expect(r1).toBe("live");
    expect(r2).toBe("live");

    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, campaign.id));
    expect(row?.status).toBe("live");
  });

  it("runCampaignTransitions never publishes a draft", async () => {
    const campaign = await createCampaign({
      status: "draft",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt: new Date("2026-01-05T00:00:00Z"),
      votingEndsAt: new Date("2026-01-10T00:00:00Z"),
    });

    const wayPast = new Date("2026-01-15T00:00:00Z");
    const report = await runCampaignTransitions(db, wayPast);

    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, campaign.id));
    expect(row?.status).toBe("draft");
    expect(report.failures).toHaveLength(0);
  });

  it("runCampaignTransitions moves live to voting only after endsAt", async () => {
    const campaign = await createCampaign({
      status: "live",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt: new Date("2026-01-05T00:00:00Z"),
      votingEndsAt: new Date("2026-01-10T00:00:00Z"),
    });

    const before = new Date("2026-01-04T23:59:59Z");
    await runCampaignTransitions(db, before);

    const [rowBefore] = await db.select().from(campaigns).where(eq(campaigns.id, campaign.id));
    expect(rowBefore?.status).toBe("live");

    const atEnds = new Date("2026-01-05T00:00:00Z");
    await runCampaignTransitions(db, atEnds);

    const [rowAfter] = await db.select().from(campaigns).where(eq(campaigns.id, campaign.id));
    expect(rowAfter?.status).toBe("voting");
  });

  it("a live campaign past both ends ends pinned in one call", async () => {
    const campaign = await createCampaign({
      status: "live",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt: new Date("2026-01-05T00:00:00Z"),
      votingEndsAt: new Date("2026-01-10T00:00:00Z"),
    });

    const pastBoth = new Date("2026-01-11T00:00:00Z");
    await runCampaignTransitions(db, pastBoth);

    const [row] = await db.select().from(campaigns).where(eq(campaigns.id, campaign.id));
    expect(row?.status).toBe("pinned");
  });

  it("closing pins the top slots by Elo among approved ads and ranks them 1..n", async () => {
    const campaign = await createCampaign({ slots: 2 });
    const p1 = await createPlayer();
    const p2 = await createPlayer();
    const p3 = await createPlayer();

    const ad1 = await createAd(campaign.id, p1, { elo: 1200 });
    const ad2 = await createAd(campaign.id, p2, { elo: 1100 });
    const ad3 = await createAd(campaign.id, p3, { elo: 900 });

    const voter = await createPlayer();
    await createVote(campaign.id, voter, ad1.id, ad2.id, ad1.id);
    await createVote(campaign.id, voter, ad2.id, ad3.id, ad2.id);

    await db.transaction(async (tx) => {
      await pinCampaign(tx, campaign.id);
    });

    const [ad1Row] = await db.select().from(adEntries).where(eq(adEntries.id, ad1.id));
    const [ad2Row] = await db.select().from(adEntries).where(eq(adEntries.id, ad2.id));
    const [ad3Row] = await db.select().from(adEntries).where(eq(adEntries.id, ad3.id));

    expect(ad1Row?.pinned).toBe(true);
    expect(ad1Row?.pinRank).toBe(1);

    expect(ad2Row?.pinned).toBe(true);
    expect(ad2Row?.pinRank).toBe(2);

    expect(ad3Row?.pinned).toBe(false);
    expect(ad3Row?.pinRank).toBeNull();
  });

  it("an unapproved or hidden ad is never pinned", async () => {
    const campaign = await createCampaign({ slots: 4 });
    const p1 = await createPlayer();
    const p2 = await createPlayer();
    const p3 = await createPlayer();
    const p4 = await createPlayer();

    const pendingAd = await createAd(campaign.id, p1, { moderationState: "pending", elo: 1500 });
    const rejectedAd = await createAd(campaign.id, p2, { moderationState: "rejected", elo: 1400 });
    const hiddenAd = await createAd(campaign.id, p3, { moderationState: "hidden", elo: 1300 });
    const approvedAd = await createAd(campaign.id, p4, { moderationState: "approved", elo: 1000 });

    await db.transaction(async (tx) => {
      await pinCampaign(tx, campaign.id);
    });

    const [pen] = await db.select().from(adEntries).where(eq(adEntries.id, pendingAd.id));
    const [rej] = await db.select().from(adEntries).where(eq(adEntries.id, rejectedAd.id));
    const [hid] = await db.select().from(adEntries).where(eq(adEntries.id, hiddenAd.id));
    const [app] = await db.select().from(adEntries).where(eq(adEntries.id, approvedAd.id));

    expect(pen?.pinned).toBe(false);
    expect(rej?.pinned).toBe(false);
    expect(hid?.pinned).toBe(false);
    expect(app?.pinned).toBe(true);
    expect(app?.pinRank).toBe(1);
  });

  it("an approved ad with no votes is not pinned when ads are at least slots, and is pinned when there are fewer ads than slots", async () => {
    // Case 1: ads >= slots -> unvoted ad is NOT pinned
    const c1 = await createCampaign({ slots: 2 });
    const p1 = await createPlayer();
    const p2 = await createPlayer();
    const p3 = await createPlayer();
    const voter = await createPlayer();

    const adVoted1 = await createAd(c1.id, p1, { elo: 1050 });
    const adVoted2 = await createAd(c1.id, p2, { elo: 950 });
    const adUnvoted = await createAd(c1.id, p3, { elo: 1200 }); // High Elo but 0 votes

    await createVote(c1.id, voter, adVoted1.id, adVoted2.id, adVoted1.id);

    await db.transaction(async (tx) => {
      await pinCampaign(tx, c1.id);
    });

    const [unvotedRow1] = await db.select().from(adEntries).where(eq(adEntries.id, adUnvoted.id));
    expect(unvotedRow1?.pinned).toBe(false);

    // Case 2: ads < slots -> unvoted ad IS pinned
    const c2 = await createCampaign({ slots: 3 });
    const p4 = await createPlayer();
    const adUnvotedSmall = await createAd(c2.id, p4, { elo: 1000 });

    await db.transaction(async (tx) => {
      await pinCampaign(tx, c2.id);
    });

    const [unvotedRow2] = await db
      .select()
      .from(adEntries)
      .where(eq(adEntries.id, adUnvotedSmall.id));
    expect(unvotedRow2?.pinned).toBe(true);
    expect(unvotedRow2?.pinRank).toBe(1);
  });

  it("closing awards 500 points with reason ad_place and ref key ad id to each pinned artist", async () => {
    const campaign = await createCampaign({ slots: 2 });
    const p1 = await createPlayer();
    const p2 = await createPlayer();
    const voter = await createPlayer();

    const ad1 = await createAd(campaign.id, p1, { elo: 1100 });
    const ad2 = await createAd(campaign.id, p2, { elo: 1000 });
    await createVote(campaign.id, voter, ad1.id, ad2.id, ad1.id);

    await db.transaction(async (tx) => {
      await pinCampaign(tx, campaign.id);
    });

    const ledgerRows = await db
      .select()
      .from(pointsLedger)
      .where(inArray(pointsLedger.playerId, [p1, p2]));

    expect(ledgerRows).toHaveLength(2);
    const row1 = ledgerRows.find((r) => r.playerId === p1);
    const row2 = ledgerRows.find((r) => r.playerId === p2);

    expect(row1?.delta).toBe(500);
    expect(row1?.reason).toBe("ad_place");
    expect(row1?.refKey).toBe(ad1.id);

    expect(row2?.delta).toBe(500);
    expect(row2?.reason).toBe("ad_place");
    expect(row2?.refKey).toBe(ad2.id);
  });

  it("place points stop at DAILY_POINTS_CAP", async () => {
    const campaign = await createCampaign({ slots: 1 });
    const artist = await createPlayer();
    const other = await createPlayer();
    const voter = await createPlayer();
    const ad1 = await createAd(campaign.id, artist, { elo: 1100 });
    const ad2 = await createAd(campaign.id, other, { elo: 1000 });
    await createVote(campaign.id, voter, ad1.id, ad2.id, ad1.id);
    await db.transaction(async (tx) => {
      await pointsModule.earnPlayPoints(tx, { playerId: artist, source: "daily", amount: 800 });
    });

    await db.transaction(async (tx) => {
      await pinCampaign(tx, campaign.id);
    });

    expect(await pointsModule.balanceOf(db, artist)).toBe(DAILY_POINTS_CAP);
  });

  it("closing with no ads, or only pending ads, ends pinned with nothing pinned and no points", async () => {
    const campaign = await createCampaign({ slots: 3 });
    const p1 = await createPlayer();
    await createAd(campaign.id, p1, { moderationState: "pending" });

    await db.transaction(async (tx) => {
      const res = await pinCampaign(tx, campaign.id);
      expect(res.pinned).toBe(0);
    });

    const [c] = await db.select().from(campaigns).where(eq(campaigns.id, campaign.id));
    expect(c?.status).toBe("pinned");

    const pins = await db
      .select()
      .from(adEntries)
      .where(and(eq(adEntries.campaignId, campaign.id), eq(adEntries.pinned, true)));
    expect(pins).toHaveLength(0);

    const points = await db.select().from(pointsLedger).where(eq(pointsLedger.playerId, p1));
    expect(points).toHaveLength(0);
  });

  it("a campaign with a prize line creates no claim or notification row", async () => {
    const campaign = await createCampaign({
      prize: "$500 Cash Bounty",
      slots: 1,
    });
    const p1 = await createPlayer();
    await createAd(campaign.id, p1, { moderationState: "approved" });

    // Count rows across all other app tables before
    const [playersBefore] = await db.select({ count: sql<number>`count(*)::int` }).from(players);
    const [reportsBefore] = await db.select({ count: sql<number>`count(*)::int` }).from(adReports);
    const [votesBefore] = await db.select({ count: sql<number>`count(*)::int` }).from(votes);

    await db.transaction(async (tx) => {
      await pinCampaign(tx, campaign.id);
    });

    const [playersAfter] = await db.select({ count: sql<number>`count(*)::int` }).from(players);
    const [reportsAfter] = await db.select({ count: sql<number>`count(*)::int` }).from(adReports);
    const [votesAfter] = await db.select({ count: sql<number>`count(*)::int` }).from(votes);

    expect(playersAfter?.count).toBe(playersBefore?.count);
    expect(reportsAfter?.count).toBe(reportsBefore?.count);
    expect(votesAfter?.count).toBe(votesBefore?.count);
  });

  it("a second runCampaignTransitions changes nothing and awards nothing twice", async () => {
    const campaign = await createCampaign({
      status: "voting",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt: new Date("2026-01-05T00:00:00Z"),
      votingEndsAt: new Date("2026-01-10T00:00:00Z"),
      slots: 2,
    });
    const p1 = await createPlayer();
    await createAd(campaign.id, p1);

    const past = new Date("2026-01-11T00:00:00Z");
    const r1 = await runCampaignTransitions(db, past);
    expect(r1.advanced).toBe(1);

    const r2 = await runCampaignTransitions(db, past);
    expect(r2.advanced).toBe(0);

    const ledgerRows = await db.select().from(pointsLedger).where(eq(pointsLedger.playerId, p1));
    expect(ledgerRows).toHaveLength(1);
  });

  it("a failure while pinning leaves the campaign in voting with no pins and no points", async () => {
    const campaign = await createCampaign({
      status: "voting",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt: new Date("2026-01-05T00:00:00Z"),
      votingEndsAt: new Date("2026-01-10T00:00:00Z"),
      slots: 2,
    });
    const p1 = await createPlayer();
    const p2 = await createPlayer();
    const voter = await createPlayer();
    const ad1 = await createAd(campaign.id, p1, { elo: 1100 });
    const ad2 = await createAd(campaign.id, p2, { elo: 1000 });
    await createVote(campaign.id, voter, ad1.id, ad2.id, ad1.id);

    let callCount = 0;
    const originalEarn = pointsModule.earnPlayPoints;
    vi.spyOn(pointsModule, "earnPlayPoints").mockImplementation(async (...args) => {
      callCount++;
      if (callCount === 2) {
        throw new Error("Simulated ledger failure on second artist");
      }
      return originalEarn(...args);
    });

    const past = new Date("2026-01-11T00:00:00Z");
    const report = await runCampaignTransitions(db, past);

    expect(report.failures).toHaveLength(1);
    expect(report.failures[0]?.id).toBe(campaign.id);
    expect(report.failures[0]?.message).toContain("Simulated ledger failure");

    const [c] = await db.select().from(campaigns).where(eq(campaigns.id, campaign.id));
    expect(c?.status).toBe("voting");

    const pinnedAds = await db
      .select()
      .from(adEntries)
      .where(and(eq(adEntries.campaignId, campaign.id), eq(adEntries.pinned, true)));
    expect(pinnedAds).toHaveLength(0);

    const ledgerRows = await db
      .select()
      .from(pointsLedger)
      .where(inArray(pointsLedger.playerId, [p1, p2]));
    expect(ledgerRows).toHaveLength(0);
  });

  it("one failing campaign does not stop another from advancing and is listed in failures", async () => {
    const cFail = await createCampaign({
      status: "voting",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt: new Date("2026-01-03T00:00:00Z"),
      votingEndsAt: new Date("2026-01-05T00:00:00Z"),
      slots: 2,
    });
    const cSuccess = await createCampaign({
      status: "live",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt: new Date("2026-01-05T00:00:00Z"),
      votingEndsAt: new Date("2026-01-10T00:00:00Z"),
      slots: 1,
    });

    const pFail = await createPlayer();
    await createAd(cFail.id, pFail);

    vi.spyOn(pointsModule, "earnPlayPoints").mockRejectedValue(new Error("Fail cFail pinning"));

    const past = new Date("2026-01-06T00:00:00Z"); // cFail is past votingEnd, cSuccess is past endsAt (moves live -> voting)
    const report = await runCampaignTransitions(db, past);

    expect(report.failures.some((f) => f.id === cFail.id)).toBe(true);

    const [cSuccessRow] = await db.select().from(campaigns).where(eq(campaigns.id, cSuccess.id));
    expect(cSuccessRow?.status).toBe("voting");
  });

  // Task 9.1: P9 Property test
  it("P9: pinning pays once (db)", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 12 }), // slots
        fc.integer({ min: 0, max: 5 }), // number of approved ads
        fc.integer({ min: 1, max: 4 }), // number of runs n
        async (slots, adCount, runs) => {
          const campaign = await createCampaign({
            status: "voting",
            slots,
            startsAt: new Date("2026-01-01T00:00:00Z"),
            endsAt: new Date("2026-01-05T00:00:00Z"),
            votingEndsAt: new Date("2026-01-10T00:00:00Z"),
          });

          const artistIds: string[] = [];
          const adIds: string[] = [];
          for (let i = 0; i < adCount; i++) {
            const playerId = await createPlayer();
            artistIds.push(playerId);
            const ad = await createAd(campaign.id, playerId, { elo: 1000 + i * 10 });
            adIds.push(ad.id);
          }

          if (adIds.length >= 2) {
            const voterId = await createPlayer();
            for (let i = 0; i < adIds.length - 1; i++) {
              const a = adIds[i];
              const b = adIds[i + 1];
              if (a && b) {
                await createVote(campaign.id, voterId, a, b, a);
              }
            }
          }

          const past = new Date("2026-01-11T00:00:00Z");

          // Run n times
          for (let r = 0; r < runs; r++) {
            if (r % 2 === 0) {
              await runCampaignTransitions(db, past);
            } else {
              await db.transaction(async (tx) => {
                await pinCampaign(tx, campaign.id);
              });
            }
          }

          const pinnedAds = await db
            .select()
            .from(adEntries)
            .where(and(eq(adEntries.campaignId, campaign.id), eq(adEntries.pinned, true)));

          const expectedPinned = adCount === 1 && slots === 1 ? 0 : Math.min(slots, adCount);
          expect(pinnedAds.length).toBe(expectedPinned);

          if (artistIds.length > 0) {
            const ledgerRows = await db
              .select()
              .from(pointsLedger)
              .where(
                and(inArray(pointsLedger.playerId, artistIds), eq(pointsLedger.reason, "ad_place")),
              );
            expect(ledgerRows.length).toBe(expectedPinned);
          }
        },
      ),
      { numRuns: 25 },
    );
  });
});
