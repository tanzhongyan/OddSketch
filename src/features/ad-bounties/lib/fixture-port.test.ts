import { adsListOutputSchema, duelSchema } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { createFixtureRequestsPort } from "./fixture-port";
import { pairKey } from "./pairing";
import { appErrorCode, errorCode } from "./requests-port";

const port = () => createFixtureRequestsPort(() => new Date("2026-11-01T12:00:00Z"), 0);

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return errorCode(error);
  }
  return undefined;
}

async function appCodeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return appErrorCode(error);
  }
  return undefined;
}

describe("fixture requests port", () => {
  it("lists open Requests (with and without pictures) and pinned drawings on the contract shape", async () => {
    const result = await port().billboard({});
    expect(adsListOutputSchema.safeParse(result).success).toBe(true);
    expect(result.requests.every((r) => r.status === "live" || r.status === "voting")).toBe(true);
    expect(result.requests.some((r) => r.status === "live" && r.referenceImage !== null)).toBe(
      true,
    );
    expect(result.requests.some((r) => r.status === "live" && r.referenceImage === null)).toBe(
      true,
    );
    expect(result.requests.some((r) => r.status === "voting" && r.referenceImage !== null)).toBe(
      true,
    );
    expect(result.pinned.length).toBeGreaterThan(0);
    expect(result.pinned.map((p) => p.place)).toEqual([1, 2, 3, null]);

    const pinnedId = result.pinned[0]?.campaignId ?? "";
    const single = await port().billboard({ campaignId: pinnedId });
    expect(adsListOutputSchema.safeParse(single).success).toBe(true);
    expect(single.requests[0]?.status).toBe("pinned");
    expect(single.pinned.length).toBe(result.pinned.length);
  });

  it("answers NOT_FOUND for an unknown Request", async () => {
    expect(await codeOf(port().billboard({ campaignId: "nope" }))).toBe("NOT_FOUND");
  });

  it("accepts one drawing per live Request and refuses a second", async () => {
    const p = port();
    const live = (await p.billboard({})).requests.find((r) => r.status === "live");
    const strokes = makeFakeDrawing(1);
    expect(await p.submit({ campaignId: live?.id ?? "", strokes })).toMatchObject({
      moderationState: "pending",
    });
    expect(await codeOf(p.submit({ campaignId: live?.id ?? "", strokes }))).toBe("CONFLICT");
  });

  it("raises request_not_open outside each phase", async () => {
    const p = port();
    const all = (await p.billboard({})).requests;
    const voting = all.find((r) => r.status === "voting");
    const live = all.find((r) => r.status === "live");
    expect(
      await appCodeOf(p.submit({ campaignId: voting?.id ?? "", strokes: makeFakeDrawing(1) })),
    ).toBe("request_not_open");
    expect(await appCodeOf(p.duel({ campaignId: live?.id ?? "", skip: [] }))).toBe(
      "request_not_open",
    );
    expect(
      await appCodeOf(
        p.cast({
          campaignId: live?.id ?? "",
          winnerId: "0b6f1c1e-3c7e-4f0a-9d53-2a2a2a2a0001",
          loserId: "0b6f1c1e-3c7e-4f0a-9d53-2a2a2a2a0002",
        }),
      ),
    ).toBe("request_not_open");
  });

  it("runs the duel pool dry on the contract shape, answering CONFLICT for a repeated pair", async () => {
    const p = port();
    const voting = (await p.billboard({})).requests.find((r) => r.status === "voting");
    const campaignId = voting?.id ?? "";
    let casts = 0;
    for (;;) {
      const duel = await p.duel({ campaignId, skip: [] });
      expect(duelSchema.safeParse(duel).success).toBe(true);
      if (duel.done) break;
      await p.cast({ campaignId, winnerId: duel.left.adId, loserId: duel.right.adId });
      casts += 1;
      expect(casts).toBeLessThan(30);
      if (casts === 1) {
        expect(
          await codeOf(p.cast({ campaignId, winnerId: duel.right.adId, loserId: duel.left.adId })),
        ).toBe("CONFLICT");
      }
    }
    expect(casts).toBe(15);
  });

  it("lets only pending drawings be approved or rejected, and hides repeatedly", async () => {
    const p = port();
    const queue = await p.reviewReports();
    expect(queue.map((ad) => ad.reports)).toEqual(
      [...queue.map((ad) => ad.reports)].sort((a, b) => b - a),
    );
    const hidden = queue.find((ad) => ad.state === "hidden");
    const pending = queue.find((ad) => ad.state === "pending");
    expect(await codeOf(p.approve({ adId: hidden?.adId ?? "" }))).toBe("CONFLICT");
    await p.approve({ adId: pending?.adId ?? "" });
    expect(await codeOf(p.reject({ adId: pending?.adId ?? "" }))).toBe("CONFLICT");
    await p.hide({ adId: pending?.adId ?? "" });
    await p.hide({ adId: pending?.adId ?? "" });
  });
});

describe("fixture requests port ads.view", () => {
  it("answers a counted view on the contract shape", async () => {
    await expect(
      port().viewAd({ slotId: "home-billboard", adEntryId: "fixture-ad" }),
    ).resolves.toEqual({
      counted: true,
    });
  });
});

describe("fixture requests port edge cases", () => {
  const LIVE_ID = "0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0001";
  const VOTING_ID = "0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0002";
  const PINNED_ID = "0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0003";
  const UNKNOWN = "0b6f1c1e-3c7e-4f0a-9d53-ffffffffffff";
  const AD_IDS = [1, 2, 3, 4, 5, 6].map((i) => `0b6f1c1e-3c7e-4f0a-9d53-2a2a2a2a000${i}`);

  it("returns a single live Request with no pinned drawings when asked for one by id", async () => {
    const result = await port().billboard({ campaignId: LIVE_ID });
    expect(result.requests.map((r) => r.id)).toEqual([LIVE_ID]);
    expect(result.pinned).toEqual([]);
  });

  it("numbers pinned places 1 to 3 and leaves the fourth without a place", async () => {
    const result = await port().billboard({ campaignId: PINNED_ID });
    expect(result.pinned.map((p) => [p.rank, p.place])).toEqual([
      [1, 1],
      [2, 2],
      [3, 3],
      [4, null],
    ]);
    expect(result.pinned.every((p) => p.campaignId === PINNED_ID)).toBe(true);
  });

  it("answers NOT_FOUND for an unknown Request on submit and duel and cast", async () => {
    const p = port();
    const strokes = makeFakeDrawing(1);
    expect(await codeOf(p.submit({ campaignId: UNKNOWN, strokes }))).toBe("NOT_FOUND");
    expect(await codeOf(p.duel({ campaignId: UNKNOWN, skip: [] }))).toBe("NOT_FOUND");
    expect(
      await codeOf(
        p.cast({ campaignId: UNKNOWN, winnerId: AD_IDS[0] ?? "", loserId: AD_IDS[1] ?? "" }),
      ),
    ).toBe("NOT_FOUND");
  });

  it("refuses an empty drawing on an open Request with BAD_REQUEST and accepts it once it has strokes", async () => {
    const p = port();
    expect(await codeOf(p.submit({ campaignId: LIVE_ID, strokes: [] }))).toBe("BAD_REQUEST");
    await expect(
      p.submit({ campaignId: LIVE_ID, strokes: makeFakeDrawing(1) }),
    ).resolves.toMatchObject({ moderationState: "pending" });
  });

  it("gives each accepted drawing its own ad id", async () => {
    const p = port();
    const first = await p.submit({ campaignId: LIVE_ID, strokes: makeFakeDrawing(1) });
    const second = await p.submit({
      campaignId: "0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0004",
      strokes: makeFakeDrawing(2),
    });
    expect(first.adId).not.toBe(second.adId);
  });

  it("skips a pair the viewer already passed, and falls back to a skipped pair when every pair is skipped", async () => {
    const p = port();
    const first = await p.duel({ campaignId: VOTING_ID, skip: [] });
    if (first.done) throw new Error("expected a duel");
    const skipped = pairKey(first.left.adId, first.right.adId);
    const next = await p.duel({ campaignId: VOTING_ID, skip: [skipped] });
    if (next.done) throw new Error("expected a duel");
    expect(pairKey(next.left.adId, next.right.adId)).not.toBe(skipped);

    const allKeys: string[] = [];
    for (const [i, a] of AD_IDS.entries()) {
      for (const b of AD_IDS.slice(i + 1)) allKeys.push(pairKey(a, b));
    }
    const fallback = await p.duel({ campaignId: VOTING_ID, skip: allKeys });
    if (fallback.done) throw new Error("expected a duel");
    expect(fallback.left.adId).toBe(first.left.adId);
  });

  it("casts a pair as the winner and then refuses the same pair again, and rejects an unknown Request", async () => {
    const p = port();
    const duel = await p.duel({ campaignId: VOTING_ID, skip: [] });
    if (duel.done) throw new Error("expected a duel");
    await expect(
      p.cast({ campaignId: VOTING_ID, winnerId: duel.left.adId, loserId: duel.right.adId }),
    ).resolves.toEqual({ ok: true });
    expect(
      await codeOf(
        p.cast({ campaignId: VOTING_ID, winnerId: duel.left.adId, loserId: duel.right.adId }),
      ),
    ).toBe("CONFLICT");
  });

  it("refuses a report on a drawing the pool does not know with NOT_FOUND", async () => {
    const p = port();
    expect(await codeOf(p.report({ adId: "not-in-pool" }))).toBe("NOT_FOUND");
    await expect(p.report({ adId: AD_IDS[0] ?? "" })).resolves.toEqual({ ok: true });
  });

  it("answers NOT_FOUND when approving, rejecting or hiding a drawing that is not in the queue", async () => {
    const p = port();
    expect(await codeOf(p.approve({ adId: "missing" }))).toBe("NOT_FOUND");
    expect(await codeOf(p.reject({ adId: "missing" }))).toBe("NOT_FOUND");
    expect(await codeOf(p.hide({ adId: "missing" }))).toBe("NOT_FOUND");
  });

  it("rejects a pending drawing once and refuses a second review of it", async () => {
    const p = port();
    await expect(p.reject({ adId: "fixture-report-2" })).resolves.toEqual({ ok: true });
    expect(await codeOf(p.reject({ adId: "fixture-report-2" }))).toBe("CONFLICT");
    expect(await codeOf(p.approve({ adId: "fixture-report-2" }))).toBe("CONFLICT");
    const queue = await p.reviewReports();
    expect(queue.find((ad) => ad.adId === "fixture-report-2")?.state).toBe("rejected");
  });

  it("hides a drawing in the queue and keeps the queue ordered by report count", async () => {
    const p = port();
    await p.hide({ adId: "fixture-report-3" });
    const queue = await p.reviewReports();
    expect(queue.map((ad) => ad.adId)).toEqual([
      "fixture-report-1",
      "fixture-report-2",
      "fixture-report-3",
    ]);
    expect(queue.find((ad) => ad.adId === "fixture-report-3")?.state).toBe("hidden");
  });
});
