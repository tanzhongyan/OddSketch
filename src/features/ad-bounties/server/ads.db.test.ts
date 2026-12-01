import { randomUUID } from "node:crypto";
import { DAILY_POINTS_CAP } from "@repo/shared/contract";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { balanceOf, earnPlayPoints } from "~/features/points";
import { appCodeOf } from "~/server/api/app-error";
import { db } from "~/server/db";
import { adEntries, adReports, pointsLedger } from "~/server/db/schema";
import { requestRows } from "../testing/db-fixtures";
import { approveAd } from "./admin";
import { reportAd, submitAd } from "./ads";
import { moderateAd, REPORT_AUTO_HIDE_THRESHOLD } from "./moderation";

vi.mock("./moderation", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./moderation")>();
  return { ...actual, moderateAd: vi.fn(async () => "pending" as const) };
});

const rows = requestRows();
afterEach(async () => {
  vi.mocked(moderateAd).mockReset();
  vi.mocked(moderateAd).mockResolvedValue("pending");
  await rows.cleanup();
});

const DAY_MS = 86_400_000;
const NOW = new Date("2026-01-05T00:00:00Z");
const drawWindow = {
  startsAt: new Date("2026-01-01T00:00:00Z"),
  endsAt: new Date("2026-01-10T00:00:00Z"),
};
const liveRequest = (extra: Parameters<typeof rows.campaign>[0] = {}) =>
  rows.campaign({
    status: "live",
    ...drawWindow,
    votingEndsAt: new Date(drawWindow.endsAt.getTime() + 2 * DAY_MS),
    ...extra,
  });

const ledgerOf = (playerId: string) =>
  db
    .select({ delta: pointsLedger.delta, reason: pointsLedger.reason, refKey: pointsLedger.refKey })
    .from(pointsLedger)
    .where(eq(pointsLedger.playerId, playerId));

const stateOf = async (adId: string) => {
  const [row] = await db
    .select({ moderationState: adEntries.moderationState })
    .from(adEntries)
    .where(eq(adEntries.id, adId));
  return row?.moderationState;
};

describe("submitAd", () => {
  it("stores one unpinned entry at the start rating for the session player", async () => {
    const campaign = await liveRequest();
    const playerId = await rows.player();

    const result = await submitAd(
      db,
      playerId,
      { campaignId: campaign.id, strokes: makeFakeDrawing(10) },
      NOW,
    );

    expect(Object.keys(result).sort()).toEqual(["adId", "moderationState"]);
    expect(result.moderationState).toBe("pending");
    const [stored] = await db.select().from(adEntries).where(eq(adEntries.id, result.adId));
    expect(stored).toMatchObject({
      campaignId: campaign.id,
      playerId,
      pinned: false,
      pinRank: null,
      place: null,
      moderationState: "pending",
      mu: 25,
      sigma: 25 / 3,
    });
  });

  it.each([
    ["after the draw end while still live", "live", new Date("2026-01-10T00:00:00Z")],
    ["before the draw start", "live", new Date("2025-12-31T23:59:59Z")],
    ["in draft", "draft", NOW],
    ["in voting", "voting", NOW],
    ["in pinned", "pinned", NOW],
  ] as const)("refuses %s with request_not_open and stores nothing", async (_name, status, at) => {
    const campaign = await liveRequest({ status });
    const playerId = await rows.player();

    const error = await submitAd(
      db,
      playerId,
      { campaignId: campaign.id, strokes: makeFakeDrawing(1) },
      at,
    ).catch((e: unknown) => e);

    expect(appCodeOf(error)).toBe("request_not_open");
    expect(error).toMatchObject({ code: "CONFLICT" });
    expect(moderateAd).not.toHaveBeenCalled();
    const stored = await db
      .select({ id: adEntries.id })
      .from(adEntries)
      .where(eq(adEntries.campaignId, campaign.id));
    expect(stored).toEqual([]);
  });

  it("is NOT_FOUND for an unknown Request", async () => {
    const playerId = await rows.player();
    await expect(
      submitAd(db, playerId, { campaignId: randomUUID(), strokes: makeFakeDrawing(1) }, NOW),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("answers a second entry by the same player with CONFLICT", async () => {
    const campaign = await liveRequest();
    const playerId = await rows.player();
    await submitAd(db, playerId, { campaignId: campaign.id, strokes: makeFakeDrawing(1) }, NOW);

    await expect(
      submitAd(db, playerId, { campaignId: campaign.id, strokes: makeFakeDrawing(2) }, NOW),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("stores one row for two simultaneous submissions", async () => {
    const campaign = await liveRequest();
    const playerId = await rows.player();

    const results = await Promise.allSettled([
      submitAd(db, playerId, { campaignId: campaign.id, strokes: makeFakeDrawing(1) }, NOW),
      submitAd(db, playerId, { campaignId: campaign.id, strokes: makeFakeDrawing(2) }, NOW),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const stored = await db
      .select({ id: adEntries.id })
      .from(adEntries)
      .where(eq(adEntries.campaignId, campaign.id));
    expect(stored).toHaveLength(1);
  });

  it("pays the Request's entry points once with ad_approved when moderation approves", async () => {
    const campaign = await liveRequest({ entryPoints: 80 });
    const playerId = await rows.player();
    vi.mocked(moderateAd).mockResolvedValueOnce("approved");

    const result = await submitAd(
      db,
      playerId,
      { campaignId: campaign.id, strokes: makeFakeDrawing(1) },
      NOW,
    );

    expect(result.moderationState).toBe("approved");
    expect(await ledgerOf(playerId)).toEqual([
      { delta: 80, reason: "ad_approved", refKey: result.adId },
    ]);
  });

  it("pays nothing when the Request's entry points are 0", async () => {
    const campaign = await liveRequest({ entryPoints: 0 });
    const playerId = await rows.player();
    vi.mocked(moderateAd).mockResolvedValueOnce("approved");

    await submitAd(db, playerId, { campaignId: campaign.id, strokes: makeFakeDrawing(1) }, NOW);

    expect(await ledgerOf(playerId)).toEqual([]);
  });

  it("stores a rejected drawing and pays nothing", async () => {
    const campaign = await liveRequest();
    const playerId = await rows.player();
    vi.mocked(moderateAd).mockResolvedValueOnce("rejected");

    const result = await submitAd(
      db,
      playerId,
      { campaignId: campaign.id, strokes: makeFakeDrawing(1) },
      NOW,
    );

    expect(await stateOf(result.adId)).toBe("rejected");
    expect(await balanceOf(db, playerId)).toBe(0);
  });

  it("credits nothing once the player has reached DAILY_POINTS_CAP", async () => {
    const campaign = await liveRequest();
    const playerId = await rows.player();
    await db.transaction((tx) =>
      earnPlayPoints(tx, { playerId, source: "daily", amount: DAILY_POINTS_CAP }),
    );
    vi.mocked(moderateAd).mockResolvedValueOnce("approved");

    await submitAd(db, playerId, { campaignId: campaign.id, strokes: makeFakeDrawing(1) }, NOW);

    expect(await balanceOf(db, playerId)).toBe(DAILY_POINTS_CAP);
  });

  it("opens no nested savepoint inside an existing transaction", async () => {
    const campaign = await liveRequest();
    const playerId = await rows.player();

    await db.transaction(async (tx) => {
      const spy = vi.spyOn(tx, "transaction");
      await submitAd(tx, playerId, { campaignId: campaign.id, strokes: makeFakeDrawing(1) }, NOW);
      expect(spy).not.toHaveBeenCalled();
    });
  });
});

describe("approveAd entry points", () => {
  it("pays the Request's entry points on the first approval only", async () => {
    const campaign = await liveRequest({ entryPoints: 120 });
    const author = await rows.player();
    const ad = await rows.ad(campaign.id, author, { moderationState: "pending" });

    await approveAd(db, ad.id);
    await expect(approveAd(db, ad.id)).rejects.toMatchObject({ code: "CONFLICT" });

    expect(await stateOf(ad.id)).toBe("approved");
    expect(await ledgerOf(author)).toEqual([{ delta: 120, reason: "ad_approved", refKey: ad.id }]);
  });

  it("pays nothing at 0 entry points", async () => {
    const campaign = await liveRequest({ entryPoints: 0 });
    const author = await rows.player();
    const ad = await rows.ad(campaign.id, author, { moderationState: "pending" });

    await approveAd(db, ad.id);

    expect(await stateOf(ad.id)).toBe("approved");
    expect(await ledgerOf(author)).toEqual([]);
  });
});

describe("reportAd", () => {
  it("keeps one report per reporter and drawing", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const ad = await rows.ad(campaign.id);
    const reporter = await rows.player();

    await reportAd(db, reporter, ad.id);
    await reportAd(db, reporter, ad.id);
    await reportAd(db, reporter, ad.id);

    const reports = await db.select().from(adReports).where(eq(adReports.adId, ad.id));
    expect(reports).toHaveLength(1);
    expect(await stateOf(ad.id)).toBe("approved");
  });

  it("is NOT_FOUND for a pending, rejected, hidden or draft-Request drawing", async () => {
    const voting = await rows.campaign({ status: "voting" });
    const draft = await rows.campaign({ status: "draft" });
    const reporter = await rows.player();
    const targets = [
      await rows.ad(voting.id, undefined, { moderationState: "pending" }),
      await rows.ad(voting.id, undefined, { moderationState: "rejected" }),
      await rows.ad(voting.id, undefined, { moderationState: "hidden" }),
      await rows.ad(draft.id),
    ];

    for (const target of targets) {
      await expect(reportAd(db, reporter, target.id)).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
    }
  });

  it("hides the drawing on the report that reaches REPORT_AUTO_HIDE_THRESHOLD", async () => {
    expect(REPORT_AUTO_HIDE_THRESHOLD).toBe(3);
    const campaign = await rows.campaign({ status: "voting" });
    const ad = await rows.ad(campaign.id);

    for (let i = 1; i < REPORT_AUTO_HIDE_THRESHOLD; i += 1) {
      await reportAd(db, await rows.player(), ad.id);
      expect(await stateOf(ad.id)).toBe("approved");
    }
    await reportAd(db, await rows.player(), ad.id);
    expect(await stateOf(ad.id)).toBe("hidden");
  });

  it("leaves the drawing hidden when two reports race past the threshold", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const ad = await rows.ad(campaign.id);
    for (let i = 0; i < REPORT_AUTO_HIDE_THRESHOLD - 1; i += 1) {
      await reportAd(db, await rows.player(), ad.id);
    }

    const outcomes = await Promise.allSettled([
      reportAd(db, await rows.player(), ad.id),
      reportAd(db, await rows.player(), ad.id),
    ]);

    expect(outcomes.filter((o) => o.status === "fulfilled")).toHaveLength(1);
    expect(await stateOf(ad.id)).toBe("hidden");
  });
});
