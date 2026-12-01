import { randomUUID } from "node:crypto";
import { DAILY_POINTS_CAP } from "@repo/shared/contract";
import { eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { balanceOf, earnPlayPoints, earnPoints } from "~/features/points";
import { db } from "~/server/db";
import { adEntries, adReports, campaigns, players, pointsLedger } from "~/server/db/schema";
import { approveAd, hideAd, rejectAd, reviewReports } from "./admin";
import { listBillboard } from "./ads";

const tracked = {
  players: [] as string[],
  campaigns: [] as string[],
  ads: [] as string[],
};

afterEach(async () => {
  if (tracked.ads.length > 0) {
    await db.delete(adReports).where(inArray(adReports.adId, tracked.ads));
    await db.delete(adEntries).where(inArray(adEntries.id, tracked.ads));
    tracked.ads = [];
  }
  if (tracked.campaigns.length > 0) {
    await db.delete(adEntries).where(inArray(adEntries.campaignId, tracked.campaigns));
    await db.delete(campaigns).where(inArray(campaigns.id, tracked.campaigns));
    tracked.campaigns = [];
  }
  if (tracked.players.length > 0) {
    await db.delete(adReports).where(inArray(adReports.reporterId, tracked.players));
    await db.delete(adEntries).where(inArray(adEntries.playerId, tracked.players));
    await db.delete(players).where(inArray(players.id, tracked.players));
    tracked.players = [];
  }
});

const createPlayer = async () => {
  const id = randomUUID();
  tracked.players.push(id);
  await db.insert(players).values({
    id,
    handle: `player-${id.slice(0, 8)}`,
    character: "ghost",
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
      status: "voting",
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
      moderationState: "pending",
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

const createReport = async (adId: string, reporterId: string, createdAt?: Date) => {
  await db.insert(adReports).values({
    adId,
    reporterId,
    ...(createdAt ? { createdAt } : {}),
  });
};

describe("approveAd", () => {
  it("approveAd moves pending to approved and awards 50 with reason ad_approved and the ad id as ref key", async () => {
    const campaign = await createCampaign();
    const author = await createPlayer();
    const ad = await createAd(campaign.id, author, { moderationState: "pending" });

    await approveAd(db, ad.id);

    const [updated] = await db
      .select({ moderationState: adEntries.moderationState })
      .from(adEntries)
      .where(eq(adEntries.id, ad.id));
    expect(updated?.moderationState).toBe("approved");

    expect(await balanceOf(db, author)).toBe(50);

    const ledgerRows = await db
      .select({
        playerId: pointsLedger.playerId,
        delta: pointsLedger.delta,
        reason: pointsLedger.reason,
        refKey: pointsLedger.refKey,
      })
      .from(pointsLedger)
      .where(eq(pointsLedger.playerId, author));

    expect(ledgerRows).toEqual([
      {
        playerId: author,
        delta: 50,
        reason: "ad_approved",
        refKey: ad.id,
      },
    ]);
  });

  it("approveAd credits only what is left of DAILY_POINTS_CAP", async () => {
    const campaign = await createCampaign();
    const author = await createPlayer();
    const ad = await createAd(campaign.id, author, { moderationState: "pending" });
    await db.transaction(async (tx) => {
      await earnPlayPoints(tx, { playerId: author, source: "daily", amount: 490 });
      await earnPlayPoints(tx, { playerId: author, source: "daily", amount: 490 });
    });

    await approveAd(db, ad.id);

    expect(await balanceOf(db, author)).toBe(DAILY_POINTS_CAP);
  });

  it("approveAd twice: the second is CONFLICT and the ledger has one row", async () => {
    const campaign = await createCampaign();
    const author = await createPlayer();
    const ad = await createAd(campaign.id, author, { moderationState: "pending" });

    await approveAd(db, ad.id);
    await expect(approveAd(db, ad.id)).rejects.toMatchObject({ code: "CONFLICT" });

    const ledgerRows = await db
      .select({ id: pointsLedger.id })
      .from(pointsLedger)
      .where(eq(pointsLedger.playerId, author));
    expect(ledgerRows).toHaveLength(1);
  });

  it("approveAd on rejected or hidden is CONFLICT", async () => {
    const campaign = await createCampaign();
    const a1 = await createPlayer();
    const a2 = await createPlayer();
    const rejectedAd = await createAd(campaign.id, a1, { moderationState: "rejected" });
    const hiddenAd = await createAd(campaign.id, a2, { moderationState: "hidden" });

    await expect(approveAd(db, rejectedAd.id)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(approveAd(db, hiddenAd.id)).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("rejectAd", () => {
  it("rejectAd moves pending to rejected and awards nothing; from any other state is CONFLICT", async () => {
    const campaign = await createCampaign();
    const aPending = await createPlayer();
    const pendingAd = await createAd(campaign.id, aPending, { moderationState: "pending" });

    await rejectAd(db, pendingAd.id);

    const [updated] = await db
      .select({ moderationState: adEntries.moderationState })
      .from(adEntries)
      .where(eq(adEntries.id, pendingAd.id));
    expect(updated?.moderationState).toBe("rejected");
    expect(await balanceOf(db, aPending)).toBe(0);

    for (const state of ["approved", "rejected", "hidden"] as const) {
      const author = await createPlayer();
      const ad = await createAd(campaign.id, author, { moderationState: state });
      await expect(rejectAd(db, ad.id)).rejects.toMatchObject({ code: "CONFLICT" });
    }
  });
});

describe("not found handling", () => {
  it("an unknown ad id is NOT_FOUND for approve, reject and hide", async () => {
    const unknownId = randomUUID();

    await expect(approveAd(db, unknownId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(rejectAd(db, unknownId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(hideAd(db, unknownId)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("hideAd", () => {
  it("hideAd works from every state and twice without error", async () => {
    const campaign = await createCampaign();

    for (const state of ["pending", "approved", "rejected", "hidden"] as const) {
      const author = await createPlayer();
      const ad = await createAd(campaign.id, author, { moderationState: state });

      await hideAd(db, ad.id);
      await hideAd(db, ad.id);

      const [updated] = await db
        .select({ moderationState: adEntries.moderationState })
        .from(adEntries)
        .where(eq(adEntries.id, ad.id));
      expect(updated?.moderationState).toBe("hidden");
    }
  });

  it("hiding a pinned ad removes it from listBillboard, promotes no other ad and keeps the points", async () => {
    const campaign = await createCampaign({ status: "pinned", slots: 1 });
    const winner = await createPlayer();
    const runnerUp = await createPlayer();

    const pinnedAd = await createAd(campaign.id, winner, {
      moderationState: "approved",
      pinned: true,
      pinRank: 1,
      elo: 1100,
    });
    const otherAd = await createAd(campaign.id, runnerUp, {
      moderationState: "approved",
      pinned: false,
      elo: 1000,
    });

    await db.transaction(async (tx) => {
      await earnPoints(tx, {
        playerId: winner,
        amount: 500,
        reason: "ad_place",
        refKey: pinnedAd.id,
      });
    });

    await hideAd(db, pinnedAd.id);

    const billboard = await listBillboard(db, campaign.id);
    expect(billboard.ads).toEqual([]);

    const [otherRow] = await db
      .select({ pinned: adEntries.pinned, pinRank: adEntries.pinRank })
      .from(adEntries)
      .where(eq(adEntries.id, otherAd.id));
    expect(otherRow?.pinned).toBe(false);
    expect(otherRow?.pinRank).toBeNull();

    expect(await balanceOf(db, winner)).toBe(500);
  });
});

describe("reviewReports", () => {
  it("reviewReports lists reported ads most reported first with count, state and strokes", async () => {
    const campaign = await createCampaign();
    const a1 = await createPlayer();
    const a2 = await createPlayer();
    const a3 = await createPlayer();
    const r1 = await createPlayer();
    const r2 = await createPlayer();
    const r3 = await createPlayer();

    const strokes1 = makeFakeDrawing(11);
    const strokes2 = makeFakeDrawing(22);
    const strokes3 = makeFakeDrawing(33);

    const ad1 = await createAd(campaign.id, a1, {
      moderationState: "approved",
      strokes: strokes1,
    });
    const ad2 = await createAd(campaign.id, a2, {
      moderationState: "hidden",
      strokes: strokes2,
    });
    const ad3 = await createAd(campaign.id, a3, {
      moderationState: "approved",
      strokes: strokes3,
    });

    await createReport(ad1.id, r1, new Date("2026-01-02T00:00:00Z"));
    await createReport(ad2.id, r1, new Date("2026-01-03T00:00:00Z"));
    await createReport(ad2.id, r2, new Date("2026-01-03T01:00:00Z"));
    await createReport(ad2.id, r3, new Date("2026-01-03T02:00:00Z"));
    await createReport(ad3.id, r1, new Date("2026-01-01T00:00:00Z"));

    const results = await reviewReports(db);
    const ours = results.filter((r) => [ad1.id, ad2.id, ad3.id].includes(r.adId));

    expect(ours).toEqual([
      { adId: ad2.id, reports: 3, state: "hidden", strokes: strokes2 },
      { adId: ad3.id, reports: 1, state: "approved", strokes: strokes3 },
      { adId: ad1.id, reports: 1, state: "approved", strokes: strokes1 },
    ]);
  });

  it("reviewReports also lists a pending ad with no report, count 0, after the reported ones", async () => {
    const campaign = await createCampaign();
    const aReported = await createPlayer();
    const aPendingOld = await createPlayer();
    const aPendingNew = await createPlayer();
    const reporter = await createPlayer();

    const reportedStrokes = makeFakeDrawing(41);
    const pendingOldStrokes = makeFakeDrawing(42);
    const pendingNewStrokes = makeFakeDrawing(43);

    const reportedAd = await createAd(campaign.id, aReported, {
      moderationState: "approved",
      strokes: reportedStrokes,
      createdAt: new Date("2026-01-05T00:00:00Z"),
    });
    const pendingOld = await createAd(campaign.id, aPendingOld, {
      moderationState: "pending",
      strokes: pendingOldStrokes,
      createdAt: new Date("2026-01-01T00:00:00Z"),
    });
    const pendingNew = await createAd(campaign.id, aPendingNew, {
      moderationState: "pending",
      strokes: pendingNewStrokes,
      createdAt: new Date("2026-01-02T00:00:00Z"),
    });

    await createReport(reportedAd.id, reporter, new Date("2026-01-06T00:00:00Z"));

    const results = await reviewReports(db);
    const ours = results.filter((r) =>
      [reportedAd.id, pendingOld.id, pendingNew.id].includes(r.adId),
    );

    expect(ours).toEqual([
      { adId: reportedAd.id, reports: 1, state: "approved", strokes: reportedStrokes },
      { adId: pendingOld.id, reports: 0, state: "pending", strokes: pendingOldStrokes },
      { adId: pendingNew.id, reports: 0, state: "pending", strokes: pendingNewStrokes },
    ]);
  });

  it("reviewReports omits an approved, rejected or hidden ad with no report", async () => {
    const campaign = await createCampaign();
    const a1 = await createPlayer();
    const a2 = await createPlayer();
    const a3 = await createPlayer();

    const approvedAd = await createAd(campaign.id, a1, { moderationState: "approved" });
    const rejectedAd = await createAd(campaign.id, a2, { moderationState: "rejected" });
    const hiddenAd = await createAd(campaign.id, a3, { moderationState: "hidden" });

    const results = await reviewReports(db);
    const ids = results.map((r) => r.adId);

    expect(ids).not.toContain(approvedAd.id);
    expect(ids).not.toContain(rejectedAd.id);
    expect(ids).not.toContain(hiddenAd.id);
  });
});
