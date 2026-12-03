import { randomUUID } from "node:crypto";
import { adsListOutputSchema, DAILY_POINTS_CAP } from "@repo/shared/contract";
import { eq } from "drizzle-orm";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { balanceOf, earnPlayPoints } from "~/features/points";
import { appCodeOf } from "~/server/api/app-error";
import { db } from "~/server/db";
import { adEntries, adReports, campaigns, pointsLedger } from "~/server/db/schema";
import { requestRows } from "../testing/db-fixtures";
import { pngHeader } from "../testing/image-headers";
import { approveAd } from "./admin";
import { listBillboard, reportAd, submitAd } from "./ads";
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

  it("refuses with request_not_open and pays nothing if the Request closes while moderation runs", async () => {
    const campaign = await liveRequest({ entryPoints: 80 });
    const playerId = await rows.player();
    vi.mocked(moderateAd).mockImplementationOnce(async () => {
      await db.update(campaigns).set({ status: "voting" }).where(eq(campaigns.id, campaign.id));
      return "approved";
    });

    const error = await submitAd(
      db,
      playerId,
      { campaignId: campaign.id, strokes: makeFakeDrawing(1) },
      NOW,
    ).catch((e: unknown) => e);

    expect(appCodeOf(error)).toBe("request_not_open");
    expect(error).toMatchObject({ code: "CONFLICT" });
    const stored = await db
      .select({ id: adEntries.id })
      .from(adEntries)
      .where(eq(adEntries.campaignId, campaign.id));
    expect(stored).toEqual([]);
    expect(await ledgerOf(playerId)).toEqual([]);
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

const EXPECTED_REQUEST_KEYS = [
  "description",
  "drawEndsAt",
  "id",
  "prizes",
  "referenceImage",
  "requesterLink",
  "requesterName",
  "slots",
  "status",
  "voteEndsAt",
];

const EXPECTED_PINNED_KEYS = [
  "artistCharacter",
  "artistHandle",
  "campaignId",
  "frame",
  "id",
  "place",
  "rank",
  "requesterLink",
  "requesterName",
  "strokes",
];

describe("listBillboard", () => {
  it("returns the contract shape with live and voting Requests newest first and pinned drawings of pinned Requests", async () => {
    const olderLive = await rows.campaign(
      {
        status: "live",
        description: "Draw an espresso mug",
        requesterName: "Grave Grounds Coffee",
        link: "https://example.com/grave-grounds",
        entryPoints: 60,
        slots: 4,
        startsAt: new Date("2026-01-01T00:00:00Z"),
        endsAt: new Date("2026-01-05T00:00:00Z"),
        votingEndsAt: new Date("2026-01-07T00:00:00Z"),
      },
      {
        places: [
          { cosmeticId: "espresso-auger", points: 300 },
          { cosmeticId: "spoke-pick", points: null },
        ],
        image: {
          contentType: "image/png",
          bytes: pngHeader(320, 240),
          altText: "A steaming mug",
        },
      },
    );
    const newerVoting = await rows.campaign({
      status: "voting",
      description: "Draw a haunted bicycle",
      requesterName: null,
      link: null,
      entryPoints: 0,
      slots: 2,
      startsAt: new Date("2026-01-02T00:00:00Z"),
      endsAt: new Date("2026-01-06T00:00:00Z"),
      votingEndsAt: new Date("2026-01-08T00:00:00Z"),
    });
    const draft = await rows.campaign({ status: "draft" });
    const pinnedCampaign = await rows.campaign({
      status: "pinned",
      requesterName: "Mothball Laundromat",
      link: "https://example.com/mothball",
    });

    const artist1 = await rows.player({ handle: "ink-artist", character: "ghost" });
    const artist2 = await rows.player({ handle: "chalk-artist", character: "ghost" });
    const strokes1 = makeFakeDrawing(11);
    const strokes2 = makeFakeDrawing(22);

    const pinned1 = await rows.ad(pinnedCampaign.id, artist1, {
      pinned: true,
      pinRank: 1,
      place: 1,
      strokes: strokes1,
    });
    const pinned2 = await rows.ad(pinnedCampaign.id, artist2, {
      pinned: true,
      pinRank: 2,
      place: null,
      strokes: strokes2,
    });
    const hiddenPinned = await rows.ad(pinnedCampaign.id, undefined, {
      moderationState: "hidden",
      pinned: true,
      pinRank: 3,
      place: 3,
    });
    const unpinned = await rows.ad(pinnedCampaign.id, undefined, { pinned: false });
    const draftAd = await rows.ad(draft.id, undefined, { pinned: true, pinRank: 1 });

    const result = await listBillboard(db);
    expect(adsListOutputSchema.parse(result)).toEqual(result);
    expect(Object.keys(result).sort()).toEqual(["pinned", "requests"]);

    // Filter to the rows this test created (shared DB may hold other rows)
    const ourIds = new Set([olderLive.id, newerVoting.id, draft.id, pinnedCampaign.id]);
    const ourRequests = result.requests.filter((r) => ourIds.has(r.id));
    expect(ourRequests.map((r) => r.id)).toEqual([newerVoting.id, olderLive.id]);

    const liveOut = ourRequests[1];
    const votingOut = ourRequests[0];
    if (!liveOut || !votingOut) throw new Error("expected 2 requests");

    expect(Object.keys(liveOut).sort()).toEqual(EXPECTED_REQUEST_KEYS);
    expect(liveOut).toEqual({
      id: olderLive.id,
      description: "Draw an espresso mug",
      referenceImage: {
        url: `/api/requests/${olderLive.id}/reference`,
        alt: "A steaming mug",
      },
      requesterName: "Grave Grounds Coffee",
      requesterLink: "https://example.com/grave-grounds",
      prizes: {
        entryPoints: 60,
        places: [
          { place: 1, cosmeticId: "espresso-auger", points: 300 },
          { place: 2, cosmeticId: "spoke-pick", points: null },
        ],
      },
      status: "live",
      drawEndsAt: "2026-01-05T00:00:00.000Z",
      voteEndsAt: "2026-01-07T00:00:00.000Z",
      slots: 4,
    });

    expect(votingOut.referenceImage).toBeNull();
    expect(votingOut.requesterName).toBeNull();
    expect(votingOut.requesterLink).toBeNull();

    const ourPinned = result.pinned.filter((p) => ourIds.has(p.campaignId));
    expect(ourPinned.map((p) => p.id)).toEqual([pinned1.id, pinned2.id]);
    expect(ourPinned.map((p) => p.id)).not.toContain(hiddenPinned.id);
    expect(ourPinned.map((p) => p.id)).not.toContain(unpinned.id);
    expect(ourPinned.map((p) => p.id)).not.toContain(draftAd.id);

    const firstPin = ourPinned[0];
    const secondPin = ourPinned[1];
    if (!firstPin || !secondPin) throw new Error("expected 2 pinned drawings");
    expect(Object.keys(firstPin).sort()).toEqual(EXPECTED_PINNED_KEYS);
    expect(firstPin).toEqual({
      id: pinned1.id,
      campaignId: pinnedCampaign.id,
      rank: 1,
      place: 1,
      strokes: strokes1,
      frame: null,
      requesterName: "Mothball Laundromat",
      requesterLink: "https://example.com/mothball",
      artistHandle: "ink-artist",
      artistCharacter: "ghost",
    });
    expect(secondPin.place).toBeNull();
    expect(secondPin.rank).toBe(2);
  });

  it("returns one Request by id with pinned drawings in rank order, and empty pinned list when not pinned", async () => {
    const voting = await rows.campaign({ status: "voting" });
    await rows.ad(voting.id, undefined, { pinned: true, pinRank: 1 });

    const votingRes = await listBillboard(db, voting.id);
    expect(adsListOutputSchema.parse(votingRes)).toEqual(votingRes);
    expect(votingRes.requests.map((r) => r.id)).toEqual([voting.id]);
    expect(votingRes.pinned).toEqual([]);

    const pinnedReq = await rows.campaign({ status: "pinned" });
    const second = await rows.ad(pinnedReq.id, undefined, { pinned: true, pinRank: 2, place: 2 });
    const first = await rows.ad(pinnedReq.id, undefined, { pinned: true, pinRank: 1, place: 1 });

    const pinnedRes = await listBillboard(db, pinnedReq.id);
    expect(adsListOutputSchema.parse(pinnedRes)).toEqual(pinnedRes);
    expect(pinnedRes.requests.map((r) => r.id)).toEqual([pinnedReq.id]);
    expect(pinnedRes.pinned.map((p) => [p.id, p.rank, p.place])).toEqual([
      [first.id, 1, 1],
      [second.id, 2, 2],
    ]);
  });

  it("is NOT_FOUND for a draft, closed or unknown Request id", async () => {
    const draft = await rows.campaign({ status: "draft" });
    const closed = await rows.campaign({ status: "closed" });

    await expect(listBillboard(db, draft.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(listBillboard(db, closed.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(listBillboard(db, randomUUID())).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("returns the same shape with empty lists when a pinned Request has no pinned drawings", async () => {
    const emptyPinned = await rows.campaign({ status: "pinned" });
    const res = await listBillboard(db, emptyPinned.id);
    expect(adsListOutputSchema.parse(res)).toEqual(res);
    expect(res.requests).toHaveLength(1);
    expect(res.pinned).toEqual([]);
  });

  it("P14: the public wall never leaks forbidden fields or hidden, unpinned or draft-Request drawings", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            status: fc.constantFrom("draft", "live", "voting", "pinned") as fc.Arbitrary<
              "draft" | "live" | "voting" | "pinned"
            >,
            hasImage: fc.boolean(),
            ads: fc.array(
              fc.record({
                state: fc.constantFrom("pending", "approved", "rejected", "hidden") as fc.Arbitrary<
                  "pending" | "approved" | "rejected" | "hidden"
                >,
                pinned: fc.boolean(),
                place: fc.constantFrom(1, 2, 3, null),
              }),
              { minLength: 0, maxLength: 3 },
            ),
          }),
          { minLength: 1, maxLength: 4 },
        ),
        async (specs) => {
          const createdIds = new Set<string>();
          const forbiddenAdIds = new Set<string>();
          const draftIds = new Set<string>();

          for (const spec of specs) {
            const c = await rows.campaign(
              { status: spec.status },
              spec.hasImage
                ? {
                    image: {
                      contentType: "image/png",
                      bytes: pngHeader(100, 100),
                      altText: "Sample pic",
                    },
                  }
                : {},
            );
            createdIds.add(c.id);
            if (spec.status === "draft") draftIds.add(c.id);

            let rank = 1;
            for (const adSpec of spec.ads) {
              const ad = await rows.ad(c.id, undefined, {
                moderationState: adSpec.state,
                pinned: adSpec.pinned,
                pinRank: adSpec.pinned ? rank++ : null,
                place: adSpec.pinned ? adSpec.place : null,
              });
              if (spec.status !== "pinned" || !adSpec.pinned || adSpec.state !== "approved") {
                forbiddenAdIds.add(ad.id);
              }
            }
          }

          const res = await listBillboard(db);
          expect(adsListOutputSchema.parse(res)).toEqual(res);

          for (const req of res.requests) {
            expect(Object.keys(req).sort()).toEqual(EXPECTED_REQUEST_KEYS);
            expect(draftIds.has(req.id)).toBe(false);
            if (req.referenceImage !== null) {
              expect(Object.keys(req.referenceImage).sort()).toEqual(["alt", "url"]);
            }
          }

          for (const pin of res.pinned) {
            expect(Object.keys(pin).sort()).toEqual(EXPECTED_PINNED_KEYS);
            expect(forbiddenAdIds.has(pin.id)).toBe(false);
          }

          await rows.cleanup();
        },
      ),
      { numRuns: 25 },
    );
  }, 30_000);
});
