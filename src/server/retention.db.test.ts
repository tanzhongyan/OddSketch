import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "~/server/db";
import {
  adEntries,
  adImpressions,
  adminAudit,
  adReports,
  campaigns,
  cosmetics,
  dailyPrompts,
  dailySubmissions,
  inventory,
  matchResults,
  partnerApplications,
  players,
  pointsLedger,
  productEvents,
  rooms,
  voteIssuances,
  votes,
} from "~/server/db/schema";
import {
  ADMIN_AUDIT_RETENTION_MS,
  ADS_RETENTION_MS,
  CLOSED_PARTNER_APPLICATIONS_RETENTION_MS,
  IMPRESSIONS_RETENTION_MS,
  MATCH_RESULTS_RETENTION_MS,
  PRODUCT_EVENTS_RETENTION_MS,
  type RetentionReport,
  ROOM_EXPIRY_MS,
  releaseExpiredRoomCode,
  runRetention,
  STROKES_RETENTION_MS,
  VOTE_ISSUANCES_RETENTION_MS,
  VOTES_RETENTION_MS,
} from "./retention";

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
const trackedRooms: string[] = [];
const trackedPrompts: string[] = [];
const trackedSubmissions: number[] = [];
const trackedMatchResults: number[] = [];
const trackedAds: string[] = [];
const trackedVotes: number[] = [];

afterEach(async () => {
  if (trackedVotes.length > 0) {
    await db.delete(votes).where(inArray(votes.id, trackedVotes));
    trackedVotes.length = 0;
  }
  if (trackedAds.length > 0) {
    await db.delete(adReports).where(inArray(adReports.adId, trackedAds));
    await db.delete(adEntries).where(inArray(adEntries.id, trackedAds));
    trackedAds.length = 0;
  }
  if (trackedCampaigns.length > 0) {
    await db.delete(votes).where(inArray(votes.campaignId, trackedCampaigns));
    await db.delete(adEntries).where(inArray(adEntries.campaignId, trackedCampaigns));
    await db.delete(campaigns).where(inArray(campaigns.id, trackedCampaigns));
    trackedCampaigns.length = 0;
  }
  if (trackedMatchResults.length > 0) {
    await db.delete(matchResults).where(inArray(matchResults.id, trackedMatchResults));
    trackedMatchResults.length = 0;
  }
  if (trackedRooms.length > 0) {
    await db.delete(rooms).where(inArray(rooms.code, trackedRooms));
    trackedRooms.length = 0;
  }
  if (trackedSubmissions.length > 0) {
    await db.delete(dailySubmissions).where(inArray(dailySubmissions.id, trackedSubmissions));
    trackedSubmissions.length = 0;
  }
  if (trackedPrompts.length > 0) {
    await db.delete(dailyPrompts).where(inArray(dailyPrompts.date, trackedPrompts));
    trackedPrompts.length = 0;
  }
  if (trackedPlayers.length > 0) {
    await db.delete(inventory).where(inArray(inventory.playerId, trackedPlayers));
    await db.delete(dailySubmissions).where(inArray(dailySubmissions.playerId, trackedPlayers));
    await db.delete(rooms).where(inArray(rooms.hostId, trackedPlayers));
    await db.delete(matchResults).where(inArray(matchResults.winnerId, trackedPlayers));
    await db.delete(adReports).where(inArray(adReports.reporterId, trackedPlayers));
    await db.delete(adEntries).where(inArray(adEntries.playerId, trackedPlayers));
    await db.delete(votes).where(inArray(votes.voterId, trackedPlayers));
    await db.delete(players).where(inArray(players.id, trackedPlayers));
    trackedPlayers.length = 0;
  }
});

function one<T>(rows: T[]): T {
  const [row] = rows;
  if (!row) {
    throw new Error("Expected insert to return a row");
  }
  return row;
}

const createPlayer = async () => {
  const id = randomUUID();
  trackedPlayers.push(id);
  await db.insert(players).values({
    id,
    handle: `ret-${id.slice(0, 8)}`,
  });
  return id;
};

let roomCodeCounter = 0;
const generateRoomCode = () => {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const num = roomCodeCounter++ % (26 * 26 * 26 * 26);
  const c1 = chars.charAt(Math.floor(num / (26 * 26 * 26)) % 26);
  const c2 = chars.charAt(Math.floor(num / (26 * 26)) % 26);
  const c3 = chars.charAt(Math.floor(num / 26) % 26);
  const c4 = chars.charAt(num % 26);
  return `${c1}${c2}${c3}${c4}`;
};

const createCampaign = async (votingEndsAt: Date) => {
  const id = randomUUID();
  trackedCampaigns.push(id);
  const startsAt = new Date(votingEndsAt.getTime() - 1000 * 60 * 60 * 48);
  const endsAt = new Date(votingEndsAt.getTime() - 1000 * 60 * 60 * 24);
  await db.insert(campaigns).values({
    id,
    description: "Draw a test cup",
    requesterName: "Test Requester",
    link: "https://example.com",
    startsAt,
    endsAt,
    votingEndsAt,
    status: "closed",
    slots: 5,
  });
  return id;
};

describe("runRetention", () => {
  const fixedNow = new Date("2026-11-26T12:00:00.000Z");

  beforeEach(async () => {
    await runRetention(db, fixedNow);
  });

  it("clears strokes older than 30 days while keeping rows, keeping rows on or inside cutoff", async () => {
    const cutoff = new Date(fixedNow.getTime() - STROKES_RETENTION_MS);
    const outside = new Date(cutoff.getTime() - 1);
    const exactlyOn = cutoff;
    const inside = new Date(cutoff.getTime() + 1);

    const playerId = await createPlayer();

    const rowOutside = one(
      await db
        .insert(dailySubmissions)
        .values({
          playerId,
          date: "2026-01-01",
          round: 1,
          label: "apple",
          confidence: 0.95,
          valid: true,
          tier: 1,
          depth: 4,
          strokes: [{ x: 1, y: 1 }],
          createdAt: outside,
        })
        .returning(),
    );
    const rowOn = one(
      await db
        .insert(dailySubmissions)
        .values({
          playerId,
          date: "2026-01-02",
          round: 1,
          label: "banana",
          confidence: 0.95,
          valid: true,
          tier: 1,
          depth: 4,
          strokes: [{ x: 2, y: 2 }],
          createdAt: exactlyOn,
        })
        .returning(),
    );
    const rowInside = one(
      await db
        .insert(dailySubmissions)
        .values({
          playerId,
          date: "2026-01-03",
          round: 1,
          label: "cherry",
          confidence: 0.95,
          valid: true,
          tier: 1,
          depth: 4,
          strokes: [{ x: 3, y: 3 }],
          createdAt: inside,
        })
        .returning(),
    );

    trackedSubmissions.push(rowOutside.id, rowOn.id, rowInside.id);

    const report = await runRetention(db, fixedNow);

    expect(report.strokesCleared).toBe(1);

    const [fetchedOutside] = await db
      .select()
      .from(dailySubmissions)
      .where(eq(dailySubmissions.id, rowOutside.id));
    const [fetchedOn] = await db
      .select()
      .from(dailySubmissions)
      .where(eq(dailySubmissions.id, rowOn.id));
    const [fetchedInside] = await db
      .select()
      .from(dailySubmissions)
      .where(eq(dailySubmissions.id, rowInside.id));

    expect(fetchedOutside).toBeDefined();
    expect(fetchedOutside?.strokes).toBeNull();

    expect(fetchedOn).toBeDefined();
    expect(fetchedOn?.strokes).not.toBeNull();

    expect(fetchedInside).toBeDefined();
    expect(fetchedInside?.strokes).not.toBeNull();
  });

  it("deletes rooms older than 24 hours while keeping rooms on or inside cutoff", async () => {
    const cutoff = new Date(fixedNow.getTime() - ROOM_EXPIRY_MS);
    const outside = new Date(cutoff.getTime() - 1);
    const exactlyOn = cutoff;
    const inside = new Date(cutoff.getTime() + 1);

    const hostId = await createPlayer();

    const codeOutside = generateRoomCode();
    const codeOn = generateRoomCode();
    const codeInside = generateRoomCode();

    trackedRooms.push(codeOutside, codeOn, codeInside);

    await db.insert(rooms).values([
      {
        code: codeOutside,
        hostId,
        visibility: "public",
        lastActivityAt: outside,
      },
      {
        code: codeOn,
        hostId,
        visibility: "public",
        lastActivityAt: exactlyOn,
      },
      {
        code: codeInside,
        hostId,
        visibility: "public",
        lastActivityAt: inside,
      },
    ]);

    const report = await runRetention(db, fixedNow);
    expect(report.roomsDeleted).toBe(1);

    const remaining = await db
      .select({ code: rooms.code })
      .from(rooms)
      .where(inArray(rooms.code, [codeOutside, codeOn, codeInside]));

    const remainingCodes = remaining.map((r) => r.code);
    expect(remainingCodes).not.toContain(codeOutside);
    expect(remainingCodes).toContain(codeOn);
    expect(remainingCodes).toContain(codeInside);
  });

  it("deletes match results older than 30 days while keeping results on or inside cutoff", async () => {
    const cutoff = new Date(fixedNow.getTime() - MATCH_RESULTS_RETENTION_MS);
    const outside = new Date(cutoff.getTime() - 1);
    const exactlyOn = cutoff;
    const inside = new Date(cutoff.getTime() + 1);

    const winnerId = await createPlayer();

    const resOutside = one(
      await db
        .insert(matchResults)
        .values({
          matchId: `match-${randomUUID()}`,
          roomCode: "TEST",
          endedAt: outside,
          winnerId,
          standings: [],
        })
        .returning(),
    );
    const resOn = one(
      await db
        .insert(matchResults)
        .values({
          matchId: `match-${randomUUID()}`,
          roomCode: "TEST",
          endedAt: exactlyOn,
          winnerId,
          standings: [],
        })
        .returning(),
    );
    const resInside = one(
      await db
        .insert(matchResults)
        .values({
          matchId: `match-${randomUUID()}`,
          roomCode: "TEST",
          endedAt: inside,
          winnerId,
          standings: [],
        })
        .returning(),
    );

    trackedMatchResults.push(resOutside.id, resOn.id, resInside.id);

    const report = await runRetention(db, fixedNow);
    expect(report.matchResultsDeleted).toBe(1);

    const remaining = await db
      .select({ id: matchResults.id })
      .from(matchResults)
      .where(inArray(matchResults.id, [resOutside.id, resOn.id, resInside.id]));

    const remainingIds = remaining.map((r) => r.id);
    expect(remainingIds).not.toContain(resOutside.id);
    expect(remainingIds).toContain(resOn.id);
    expect(remainingIds).toContain(resInside.id);
  });

  it("deletes unpinned ads older than 90 days with reports and votes, keeping pinned ads and unexpired ads", async () => {
    const cutoff = new Date(fixedNow.getTime() - ADS_RETENTION_MS);
    const outside = new Date(cutoff.getTime() - 1);
    const exactlyOn = cutoff;
    const inside = new Date(cutoff.getTime() + 1);

    const player1 = await createPlayer();
    const player2 = await createPlayer();
    const player3 = await createPlayer();
    const player4 = await createPlayer();
    const voter = await createPlayer();

    const campaignId = await createCampaign(fixedNow);

    const adOutside = one(
      await db
        .insert(adEntries)
        .values({
          campaignId,
          playerId: player1,
          strokes: [],
          pinned: false,
          createdAt: outside,
        })
        .returning(),
    );
    const adPinnedOutside = one(
      await db
        .insert(adEntries)
        .values({
          campaignId,
          playerId: player2,
          strokes: [],
          pinned: true,
          createdAt: outside,
        })
        .returning(),
    );
    const adOn = one(
      await db
        .insert(adEntries)
        .values({
          campaignId,
          playerId: player3,
          strokes: [],
          pinned: false,
          createdAt: exactlyOn,
        })
        .returning(),
    );
    const adInside = one(
      await db
        .insert(adEntries)
        .values({
          campaignId,
          playerId: player4,
          strokes: [],
          pinned: false,
          createdAt: inside,
        })
        .returning(),
    );

    trackedAds.push(adOutside.id, adPinnedOutside.id, adOn.id, adInside.id);

    // Create report and vote referencing adOutside
    const rep = one(
      await db
        .insert(adReports)
        .values({
          adId: adOutside.id,
          reporterId: voter,
        })
        .returning(),
    );

    const [lowId, highId] =
      adOutside.id < adInside.id ? [adOutside.id, adInside.id] : [adInside.id, adOutside.id];

    const v = one(
      await db
        .insert(votes)
        .values({
          campaignId,
          voterId: voter,
          adLowId: lowId,
          adHighId: highId,
          winnerId: adOutside.id,
          winnerSide: "left",
        })
        .returning(),
    );

    trackedVotes.push(v.id);

    const report = await runRetention(db, fixedNow);
    expect(report.adsDeleted).toBe(1);

    const remaining = await db
      .select({ id: adEntries.id })
      .from(adEntries)
      .where(inArray(adEntries.id, [adOutside.id, adPinnedOutside.id, adOn.id, adInside.id]));

    const remainingIds = remaining.map((r) => r.id);
    expect(remainingIds).not.toContain(adOutside.id);
    expect(remainingIds).toContain(adPinnedOutside.id);
    expect(remainingIds).toContain(adOn.id);
    expect(remainingIds).toContain(adInside.id);

    // Assert ad_reports and votes cascade deleted
    const remainingReports = await db.select().from(adReports).where(eq(adReports.id, rep.id));
    expect(remainingReports).toHaveLength(0);

    const remainingVotes = await db.select().from(votes).where(eq(votes.id, v.id));
    expect(remainingVotes).toHaveLength(0);
  });

  it("deletes votes when the campaign voting_ends_at < now - 30 days", async () => {
    const cutoff = new Date(fixedNow.getTime() - VOTES_RETENTION_MS);
    const outside = new Date(cutoff.getTime() - 1);
    const exactlyOn = cutoff;
    const inside = new Date(cutoff.getTime() + 1);

    const campOutside = await createCampaign(outside);
    const campOn = await createCampaign(exactlyOn);
    const campInside = await createCampaign(inside);

    const p1 = await createPlayer();
    const p2 = await createPlayer();
    const voter = await createPlayer();

    // Create young/pinned ads so ads retention does not touch them
    const createAdPair = async (campaignId: string): Promise<[string, string]> => {
      const ad1 = one(
        await db
          .insert(adEntries)
          .values({
            campaignId,
            playerId: p1,
            strokes: [],
            pinned: true,
            createdAt: fixedNow,
          })
          .returning(),
      );
      const ad2 = one(
        await db
          .insert(adEntries)
          .values({
            campaignId,
            playerId: p2,
            strokes: [],
            pinned: true,
            createdAt: fixedNow,
          })
          .returning(),
      );
      trackedAds.push(ad1.id, ad2.id);
      return ad1.id < ad2.id ? [ad1.id, ad2.id] : [ad2.id, ad1.id];
    };

    const [lowOut, highOut] = await createAdPair(campOutside);
    const [lowOn, highOn] = await createAdPair(campOn);
    const [lowIn, highIn] = await createAdPair(campInside);

    const vOutside = one(
      await db
        .insert(votes)
        .values({
          campaignId: campOutside,
          voterId: voter,
          adLowId: lowOut,
          adHighId: highOut,
          winnerId: lowOut,
          winnerSide: "left",
        })
        .returning(),
    );

    const vOn = one(
      await db
        .insert(votes)
        .values({
          campaignId: campOn,
          voterId: voter,
          adLowId: lowOn,
          adHighId: highOn,
          winnerId: lowOn,
          winnerSide: "left",
        })
        .returning(),
    );

    const vInside = one(
      await db
        .insert(votes)
        .values({
          campaignId: campInside,
          voterId: voter,
          adLowId: lowIn,
          adHighId: highIn,
          winnerId: lowIn,
          winnerSide: "left",
        })
        .returning(),
    );

    trackedVotes.push(vOutside.id, vOn.id, vInside.id);

    const report = await runRetention(db, fixedNow);
    expect(report.votesDeleted).toBe(1);

    const remaining = await db
      .select({ id: votes.id })
      .from(votes)
      .where(inArray(votes.id, [vOutside.id, vOn.id, vInside.id]));

    const remainingIds = remaining.map((r) => r.id);
    expect(remainingIds).not.toContain(vOutside.id);
    expect(remainingIds).toContain(vOn.id);
    expect(remainingIds).toContain(vInside.id);
  });

  it("never touches players, points_ledger, inventory, campaigns, daily_prompts, pinned ads or daily_submissions rows", async () => {
    const cutoff = new Date(fixedNow.getTime() - 1000 * 60 * 60 * 24 * 365); // 1 year ago

    const playerId = await createPlayer();

    // points_ledger (cannot be deleted, has append-only trigger)
    const ledgerRow = one(
      await db
        .insert(pointsLedger)
        .values({
          playerId,
          delta: 100,
          reason: "daily",
          refKey: `ret-test-${randomUUID()}`,
        })
        .returning(),
    );

    // inventory
    await db.insert(cosmetics).values(testCosmetic).onConflictDoNothing();
    const invRow = one(
      await db
        .insert(inventory)
        .values({ playerId, cosmeticId: testCosmetic.id, source: "shop" })
        .returning(),
    );

    // campaign (even expired)
    const campId = await createCampaign(cutoff);

    // daily_prompt
    const promptDate = "2020-01-01";
    trackedPrompts.push(promptDate);
    await db.insert(dailyPrompts).values({
      date: promptDate,
      themeIds: ["t1", "t2", "t3", "t4", "t5", "t6", "t7"],
    });

    // pinned ad (older than 90 days)
    const pinnedAd = one(
      await db
        .insert(adEntries)
        .values({
          campaignId: campId,
          playerId,
          strokes: [],
          pinned: true,
          createdAt: cutoff,
        })
        .returning(),
    );
    trackedAds.push(pinnedAd.id);

    // daily_submissions row (strokes cleared, but row kept)
    const sub = one(
      await db
        .insert(dailySubmissions)
        .values({
          playerId,
          date: "2020-01-01",
          round: 1,
          label: "tree",
          confidence: 0.9,
          valid: true,
          tier: 1,
          depth: 4,
          strokes: [{ x: 1 }],
          createdAt: cutoff,
        })
        .returning(),
    );
    trackedSubmissions.push(sub.id);

    await runRetention(db, fixedNow);

    // Assert all rows exist
    const [p] = await db.select().from(players).where(eq(players.id, playerId));
    expect(p).toBeDefined();

    const [pl] = await db.select().from(pointsLedger).where(eq(pointsLedger.id, ledgerRow.id));
    expect(pl).toBeDefined();

    const [inv] = await db.select().from(inventory).where(eq(inventory.id, invRow.id));
    expect(inv).toBeDefined();

    const [c] = await db.select().from(campaigns).where(eq(campaigns.id, campId));
    expect(c).toBeDefined();

    const [pr] = await db.select().from(dailyPrompts).where(eq(dailyPrompts.date, promptDate));
    expect(pr).toBeDefined();

    const [ad] = await db.select().from(adEntries).where(eq(adEntries.id, pinnedAd.id));
    expect(ad).toBeDefined();

    const [s] = await db.select().from(dailySubmissions).where(eq(dailySubmissions.id, sub.id));
    expect(s).toBeDefined();
    expect(s?.strokes).toBeNull(); // strokes cleared, row kept
  });

  it("returns per-rule counts", async () => {
    const cutoff30d = new Date(fixedNow.getTime() - STROKES_RETENTION_MS - 1000);
    const cutoff24h = new Date(fixedNow.getTime() - ROOM_EXPIRY_MS - 1000);
    const cutoff90d = new Date(fixedNow.getTime() - ADS_RETENTION_MS - 1000);

    const playerId = await createPlayer();
    const player2 = await createPlayer();

    // 1 stroke
    const sub = one(
      await db
        .insert(dailySubmissions)
        .values({
          playerId,
          date: "2026-02-01",
          round: 1,
          confidence: 0.9,
          valid: true,
          tier: 1,
          depth: 4,
          strokes: [{ x: 0 }],
          createdAt: cutoff30d,
        })
        .returning(),
    );
    trackedSubmissions.push(sub.id);

    // 2 rooms
    const r1 = generateRoomCode();
    const r2 = generateRoomCode();
    trackedRooms.push(r1, r2);
    await db.insert(rooms).values([
      { code: r1, hostId: playerId, visibility: "public", lastActivityAt: cutoff24h },
      { code: r2, hostId: playerId, visibility: "public", lastActivityAt: cutoff24h },
    ]);

    // 1 match result
    const mr = one(
      await db
        .insert(matchResults)
        .values({
          matchId: `match-${randomUUID()}`,
          roomCode: "PERF",
          endedAt: cutoff30d,
          winnerId: playerId,
          standings: [],
        })
        .returning(),
    );
    trackedMatchResults.push(mr.id);

    // 1 unpinned ad
    const camp = await createCampaign(cutoff30d);
    const ad1 = one(
      await db
        .insert(adEntries)
        .values({
          campaignId: camp,
          playerId,
          strokes: [],
          pinned: false,
          createdAt: cutoff90d,
        })
        .returning(),
    );
    const ad2 = one(
      await db
        .insert(adEntries)
        .values({
          campaignId: camp,
          playerId: player2,
          strokes: [],
          pinned: true,
          createdAt: fixedNow,
        })
        .returning(),
    );
    trackedAds.push(ad1.id, ad2.id);

    const report = await runRetention(db, fixedNow);

    expect(report).toEqual({
      strokesCleared: 1,
      roomsDeleted: 2,
      matchResultsDeleted: 1,
      adsDeleted: 1,
      votesDeleted: 0,
      issuancesDeleted: 0,
      impressionsDeleted: 0,
      auditDeleted: 0,
      productEventsDeleted: 0,
      partnerApplicationsDeleted: 0,
      errors: {},
    });
  });

  it("a second run changes nothing and returns zeros", async () => {
    const cutoff30d = new Date(fixedNow.getTime() - STROKES_RETENTION_MS - 1000);
    const cutoff24h = new Date(fixedNow.getTime() - ROOM_EXPIRY_MS - 1000);

    const playerId = await createPlayer();

    const sub = one(
      await db
        .insert(dailySubmissions)
        .values({
          playerId,
          date: "2026-03-01",
          round: 1,
          confidence: 0.9,
          valid: true,
          tier: 1,
          depth: 4,
          strokes: [{ x: 0 }],
          createdAt: cutoff30d,
        })
        .returning(),
    );
    trackedSubmissions.push(sub.id);

    const code = generateRoomCode();
    trackedRooms.push(code);
    await db.insert(rooms).values({
      code,
      hostId: playerId,
      visibility: "public",
      lastActivityAt: cutoff24h,
    });

    const firstReport = await runRetention(db, fixedNow);
    expect(firstReport.strokesCleared).toBe(1);
    expect(firstReport.roomsDeleted).toBe(1);

    const secondReport = await runRetention(db, fixedNow);
    expect(secondReport).toEqual({
      strokesCleared: 0,
      roomsDeleted: 0,
      matchResultsDeleted: 0,
      adsDeleted: 0,
      votesDeleted: 0,
      issuancesDeleted: 0,
      impressionsDeleted: 0,
      auditDeleted: 0,
      productEventsDeleted: 0,
      partnerApplicationsDeleted: 0,
      errors: {},
    });
  });

  it("one failing rule does not stop the others", async () => {
    const cutoff30d = new Date(fixedNow.getTime() - STROKES_RETENTION_MS - 1000);
    const cutoff24h = new Date(fixedNow.getTime() - ROOM_EXPIRY_MS - 1000);
    const cutoff90d = new Date(fixedNow.getTime() - ADS_RETENTION_MS - 1000);

    const playerId = await createPlayer();
    const player2 = await createPlayer();

    const sub = one(
      await db
        .insert(dailySubmissions)
        .values({
          playerId,
          date: "2026-04-01",
          round: 1,
          confidence: 0.9,
          valid: true,
          tier: 1,
          depth: 4,
          strokes: [{ x: 0 }],
          createdAt: cutoff30d,
        })
        .returning(),
    );
    trackedSubmissions.push(sub.id);

    const code = generateRoomCode();
    trackedRooms.push(code);
    await db.insert(rooms).values({
      code,
      hostId: playerId,
      visibility: "public",
      lastActivityAt: cutoff24h,
    });

    const mr = one(
      await db
        .insert(matchResults)
        .values({
          matchId: `match-${randomUUID()}`,
          roomCode: "FAIL",
          endedAt: cutoff30d,
          winnerId: playerId,
          standings: [],
        })
        .returning(),
    );
    trackedMatchResults.push(mr.id);

    const camp = await createCampaign(cutoff30d);
    // Unpinned expired ad (no votes, so ad delete doesn't cascade-delete our test vote)
    const adUnpinned = one(
      await db
        .insert(adEntries)
        .values({
          campaignId: camp,
          playerId,
          strokes: [],
          pinned: false,
          createdAt: cutoff90d,
        })
        .returning(),
    );
    trackedAds.push(adUnpinned.id);

    // Pinned ads with vote on expired campaign (not deleted by ads rule, deleted by votes rule)
    const ad1 = one(
      await db
        .insert(adEntries)
        .values({
          campaignId: camp,
          playerId: player2,
          strokes: [],
          pinned: true,
          createdAt: fixedNow,
        })
        .returning(),
    );
    const player3 = await createPlayer();
    const ad2 = one(
      await db
        .insert(adEntries)
        .values({
          campaignId: camp,
          playerId: player3,
          strokes: [],
          pinned: true,
          createdAt: fixedNow,
        })
        .returning(),
    );
    trackedAds.push(ad1.id, ad2.id);

    const [lowId, highId] = ad1.id < ad2.id ? [ad1.id, ad2.id] : [ad2.id, ad1.id];
    const v = one(
      await db
        .insert(votes)
        .values({
          campaignId: camp,
          voterId: playerId,
          adLowId: lowId,
          adHighId: highId,
          winnerId: lowId,
          winnerSide: "left",
        })
        .returning(),
    );
    trackedVotes.push(v.id);

    // Proxy where delete on rooms throws
    const dbProxy = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === "delete") {
          return (table: unknown) => {
            if (table === rooms) {
              throw new Error("Simulated rooms delete failure");
            }
            return target.delete(table as never);
          };
        }
        return Reflect.get(target, prop, receiver);
      },
    });

    const report = await runRetention(dbProxy, fixedNow);

    expect(report.strokesCleared).toBe(1);
    expect(report.roomsDeleted).toBe(0);
    expect(report.matchResultsDeleted).toBe(1);
    expect(report.adsDeleted).toBe(1);
    expect(report.votesDeleted).toBe(1);
    expect(report.errors.rooms).toBe("Simulated rooms delete failure");
  });
});

describe("admin audit retention", () => {
  it("deletes audit rows older than 365 days and keeps younger ones", async () => {
    const now = new Date();
    const requestId = randomUUID();
    const cutoff = now.getTime() - ADMIN_AUDIT_RETENTION_MS;
    await db.insert(adminAudit).values([
      { at: new Date(cutoff - 60_000), action: "access.denied", result: "denied", requestId },
      { at: new Date(cutoff + 60_000), action: "access.denied", result: "denied", requestId },
    ]);
    const report = await runRetention(db, now);
    expect(report.errors).toEqual({});
    expect(report.auditDeleted).toBeGreaterThanOrEqual(1);
    const left = await db.select().from(adminAudit).where(eq(adminAudit.requestId, requestId));
    expect(left.map((row) => row.at.getTime())).toEqual([cutoff + 60_000]);
  });
});

describe("product events retention", () => {
  it("deletes product_events older than 400 days and keeps younger ones", async () => {
    const now = new Date();
    const playerId = randomUUID();
    const cutoff = now.getTime() - PRODUCT_EVENTS_RETENTION_MS;
    await db.insert(productEvents).values([
      { name: "share_copied", playerId, createdAt: new Date(cutoff - 60_000) },
      { name: "share_copied", playerId, createdAt: new Date(cutoff + 60_000) },
    ]);
    const report = await runRetention(db, now);
    expect(report.errors).toEqual({});
    expect(report.productEventsDeleted).toBeGreaterThanOrEqual(1);
    const left = await db.select().from(productEvents).where(eq(productEvents.playerId, playerId));
    expect(left.map((row) => row.createdAt.getTime())).toEqual([cutoff + 60_000]);
    await db.delete(productEvents).where(eq(productEvents.playerId, playerId));
  });
});

describe("partner application retention", () => {
  it("deletes declined and archived applications 180 days after their last change", async () => {
    const now = new Date();
    const old = new Date(now.getTime() - CLOSED_PARTNER_APPLICATIONS_RETENTION_MS - 60_000);
    const recent = new Date(now.getTime() - CLOSED_PARTNER_APPLICATIONS_RETENTION_MS + 60_000);
    const brand = `Retention ${randomUUID()}`;
    const row = (status: string, updatedAt: Date) => ({
      brand,
      contactName: status,
      email: "brand@example.com",
      idea: "Draw our logo",
      timing: "later",
      status,
      createdAt: old,
      updatedAt,
    });
    await db
      .insert(partnerApplications)
      .values([
        row("declined", old),
        row("archived", old),
        row("declined", recent),
        row("new", old),
        row("contacted", old),
        row("approved", old),
      ]);

    const report = await runRetention(db, now);
    expect(report.errors).toEqual({});
    expect(report.partnerApplicationsDeleted).toBe(2);
    const left = await db
      .select()
      .from(partnerApplications)
      .where(eq(partnerApplications.brand, brand));
    expect(left.map((r) => r.status).sort()).toEqual(["approved", "contacted", "declined", "new"]);
    expect(left.find((r) => r.status === "declined")?.updatedAt.getTime()).toBe(recent.getTime());
    await db.delete(partnerApplications).where(eq(partnerApplications.brand, brand));
  });
});

describe("vote issuance and ad impression retention", () => {
  const fixedNow = new Date("2026-11-26T12:00:00.000Z");

  it("deletes vote_issuances older than 1 day and ad_impressions older than 90 days, keeping newer rows", async () => {
    const campaignId = await createCampaign(new Date(fixedNow.getTime() + 86_400_000));
    const owner = await createPlayer();
    const voter = await createPlayer();
    const mkAd = async (playerId: string) => {
      const ad = one(
        await db
          .insert(adEntries)
          .values({ campaignId, playerId, strokes: [], pinned: true, createdAt: fixedNow })
          .returning(),
      );
      trackedAds.push(ad.id);
      return ad.id;
    };
    const left = await mkAd(owner);
    const right = await mkAd(voter);
    const issuedAt = (ageMs: number) => new Date(fixedNow.getTime() - ageMs);
    const oldIssue = VOTE_ISSUANCES_RETENTION_MS + 1;
    await db.insert(voteIssuances).values([
      {
        voterId: voter,
        campaignId,
        leftAdId: left,
        rightAdId: right,
        issuedAt: issuedAt(oldIssue),
      },
      {
        voterId: voter,
        campaignId,
        leftAdId: left,
        rightAdId: right,
        issuedAt: issuedAt(oldIssue - 2),
      },
    ]);
    const imp = (slotId: string, ageMs: number) => ({
      slotId,
      adEntryId: left,
      viewerKey: "v",
      hourBucket: fixedNow,
      createdAt: issuedAt(ageMs),
    });
    await db
      .insert(adImpressions)
      .values([
        imp("old", IMPRESSIONS_RETENTION_MS + 1),
        imp("recent", IMPRESSIONS_RETENTION_MS - 1000),
      ]);

    const report = await runRetention(db, fixedNow);
    expect(report.errors).toEqual({});
    expect(report.issuancesDeleted).toBe(1);
    expect(report.impressionsDeleted).toBe(1);

    const issues = await db.select().from(voteIssuances).where(eq(voteIssuances.voterId, voter));
    expect(issues).toHaveLength(1);
    const imps = await db.select().from(adImpressions).where(eq(adImpressions.adEntryId, left));
    expect(imps.map((r) => r.slotId)).toEqual(["recent"]);
  });
});

describe("releaseExpiredRoomCode", () => {
  const fixedNow = new Date("2026-11-26T12:00:00.000Z");

  it("deletes a row 24 h and 1 ms old and returns true", async () => {
    const hostId = await createPlayer();
    const code = generateRoomCode();
    trackedRooms.push(code);

    const lastActivityAt = new Date(fixedNow.getTime() - ROOM_EXPIRY_MS - 1);
    await db.insert(rooms).values({
      code,
      hostId,
      visibility: "public",
      lastActivityAt,
    });

    const released = await releaseExpiredRoomCode(db, code, fixedNow);
    expect(released).toBe(true);

    const remaining = await db.select().from(rooms).where(eq(rooms.code, code));
    expect(remaining).toHaveLength(0);
  });

  it("keeps a row exactly 24 h old and one 23 h 59 min old and returns false", async () => {
    const hostId = await createPlayer();
    const codeExactly = generateRoomCode();
    const code23h59m = generateRoomCode();
    trackedRooms.push(codeExactly, code23h59m);

    const exactActivity = new Date(fixedNow.getTime() - ROOM_EXPIRY_MS);
    const recentActivity = new Date(fixedNow.getTime() - (23 * 60 + 59) * 60 * 1000);

    await db.insert(rooms).values([
      { code: codeExactly, hostId, visibility: "public", lastActivityAt: exactActivity },
      { code: code23h59m, hostId, visibility: "public", lastActivityAt: recentActivity },
    ]);

    const res1 = await releaseExpiredRoomCode(db, codeExactly, fixedNow);
    const res2 = await releaseExpiredRoomCode(db, code23h59m, fixedNow);

    expect(res1).toBe(false);
    expect(res2).toBe(false);

    const remaining = await db
      .select({ code: rooms.code })
      .from(rooms)
      .where(inArray(rooms.code, [codeExactly, code23h59m]));
    expect(remaining).toHaveLength(2);
  });

  it("a missing code returns false", async () => {
    const released = await releaseExpiredRoomCode(db, "ZZZZ", fixedNow);
    expect(released).toBe(false);
  });

  it("after release, inserting the same code succeeds", async () => {
    const hostId = await createPlayer();
    const code = generateRoomCode();
    trackedRooms.push(code);

    const expiredActivity = new Date(fixedNow.getTime() - ROOM_EXPIRY_MS - 5000);
    await db.insert(rooms).values({
      code,
      hostId,
      visibility: "public",
      lastActivityAt: expiredActivity,
    });

    const released = await releaseExpiredRoomCode(db, code, fixedNow);
    expect(released).toBe(true);

    await expect(
      db.insert(rooms).values({
        code,
        hostId,
        visibility: "private",
        lastActivityAt: fixedNow,
      }),
    ).resolves.not.toThrow();
  });
});

describe("Property P6: retention touches exactly the expired rows", { timeout: 30_000 }, () => {
  const fixedNow = new Date("2026-11-26T12:00:00.000Z");

  it("removes or clears exactly the rows named in 8.1, leaves others unchanged, and second run returns zeros", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.integer({ min: -60_000, max: 60_000 }), { minLength: 1, maxLength: 10 }),
        fc.array(fc.integer({ min: -60_000, max: 60_000 }), { minLength: 1, maxLength: 10 }),
        fc.array(fc.integer({ min: -60_000, max: 60_000 }), { minLength: 1, maxLength: 10 }),
        fc.array(
          fc.record({
            offset: fc.integer({ min: -60_000, max: 60_000 }),
            pinned: fc.boolean(),
          }),
          { minLength: 1, maxLength: 10 },
        ),
        fc.array(fc.integer({ min: -60_000, max: 60_000 }), { minLength: 1, maxLength: 10 }),
        async (strokesOffsets, roomsOffsets, matchOffsets, adsSpecs, votesOffsets) => {
          const runPlayerIds: string[] = [];
          const runCampaignIds: string[] = [];
          const runRooms: { code: string; expired: boolean }[] = [];
          const runSubmissions: { id: number; expired: boolean }[] = [];
          const runMatchResults: { id: number; expired: boolean }[] = [];
          const runAds: { id: string; expired: boolean }[] = [];
          const runVotes: { id: number; expired: boolean }[] = [];

          try {
            // Flush any pre-existing expired rows from the shared test database
            await runRetention(db, fixedNow);

            // Setup strokes / submissions
            const pStrokes = await createPlayer();
            runPlayerIds.push(pStrokes);
            const strokesCutoff = new Date(fixedNow.getTime() - STROKES_RETENTION_MS);
            for (const [i, offset] of strokesOffsets.entries()) {
              const createdAt = new Date(strokesCutoff.getTime() + offset);
              const dayStr = String(i + 1).padStart(2, "0");
              const row = one(
                await db
                  .insert(dailySubmissions)
                  .values({
                    playerId: pStrokes,
                    date: `2026-06-${dayStr}`,
                    round: 1,
                    confidence: 0.9,
                    valid: true,
                    tier: 1,
                    depth: 4,
                    strokes: [{ x: 1 }],
                    createdAt,
                  })
                  .returning(),
              );
              runSubmissions.push({ id: row.id, expired: offset < 0 });
            }

            // Setup rooms
            const pRooms = await createPlayer();
            runPlayerIds.push(pRooms);
            const roomsCutoff = new Date(fixedNow.getTime() - ROOM_EXPIRY_MS);
            for (const offset of roomsOffsets) {
              const code = generateRoomCode();
              const lastActivityAt = new Date(roomsCutoff.getTime() + offset);
              await db.insert(rooms).values({
                code,
                hostId: pRooms,
                visibility: "public",
                lastActivityAt,
              });
              runRooms.push({ code, expired: offset < 0 });
            }

            // Setup match results
            const pMatch = await createPlayer();
            runPlayerIds.push(pMatch);
            const matchCutoff = new Date(fixedNow.getTime() - MATCH_RESULTS_RETENTION_MS);
            for (const offset of matchOffsets) {
              const endedAt = new Date(matchCutoff.getTime() + offset);
              const mr = one(
                await db
                  .insert(matchResults)
                  .values({
                    matchId: `p6-mr-${randomUUID()}`,
                    roomCode: "PROP",
                    endedAt,
                    winnerId: pMatch,
                    standings: [],
                  })
                  .returning(),
              );
              runMatchResults.push({ id: mr.id, expired: offset < 0 });
            }

            // Setup ads (unexpired campaign so campaign voting doesn't interfere)
            const adCamp = await createCampaign(new Date(fixedNow.getTime() + 1000 * 60 * 60 * 24));
            runCampaignIds.push(adCamp);
            const adsCutoff = new Date(fixedNow.getTime() - ADS_RETENTION_MS);
            for (const spec of adsSpecs) {
              const pAd = await createPlayer();
              runPlayerIds.push(pAd);
              const createdAt = new Date(adsCutoff.getTime() + spec.offset);
              const ad = one(
                await db
                  .insert(adEntries)
                  .values({
                    campaignId: adCamp,
                    playerId: pAd,
                    strokes: [],
                    pinned: spec.pinned,
                    createdAt,
                  })
                  .returning(),
              );
              runAds.push({ id: ad.id, expired: spec.offset < 0 && !spec.pinned });
            }

            // Setup votes (each on its own campaign with pinned unexpired ads so ad deletion doesn't cascade)
            const votesCutoff = new Date(fixedNow.getTime() - VOTES_RETENTION_MS);
            for (const offset of votesOffsets) {
              const votingEndsAt = new Date(votesCutoff.getTime() + offset);
              const vCamp = await createCampaign(votingEndsAt);
              runCampaignIds.push(vCamp);
              const pV1 = await createPlayer();
              const pV2 = await createPlayer();
              const pVoter = await createPlayer();
              runPlayerIds.push(pV1, pV2, pVoter);

              const ad1 = one(
                await db
                  .insert(adEntries)
                  .values({
                    campaignId: vCamp,
                    playerId: pV1,
                    strokes: [],
                    pinned: true,
                    createdAt: fixedNow,
                  })
                  .returning(),
              );
              const ad2 = one(
                await db
                  .insert(adEntries)
                  .values({
                    campaignId: vCamp,
                    playerId: pV2,
                    strokes: [],
                    pinned: true,
                    createdAt: fixedNow,
                  })
                  .returning(),
              );

              const [lowId, highId] = ad1.id < ad2.id ? [ad1.id, ad2.id] : [ad2.id, ad1.id];
              const v = one(
                await db
                  .insert(votes)
                  .values({
                    campaignId: vCamp,
                    voterId: pVoter,
                    adLowId: lowId,
                    adHighId: highId,
                    winnerId: lowId,
                    winnerSide: "left",
                  })
                  .returning(),
              );
              runVotes.push({ id: v.id, expired: offset < 0 });
            }

            // Run retention first time
            const report: RetentionReport = await runRetention(db, fixedNow);

            expect(report.strokesCleared).toBe(runSubmissions.filter((s) => s.expired).length);
            expect(report.roomsDeleted).toBe(runRooms.filter((r) => r.expired).length);
            expect(report.matchResultsDeleted).toBe(
              runMatchResults.filter((m) => m.expired).length,
            );
            expect(report.adsDeleted).toBe(runAds.filter((a) => a.expired).length);
            expect(report.votesDeleted).toBe(runVotes.filter((v) => v.expired).length);
            expect(report.errors).toEqual({});

            // Verify rows in DB
            for (const s of runSubmissions) {
              const [row] = await db
                .select()
                .from(dailySubmissions)
                .where(eq(dailySubmissions.id, s.id));
              expect(row).toBeDefined();
              if (s.expired) {
                expect(row?.strokes).toBeNull();
              } else {
                expect(row?.strokes).not.toBeNull();
              }
            }

            for (const r of runRooms) {
              const [row] = await db.select().from(rooms).where(eq(rooms.code, r.code));
              if (r.expired) {
                expect(row).toBeUndefined();
              } else {
                expect(row).toBeDefined();
              }
            }

            for (const m of runMatchResults) {
              const [row] = await db.select().from(matchResults).where(eq(matchResults.id, m.id));
              if (m.expired) {
                expect(row).toBeUndefined();
              } else {
                expect(row).toBeDefined();
              }
            }

            for (const a of runAds) {
              const [row] = await db.select().from(adEntries).where(eq(adEntries.id, a.id));
              if (a.expired) {
                expect(row).toBeUndefined();
              } else {
                expect(row).toBeDefined();
              }
            }

            for (const v of runVotes) {
              const [row] = await db.select().from(votes).where(eq(votes.id, v.id));
              if (v.expired) {
                expect(row).toBeUndefined();
              } else {
                expect(row).toBeDefined();
              }
            }

            // Run second time: changes nothing and returns zeros
            const secondReport = await runRetention(db, fixedNow);
            expect(secondReport).toEqual({
              strokesCleared: 0,
              roomsDeleted: 0,
              matchResultsDeleted: 0,
              adsDeleted: 0,
              votesDeleted: 0,
              issuancesDeleted: 0,
              impressionsDeleted: 0,
              auditDeleted: 0,
              productEventsDeleted: 0,
              partnerApplicationsDeleted: 0,
              errors: {},
            });
          } finally {
            // Clean up run resources
            if (runVotes.length > 0) {
              await db.delete(votes).where(
                inArray(
                  votes.id,
                  runVotes.map((v) => v.id),
                ),
              );
            }
            if (runAds.length > 0) {
              await db.delete(adEntries).where(
                inArray(
                  adEntries.id,
                  runAds.map((a) => a.id),
                ),
              );
            }
            if (runCampaignIds.length > 0) {
              await db.delete(votes).where(inArray(votes.campaignId, runCampaignIds));
              await db.delete(adEntries).where(inArray(adEntries.campaignId, runCampaignIds));
              await db.delete(campaigns).where(inArray(campaigns.id, runCampaignIds));
            }
            if (runMatchResults.length > 0) {
              await db.delete(matchResults).where(
                inArray(
                  matchResults.id,
                  runMatchResults.map((m) => m.id),
                ),
              );
            }
            if (runRooms.length > 0) {
              await db.delete(rooms).where(
                inArray(
                  rooms.code,
                  runRooms.map((r) => r.code),
                ),
              );
            }
            if (runSubmissions.length > 0) {
              await db.delete(dailySubmissions).where(
                inArray(
                  dailySubmissions.id,
                  runSubmissions.map((s) => s.id),
                ),
              );
            }
            if (runPlayerIds.length > 0) {
              await db.delete(players).where(inArray(players.id, runPlayerIds));
            }
          }
        },
      ),
      { numRuns: 10 },
    );
  });
});

describe("runRetention: each rule reports its own failure", () => {
  type Method = "delete" | "update";
  const cases: [string, string, unknown, Method][] = [
    ["strokes", "strokes", dailySubmissions, "update"],
    ["rooms", "rooms", rooms, "delete"],
    ["matchResults", "matchResults", matchResults, "delete"],
    ["ads", "ads", adEntries, "delete"],
    ["votes", "votes", votes, "delete"],
    ["voteIssuances", "voteIssuances", voteIssuances, "delete"],
    ["adImpressions", "adImpressions", adImpressions, "delete"],
    ["audit", "audit", adminAudit, "delete"],
    ["productEvents", "productEvents", productEvents, "delete"],
    ["partnerApplications", "partnerApplications", partnerApplications, "delete"],
  ];

  /** Proxy that makes one table's write (delete or update) throw with `thrown`. */
  const failingOn = (table: unknown, method: Method, thrown: unknown) =>
    new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === method) {
          return (t: unknown) => {
            if (t === table) throw thrown;
            return (target[method] as (x: unknown) => unknown).call(target, t);
          };
        }
        return Reflect.get(target, prop, receiver);
      },
    });

  it.each(cases)(
    "a failing %s rule is reported under %s and the other rules still run",
    async (_name, key, table, method) => {
      const now = new Date();
      const code = generateRoomCode();
      trackedRooms.push(code);
      const hostId = await createPlayer();
      await db.insert(rooms).values({
        code,
        hostId,
        visibility: "public",
        lastActivityAt: new Date(now.getTime() - ROOM_EXPIRY_MS - 60_000),
      });

      const report: RetentionReport = await runRetention(
        failingOn(table, method, new Error(`fail ${key}`)),
        now,
      );

      expect(report.errors).toEqual({ [key]: `fail ${key}` });
      if (key !== "rooms") {
        // The stale room is still removed: the failing rule did not stop the rooms rule.
        expect(report.roomsDeleted).toBe(1);
      }
    },
  );

  it.each(cases)(
    "records a non-Error throw from the %s rule as its string value",
    async (_name, key, table, method) => {
      const report = await runRetention(failingOn(table, method, "socket reset"), new Date());
      expect(report.errors).toEqual({ [key]: "socket reset" });
    },
  );
});
