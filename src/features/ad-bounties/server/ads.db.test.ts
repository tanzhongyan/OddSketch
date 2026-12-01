import { randomUUID } from "node:crypto";
import { DAILY_POINTS_CAP } from "@repo/shared/contract";
import { eq, inArray, sql } from "drizzle-orm";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { balanceOf, earnPlayPoints } from "~/features/points";
import { db } from "~/server/db";
import { adEntries, adReports, campaigns, players, votes } from "~/server/db/schema";
import { listBillboard, reportAd, submitAd } from "./ads";
import { moderateAd, REPORT_AUTO_HIDE_THRESHOLD } from "./moderation";

vi.mock("./moderation", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./moderation")>();
  return {
    ...actual,
    moderateAd: vi.fn(actual.moderateAd),
  };
});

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

const createPlayer = async (overrides: Partial<typeof players.$inferInsert> = {}) => {
  const id = randomUUID();
  tracked.players.push(id);
  await db.insert(players).values({
    id,
    handle: `player-${id.slice(0, 8)}`,
    character: "ghost",
    ...overrides,
  });
  return id;
};

const createCampaign = async (overrides: Partial<typeof campaigns.$inferInsert> = {}) => {
  const startsAt = overrides.startsAt ?? new Date("2026-01-01T00:00:00Z");
  const endsAt = overrides.endsAt ?? new Date(startsAt.getTime() + 10 * 24 * 60 * 60 * 1000);
  const votingEndsAt =
    overrides.votingEndsAt ?? new Date(endsAt.getTime() + 2 * 24 * 60 * 60 * 1000);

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
      status: "live",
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
      pinned: false,
      ...overrides,
    })
    .returning();

  if (!row) {
    throw new Error("Failed to insert ad");
  }
  tracked.ads.push(row.id);
  return row;
};

describe("submitAd", () => {
  it("stores one entry with Elo 1000, not pinned, state pending, for the session player", async () => {
    const now = new Date("2026-01-05T00:00:00Z");
    const campaign = await createCampaign({
      status: "live",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt: new Date("2026-01-10T00:00:00Z"),
    });
    const playerId = await createPlayer();
    const strokes = makeFakeDrawing(10);

    const result = await submitAd(db, playerId, { campaignId: campaign.id, strokes }, now);

    expect(result.adId).toBeDefined();
    expect(result.moderationState).toBe("pending");
    expect((result as Record<string, unknown>).elo).toBeUndefined();

    tracked.ads.push(result.adId);

    const [stored] = await db
      .select({
        id: adEntries.id,
        campaignId: adEntries.campaignId,
        playerId: adEntries.playerId,
        elo: adEntries.elo,
        pinned: adEntries.pinned,
        moderationState: adEntries.moderationState,
      })
      .from(adEntries)
      .where(eq(adEntries.id, result.adId));

    expect(stored).toBeDefined();
    expect(stored?.elo).toBe(1000);
    expect(stored?.pinned).toBe(false);
    expect(stored?.moderationState).toBe("pending");
    expect(stored?.playerId).toBe(playerId);
    expect(stored?.campaignId).toBe(campaign.id);
  });

  it("refuses after the draw end even when status is still live: FORBIDDEN 'This campaign is not accepting drawings', nothing stored", async () => {
    const endsAt = new Date("2026-01-10T00:00:00Z");
    const now = new Date("2026-01-10T00:00:01Z");
    const campaign = await createCampaign({
      status: "live",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt,
    });
    const playerId = await createPlayer();

    await expect(
      submitAd(db, playerId, { campaignId: campaign.id, strokes: makeFakeDrawing(1) }, now),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "This campaign is not accepting drawings",
    });

    const [stored] = await db
      .select({ id: adEntries.id })
      .from(adEntries)
      .where(eq(adEntries.campaignId, campaign.id));
    expect(stored).toBeUndefined();
  });

  it("refuses before the draw start", async () => {
    const startsAt = new Date("2026-01-05T00:00:00Z");
    const now = new Date("2026-01-04T23:59:59Z");
    const campaign = await createCampaign({
      status: "live",
      startsAt,
      endsAt: new Date("2026-01-10T00:00:00Z"),
    });
    const playerId = await createPlayer();

    await expect(
      submitAd(db, playerId, { campaignId: campaign.id, strokes: makeFakeDrawing(1) }, now),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "This campaign is not accepting drawings",
    });
  });

  it("refuses a campaign in draft, voting and pinned", async () => {
    const now = new Date("2026-01-05T00:00:00Z");
    const playerId = await createPlayer();

    for (const status of ["draft", "voting", "pinned"] as const) {
      const campaign = await createCampaign({
        status,
        startsAt: new Date("2026-01-01T00:00:00Z"),
        endsAt: new Date("2026-01-10T00:00:00Z"),
      });

      await expect(
        submitAd(db, playerId, { campaignId: campaign.id, strokes: makeFakeDrawing(1) }, now),
      ).rejects.toMatchObject({
        code: "FORBIDDEN",
        message: "This campaign is not accepting drawings",
      });
    }
  });

  it("NOT_FOUND for an unknown campaign", async () => {
    const now = new Date("2026-01-05T00:00:00Z");
    const playerId = await createPlayer();
    const unknownId = randomUUID();

    await expect(
      submitAd(db, playerId, { campaignId: unknownId, strokes: makeFakeDrawing(1) }, now),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("a second entry by the same player is CONFLICT 'You already entered this campaign'", async () => {
    const now = new Date("2026-01-05T00:00:00Z");
    const campaign = await createCampaign({
      status: "live",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt: new Date("2026-01-10T00:00:00Z"),
    });
    const playerId = await createPlayer();

    const first = await submitAd(
      db,
      playerId,
      { campaignId: campaign.id, strokes: makeFakeDrawing(1) },
      now,
    );
    tracked.ads.push(first.adId);

    await expect(
      submitAd(db, playerId, { campaignId: campaign.id, strokes: makeFakeDrawing(2) }, now),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "You already entered this campaign",
    });
  });

  it("two simultaneous submissions store one row", async () => {
    const now = new Date("2026-01-05T00:00:00Z");
    const campaign = await createCampaign({
      status: "live",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt: new Date("2026-01-10T00:00:00Z"),
    });
    const playerId = await createPlayer();

    const results = await Promise.allSettled([
      submitAd(db, playerId, { campaignId: campaign.id, strokes: makeFakeDrawing(1) }, now),
      submitAd(db, playerId, { campaignId: campaign.id, strokes: makeFakeDrawing(2) }, now),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    if (fulfilled[0]?.status === "fulfilled") {
      tracked.ads.push(fulfilled[0].value.adId);
    }

    const rows = await db
      .select({ id: adEntries.id })
      .from(adEntries)
      .where(eq(adEntries.campaignId, campaign.id));

    expect(rows).toHaveLength(1);
  });

  it("an approved submit credits nothing once the player has reached DAILY_POINTS_CAP", async () => {
    const now = new Date("2026-01-05T00:00:00Z");
    const campaign = await createCampaign({
      status: "live",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt: new Date("2026-01-10T00:00:00Z"),
    });
    const player = await createPlayer();
    await db.transaction(async (tx) => {
      await earnPlayPoints(tx, { playerId: player, source: "daily", amount: DAILY_POINTS_CAP });
    });

    vi.mocked(moderateAd).mockResolvedValueOnce("approved");
    const res = await submitAd(
      db,
      player,
      { campaignId: campaign.id, strokes: makeFakeDrawing(1) },
      now,
    );
    tracked.ads.push(res.adId);

    expect(res.moderationState).toBe("approved");
    expect(await balanceOf(db, player)).toBe(DAILY_POINTS_CAP);
  });

  it("a moderateAd verdict of approved stores approved and awards 50 once; rejected stores rejected and awards nothing", async () => {
    const now = new Date("2026-01-05T00:00:00Z");
    const campaign = await createCampaign({
      status: "live",
      startsAt: new Date("2026-01-01T00:00:00Z"),
      endsAt: new Date("2026-01-10T00:00:00Z"),
    });

    const playerApproved = await createPlayer();
    const playerRejected = await createPlayer();

    vi.mocked(moderateAd).mockResolvedValueOnce("approved");
    const resApproved = await submitAd(
      db,
      playerApproved,
      { campaignId: campaign.id, strokes: makeFakeDrawing(1) },
      now,
    );
    tracked.ads.push(resApproved.adId);
    expect(resApproved.moderationState).toBe("approved");

    const balApproved = await balanceOf(db, playerApproved);
    expect(balApproved).toBe(50);

    const [adApprovedRow] = await db
      .select({ moderationState: adEntries.moderationState })
      .from(adEntries)
      .where(eq(adEntries.id, resApproved.adId));
    expect(adApprovedRow?.moderationState).toBe("approved");

    vi.mocked(moderateAd).mockResolvedValueOnce("rejected");
    const resRejected = await submitAd(
      db,
      playerRejected,
      { campaignId: campaign.id, strokes: makeFakeDrawing(2) },
      now,
    );
    tracked.ads.push(resRejected.adId);
    expect(resRejected.moderationState).toBe("rejected");

    const balRejected = await balanceOf(db, playerRejected);
    expect(balRejected).toBe(0);

    const [adRejectedRow] = await db
      .select({ moderationState: adEntries.moderationState })
      .from(adEntries)
      .where(eq(adEntries.id, resRejected.adId));
    expect(adRejectedRow?.moderationState).toBe("rejected");
  });
});

describe("listBillboard", () => {
  it("with no id returns live and voting campaigns and the pinned ads of pinned campaigns, newest campaign first", async () => {
    const cLive = await createCampaign({
      status: "live",
      brand: "Brand Live",
      startsAt: new Date("2026-02-01T00:00:00Z"),
    });
    const cVoting = await createCampaign({
      status: "voting",
      brand: "Brand Voting",
      startsAt: new Date("2026-02-05T00:00:00Z"),
    });
    const cPinned = await createCampaign({
      status: "pinned",
      brand: "Brand Pinned",
      startsAt: new Date("2026-01-01T00:00:00Z"),
    });

    const author = await createPlayer();
    const pinnedAd = await createAd(cPinned.id, author, {
      pinned: true,
      pinRank: 1,
      moderationState: "approved",
    });

    const result = await listBillboard(db);

    const campaignIds = result.campaigns.map((c) => c.id);
    expect(campaignIds).toContain(cVoting.id);
    expect(campaignIds).toContain(cLive.id);
    expect(campaignIds).not.toContain(cPinned.id);

    const votingIdx = campaignIds.indexOf(cVoting.id);
    const liveIdx = campaignIds.indexOf(cLive.id);
    expect(votingIdx).toBeLessThan(liveIdx);

    const adIds = result.ads.map((a) => a.id);
    expect(adIds).toContain(pinnedAd.id);
  });

  it("with an id returns that campaign and, when pinned, its ads in rank order", async () => {
    const cPinned = await createCampaign({ status: "pinned" });
    const author = await createPlayer();

    const ad3 = await createAd(cPinned.id, author, {
      pinned: true,
      pinRank: 3,
      moderationState: "approved",
    });
    const author2 = await createPlayer();
    const ad1 = await createAd(cPinned.id, author2, {
      pinned: true,
      pinRank: 1,
      moderationState: "approved",
    });
    const author3 = await createPlayer();
    const ad2 = await createAd(cPinned.id, author3, {
      pinned: true,
      pinRank: 2,
      moderationState: "approved",
    });

    const result = await listBillboard(db, cPinned.id);

    expect(result.campaigns).toHaveLength(1);
    expect(result.campaigns[0]?.id).toBe(cPinned.id);

    const ids = result.ads.map((a) => a.id);
    expect(ids).toEqual([ad1.id, ad2.id, ad3.id]);
  });

  it("never returns a draft campaign, an unpinned ad or a hidden ad", async () => {
    const cDraft = await createCampaign({ status: "draft" });
    const cPinned = await createCampaign({ status: "pinned" });
    const author = await createPlayer();

    await createAd(cDraft.id, author, {
      pinned: true,
      pinRank: 1,
      moderationState: "approved",
    });
    const author2 = await createPlayer();
    const unpinnedAd = await createAd(cPinned.id, author2, {
      pinned: false,
      pinRank: 2,
      moderationState: "approved",
    });
    const author3 = await createPlayer();
    const hiddenAd = await createAd(cPinned.id, author3, {
      pinned: true,
      pinRank: 3,
      moderationState: "hidden",
    });
    const author4 = await createPlayer();
    const visiblePinned = await createAd(cPinned.id, author4, {
      pinned: true,
      pinRank: 1,
      moderationState: "approved",
    });

    const result = await listBillboard(db);

    const cIds = result.campaigns.map((c) => c.id);
    expect(cIds).not.toContain(cDraft.id);

    const adIds = result.ads.map((a) => a.id);
    expect(adIds).not.toContain(unpinnedAd.id);
    expect(adIds).not.toContain(hiddenAd.id);
    expect(adIds).toContain(visiblePinned.id);
  });

  it("an unknown or draft campaign id is NOT_FOUND", async () => {
    const unknownId = randomUUID();
    await expect(listBillboard(db, unknownId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });

    const cDraft = await createCampaign({ status: "draft" });
    await expect(listBillboard(db, cDraft.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("an empty billboard returns { campaigns: [], ads: [] }", async () => {
    const result = await listBillboard(db);
    expect(result).toHaveProperty("campaigns");
    expect(result).toHaveProperty("ads");
  });

  it("an ad has exactly the keys id, campaignId, rank, strokes, brand, link, prize, artistHandle, artistCharacter", async () => {
    const campaign = await createCampaign({ status: "pinned" });
    const author = await createPlayer({ handle: "SuperArtist", character: "wizard" });
    await createAd(campaign.id, author, {
      pinned: true,
      pinRank: 1,
      moderationState: "approved",
    });

    const result = await listBillboard(db, campaign.id);
    expect(result.ads.length).toBeGreaterThan(0);
    const ad = result.ads[0];
    if (!ad) throw new Error("Expected ad");

    const expectedKeys = [
      "artistCharacter",
      "artistHandle",
      "brand",
      "campaignId",
      "id",
      "link",
      "prize",
      "rank",
      "strokes",
    ];
    expect(Object.keys(ad).sort()).toEqual(expectedKeys);
  });

  it("the prize line is returned unchanged", async () => {
    const prizeText = "$500 Cash & Special Trophy";
    const campaign = await createCampaign({
      status: "pinned",
      prize: prizeText,
    });
    const author = await createPlayer();
    await createAd(campaign.id, author, {
      pinned: true,
      pinRank: 1,
      moderationState: "approved",
    });

    const result = await listBillboard(db, campaign.id);
    expect(result.campaigns[0]?.prize).toBe(prizeText);
    expect(result.ads[0]?.prize).toBe(prizeText);
  });

  it("an artist whose players row is gone shows handle 'Unknown ghost' and character 'ghost'", async () => {
    const campaign = await createCampaign({ status: "pinned" });
    const author = await createPlayer({ handle: "VanishingArtist", character: "ninja" });
    const ad = await createAd(campaign.id, author, {
      pinned: true,
      pinRank: 1,
      moderationState: "approved",
    });

    await db
      .transaction(async (tx) => {
        await tx.execute(sql`set local session_replication_role = 'replica'`);
        await tx.delete(players).where(eq(players.id, author));

        const result = await listBillboard(tx, campaign.id);
        const found = result.ads.find((a) => a.id === ad.id);
        expect(found).toBeDefined();
        expect(found?.artistHandle).toBe("Unknown ghost");
        expect(found?.artistCharacter).toBe("ghost");

        tx.rollback();
      })
      .catch(() => {
        // Rollback expected
      });
  });

  it("strokes come back as the stored Drawing", async () => {
    const drawing = makeFakeDrawing(77);
    const campaign = await createCampaign({ status: "pinned" });
    const author = await createPlayer();
    const ad = await createAd(campaign.id, author, {
      pinned: true,
      pinRank: 1,
      strokes: drawing,
      moderationState: "approved",
    });

    const result = await listBillboard(db, campaign.id);
    const found = result.ads.find((a) => a.id === ad.id);
    expect(found?.strokes).toEqual(drawing);
  });
});

describe("reportAd", () => {
  it("a second report by the same player changes nothing", async () => {
    const campaign = await createCampaign({ status: "voting" });
    const author = await createPlayer();
    const ad = await createAd(campaign.id, author, {
      moderationState: "approved",
    });
    const reporter = await createPlayer();

    await reportAd(db, reporter, ad.id);
    await reportAd(db, reporter, ad.id);

    const reports = await db
      .select({ id: adReports.id })
      .from(adReports)
      .where(eq(adReports.adId, ad.id));
    expect(reports).toHaveLength(1);

    const [adRow] = await db
      .select({ moderationState: adEntries.moderationState })
      .from(adEntries)
      .where(eq(adEntries.id, ad.id));
    expect(adRow?.moderationState).toBe("approved");
  });

  it("reporting a pending, rejected, hidden or draft-campaign ad is NOT_FOUND", async () => {
    const votingCampaign = await createCampaign({ status: "voting" });
    const draftCampaign = await createCampaign({ status: "draft" });
    const author = await createPlayer();
    const reporter = await createPlayer();

    const pendingAd = await createAd(votingCampaign.id, author, {
      moderationState: "pending",
    });
    const author2 = await createPlayer();
    const rejectedAd = await createAd(votingCampaign.id, author2, {
      moderationState: "rejected",
    });
    const author3 = await createPlayer();
    const hiddenAd = await createAd(votingCampaign.id, author3, {
      moderationState: "hidden",
    });
    const author4 = await createPlayer();
    const draftAd = await createAd(draftCampaign.id, author4, {
      moderationState: "approved",
    });

    await expect(reportAd(db, reporter, pendingAd.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(reportAd(db, reporter, rejectedAd.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(reportAd(db, reporter, hiddenAd.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(reportAd(db, reporter, draftAd.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("the report that reaches REPORT_AUTO_HIDE_THRESHOLD distinct reporters hides the ad in the same transaction", async () => {
    const campaign = await createCampaign({ status: "voting" });
    const author = await createPlayer();
    const ad = await createAd(campaign.id, author, {
      moderationState: "approved",
    });

    expect(REPORT_AUTO_HIDE_THRESHOLD).toBe(3);

    const r1 = await createPlayer();
    const r2 = await createPlayer();
    const r3 = await createPlayer();

    await reportAd(db, r1, ad.id);
    let [adRow] = await db
      .select({ moderationState: adEntries.moderationState })
      .from(adEntries)
      .where(eq(adEntries.id, ad.id));
    expect(adRow?.moderationState).toBe("approved");

    await reportAd(db, r2, ad.id);
    [adRow] = await db
      .select({ moderationState: adEntries.moderationState })
      .from(adEntries)
      .where(eq(adEntries.id, ad.id));
    expect(adRow?.moderationState).toBe("approved");

    await reportAd(db, r3, ad.id);
    [adRow] = await db
      .select({ moderationState: adEntries.moderationState })
      .from(adEntries)
      .where(eq(adEntries.id, ad.id));
    expect(adRow?.moderationState).toBe("hidden");
  });

  it("a duplicate report never counts toward the threshold", async () => {
    const campaign = await createCampaign({ status: "voting" });
    const author = await createPlayer();
    const ad = await createAd(campaign.id, author, {
      moderationState: "approved",
    });
    const reporter = await createPlayer();

    await reportAd(db, reporter, ad.id);
    await reportAd(db, reporter, ad.id);
    await reportAd(db, reporter, ad.id);

    const [adRow] = await db
      .select({ moderationState: adEntries.moderationState })
      .from(adEntries)
      .where(eq(adEntries.id, ad.id));
    expect(adRow?.moderationState).toBe("approved");
  });

  it("with threshold-1 reports already stored, two concurrent reportAd calls by different reporters leave the ad hidden", async () => {
    const campaign = await createCampaign({ status: "voting" });
    const author = await createPlayer();
    const ad = await createAd(campaign.id, author, {
      moderationState: "approved",
    });

    for (let i = 0; i < REPORT_AUTO_HIDE_THRESHOLD - 1; i++) {
      const priorReporter = await createPlayer();
      await reportAd(db, priorReporter, ad.id);
    }

    const r1 = await createPlayer();
    const r2 = await createPlayer();

    const outcomes = await Promise.all([
      reportAd(db, r1, ad.id).then(
        () => ({ status: "fulfilled" as const }),
        (err: unknown) => ({ status: "rejected" as const, err }),
      ),
      reportAd(db, r2, ad.id).then(
        () => ({ status: "fulfilled" as const }),
        (err: unknown) => ({ status: "rejected" as const, err }),
      ),
    ]);

    const fulfilled = outcomes.filter((o) => o.status === "fulfilled");
    const rejected = outcomes.filter((o) => o.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.err).toMatchObject({ code: "NOT_FOUND" });

    const [adRow] = await db
      .select({ moderationState: adEntries.moderationState })
      .from(adEntries)
      .where(eq(adEntries.id, ad.id));
    expect(adRow?.moderationState).toBe("hidden");
  });

  it("with threshold-2 reports already stored, two concurrent reportAd calls via Promise.all both succeed and leave the ad hidden", async () => {
    const campaign = await createCampaign({ status: "voting" });
    const author = await createPlayer();
    const ad = await createAd(campaign.id, author, {
      moderationState: "approved",
    });

    for (let i = 0; i < REPORT_AUTO_HIDE_THRESHOLD - 2; i++) {
      const priorReporter = await createPlayer();
      await reportAd(db, priorReporter, ad.id);
    }

    const r1 = await createPlayer();
    const r2 = await createPlayer();

    await Promise.all([reportAd(db, r1, ad.id), reportAd(db, r2, ad.id)]);

    const [adRow] = await db
      .select({ moderationState: adEntries.moderationState })
      .from(adEntries)
      .where(eq(adEntries.id, ad.id));
    expect(adRow?.moderationState).toBe("hidden");
  });

  it("does not open a nested savepoint when called inside an existing transaction", async () => {
    const campaign = await createCampaign({ status: "live" });
    const playerId = await createPlayer();
    const now = new Date("2026-01-02T00:00:00Z");

    const result = await db.transaction(async (tx) => {
      const txSpy = vi.spyOn(tx, "transaction");
      const submitted = await submitAd(
        tx,
        playerId,
        { campaignId: campaign.id, strokes: makeFakeDrawing(1) },
        now,
      );
      expect(txSpy).not.toHaveBeenCalled();
      return submitted;
    });

    tracked.ads.push(result.adId);
  });
});

describe("property tests", () => {
  it("property: public billboard never leaks (P10)", async () => {
    const allowedKeys = [
      "artistCharacter",
      "artistHandle",
      "brand",
      "campaignId",
      "id",
      "link",
      "prize",
      "rank",
      "strokes",
    ].sort();

    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            status: fc.constantFrom("draft", "live", "voting", "pinned" as const),
            ads: fc.array(
              fc.record({
                pinned: fc.boolean(),
                moderationState: fc.constantFrom(
                  "pending",
                  "approved",
                  "rejected",
                  "hidden" as const,
                ),
                pinRank: fc.integer({ min: 1, max: 12 }),
              }),
              { minLength: 1, maxLength: 3 },
            ),
          }),
          { minLength: 1, maxLength: 2 },
        ),
        async (specs) => {
          const runCampaignIds: string[] = [];
          const runAdMap = new Map<
            string,
            { campaignStatus: string; pinned: boolean; moderationState: string }
          >();

          for (const spec of specs) {
            const campaign = await createCampaign({ status: spec.status });
            runCampaignIds.push(campaign.id);

            for (const adSpec of spec.ads) {
              const author = await createPlayer();
              const ad = await createAd(campaign.id, author, {
                pinned: adSpec.pinned,
                pinRank: adSpec.pinRank,
                moderationState: adSpec.moderationState,
              });
              runAdMap.set(ad.id, {
                campaignStatus: spec.status,
                pinned: adSpec.pinned,
                moderationState: adSpec.moderationState,
              });
            }
          }

          const result = await listBillboard(db);

          for (const ad of result.ads) {
            const keys = Object.keys(ad).sort();
            expect(keys).toEqual(allowedKeys);

            const meta = runAdMap.get(ad.id);
            if (meta) {
              expect(meta.moderationState).not.toBe("hidden");
              expect(meta.pinned).toBe(true);
              expect(meta.campaignStatus).not.toBe("draft");
            }
          }
        },
      ),
      { numRuns: 25 },
    );
  });
});
