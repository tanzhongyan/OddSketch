import { randomUUID } from "node:crypto";
import { DAILY_POINTS_CAP } from "@repo/shared/contract";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { balanceOf, earnPlayPoints, earnPoints } from "~/features/points";
import { db } from "~/server/db";
import { adEntries, adReports, pointsLedger } from "~/server/db/schema";
import { requestRows } from "../testing/db-fixtures";
import { approveAd, hideAd, rejectAd, restoreAd, reviewReports } from "./admin";
import { listBillboard } from "./ads";

const rows = requestRows();

afterEach(async () => {
  await rows.cleanup();
});

const createReport = async (adId: string, reporterId: string, createdAt?: Date) => {
  await db.insert(adReports).values({
    adId,
    reporterId,
    ...(createdAt ? { createdAt } : {}),
  });
};

describe("approveAd", () => {
  it("approveAd moves pending to approved and awards 50 with reason ad_approved and the ad id as ref key", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const author = await rows.player();
    const ad = await rows.ad(campaign.id, author, { moderationState: "pending" });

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
    const campaign = await rows.campaign({ status: "voting" });
    const author = await rows.player();
    const ad = await rows.ad(campaign.id, author, { moderationState: "pending" });
    await db.transaction(async (tx) => {
      await earnPlayPoints(tx, { playerId: author, source: "daily", amount: 490 });
      await earnPlayPoints(tx, { playerId: author, source: "daily", amount: 490 });
    });

    await approveAd(db, ad.id);

    expect(await balanceOf(db, author)).toBe(DAILY_POINTS_CAP);
  });

  it("approveAd twice: the second is CONFLICT and the ledger has one row", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const author = await rows.player();
    const ad = await rows.ad(campaign.id, author, { moderationState: "pending" });

    await approveAd(db, ad.id);
    await expect(approveAd(db, ad.id)).rejects.toMatchObject({ code: "CONFLICT" });

    const ledgerRows = await db
      .select({ id: pointsLedger.id })
      .from(pointsLedger)
      .where(eq(pointsLedger.playerId, author));
    expect(ledgerRows).toHaveLength(1);
  });

  it("approveAd on rejected or hidden is CONFLICT", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const rejectedAd = await rows.ad(campaign.id, undefined, { moderationState: "rejected" });
    const hiddenAd = await rows.ad(campaign.id, undefined, { moderationState: "hidden" });

    await expect(approveAd(db, rejectedAd.id)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(approveAd(db, hiddenAd.id)).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("rejectAd", () => {
  it("rejectAd moves pending to rejected and awards nothing; from any other state is CONFLICT", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const aPending = await rows.player();
    const pendingAd = await rows.ad(campaign.id, aPending, { moderationState: "pending" });

    await rejectAd(db, pendingAd.id);

    const [updated] = await db
      .select({ moderationState: adEntries.moderationState })
      .from(adEntries)
      .where(eq(adEntries.id, pendingAd.id));
    expect(updated?.moderationState).toBe("rejected");
    expect(await balanceOf(db, aPending)).toBe(0);

    for (const state of ["approved", "rejected", "hidden"] as const) {
      const ad = await rows.ad(campaign.id, undefined, { moderationState: state });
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
    const campaign = await rows.campaign({ status: "voting" });

    for (const state of ["pending", "approved", "rejected", "hidden"] as const) {
      const ad = await rows.ad(campaign.id, undefined, { moderationState: state });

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
    const campaign = await rows.campaign({ status: "pinned", slots: 1 });
    const winner = await rows.player();
    const runnerUp = await rows.player();

    const pinnedAd = await rows.ad(campaign.id, winner, {
      moderationState: "approved",
      pinned: true,
      pinRank: 1,
      place: 1,
    });
    const otherAd = await rows.ad(campaign.id, runnerUp, {
      moderationState: "approved",
      pinned: false,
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
    expect(billboard.pinned).toEqual([]);

    const [otherRow] = await db
      .select({ pinned: adEntries.pinned, pinRank: adEntries.pinRank })
      .from(adEntries)
      .where(eq(adEntries.id, otherAd.id));
    expect(otherRow?.pinned).toBe(false);
    expect(otherRow?.pinRank).toBeNull();

    expect(await balanceOf(db, winner)).toBe(500);
  });
});

describe("restoreAd", () => {
  it("moves a hidden ad back to approved and refuses non-hidden or unknown ads", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const author = await rows.player();
    const hiddenAd = await rows.ad(campaign.id, author, { moderationState: "hidden" });
    const pendingAd = await rows.ad(campaign.id, undefined, { moderationState: "pending" });

    await restoreAd(db, hiddenAd.id);
    const [updated] = await db
      .select({ moderationState: adEntries.moderationState })
      .from(adEntries)
      .where(eq(adEntries.id, hiddenAd.id));
    expect(updated?.moderationState).toBe("approved");

    await expect(restoreAd(db, pendingAd.id)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(restoreAd(db, randomUUID())).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("does not double-credit ad_approved points when restoring an entry transferred from another player", async () => {
    const campaign = await rows.campaign({ status: "voting", entryPoints: 50 });
    const guest = await rows.player();
    const linked = await rows.player();
    const ad = await rows.ad(campaign.id, guest, { moderationState: "pending" });

    await approveAd(db, ad.id);
    expect(await balanceOf(db, guest)).toBe(50);

    // Simulate mergeGuest transferring ownership of the approved ad_entry to the linked account
    await db.update(adEntries).set({ playerId: linked }).where(eq(adEntries.id, ad.id));

    await hideAd(db, ad.id);
    await restoreAd(db, ad.id);

    expect(await balanceOf(db, linked)).toBe(0);
    const ledger = await db
      .select({ id: pointsLedger.id })
      .from(pointsLedger)
      .where(eq(pointsLedger.refKey, ad.id));
    expect(ledger).toHaveLength(1);
  });
});

describe("reviewReports", () => {
  it("reviewReports lists reported ads most reported first with campaignId, latestReportAt, count, state and strokes", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const r1 = await rows.player();
    const r2 = await rows.player();
    const r3 = await rows.player();

    const strokes1 = makeFakeDrawing(11);
    const strokes2 = makeFakeDrawing(22);
    const strokes3 = makeFakeDrawing(33);

    const ad1 = await rows.ad(campaign.id, undefined, {
      moderationState: "approved",
      strokes: strokes1,
    });
    const ad2 = await rows.ad(campaign.id, undefined, {
      moderationState: "hidden",
      strokes: strokes2,
    });
    const ad3 = await rows.ad(campaign.id, undefined, {
      moderationState: "approved",
      strokes: strokes3,
    });

    await createReport(ad1.id, r1, new Date("2026-01-02T00:00:00Z"));
    await createReport(ad2.id, r1, new Date("2026-01-03T00:00:00Z"));
    await createReport(ad2.id, r2, new Date("2026-01-03T01:00:00Z"));
    await createReport(ad2.id, r3, new Date("2026-01-03T02:00:00Z"));
    await createReport(ad3.id, r1, new Date("2026-01-01T00:00:00Z"));

    const page = await reviewReports(db);
    const ours = page.items.filter((r) => [ad1.id, ad2.id, ad3.id].includes(r.adId));

    expect(ours).toEqual([
      {
        adId: ad2.id,
        campaignId: campaign.id,
        reports: 3,
        latestReportAt: "2026-01-03T02:00:00.000Z",
        state: "hidden",
        strokes: strokes2,
      },
      {
        adId: ad3.id,
        campaignId: campaign.id,
        reports: 1,
        latestReportAt: "2026-01-01T00:00:00.000Z",
        state: "approved",
        strokes: strokes3,
      },
      {
        adId: ad1.id,
        campaignId: campaign.id,
        reports: 1,
        latestReportAt: "2026-01-02T00:00:00.000Z",
        state: "approved",
        strokes: strokes1,
      },
    ]);
  });

  it("reviewReports also lists a pending ad with no report, count 0, after the reported ones", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const reporter = await rows.player();

    const reportedStrokes = makeFakeDrawing(41);
    const pendingOldStrokes = makeFakeDrawing(42);
    const pendingNewStrokes = makeFakeDrawing(43);

    const reportedAd = await rows.ad(campaign.id, undefined, {
      moderationState: "approved",
      strokes: reportedStrokes,
      createdAt: new Date("2026-01-05T00:00:00Z"),
    });
    const pendingOld = await rows.ad(campaign.id, undefined, {
      moderationState: "pending",
      strokes: pendingOldStrokes,
      createdAt: new Date("2026-01-01T00:00:00Z"),
    });
    const pendingNew = await rows.ad(campaign.id, undefined, {
      moderationState: "pending",
      strokes: pendingNewStrokes,
      createdAt: new Date("2026-01-02T00:00:00Z"),
    });

    await createReport(reportedAd.id, reporter, new Date("2026-01-06T00:00:00Z"));

    const page = await reviewReports(db);
    const ours = page.items.filter((r) =>
      [reportedAd.id, pendingOld.id, pendingNew.id].includes(r.adId),
    );

    expect(ours).toEqual([
      {
        adId: reportedAd.id,
        campaignId: campaign.id,
        reports: 1,
        latestReportAt: "2026-01-06T00:00:00.000Z",
        state: "approved",
        strokes: reportedStrokes,
      },
      {
        adId: pendingOld.id,
        campaignId: campaign.id,
        reports: 0,
        latestReportAt: null,
        state: "pending",
        strokes: pendingOldStrokes,
      },
      {
        adId: pendingNew.id,
        campaignId: campaign.id,
        reports: 0,
        latestReportAt: null,
        state: "pending",
        strokes: pendingNewStrokes,
      },
    ]);
  });

  it("reviewReports omits an approved, rejected or hidden ad with no report", async () => {
    const campaign = await rows.campaign({ status: "voting" });

    const approvedAd = await rows.ad(campaign.id, undefined, { moderationState: "approved" });
    const rejectedAd = await rows.ad(campaign.id, undefined, { moderationState: "rejected" });
    const hiddenAd = await rows.ad(campaign.id, undefined, { moderationState: "hidden" });

    const page = await reviewReports(db);
    const ids = page.items.map((r) => r.adId);

    expect(ids).not.toContain(approvedAd.id);
    expect(ids).not.toContain(rejectedAd.id);
    expect(ids).not.toContain(hiddenAd.id);
  });
});
