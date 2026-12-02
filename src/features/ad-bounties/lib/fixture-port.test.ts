import { adsListOutputSchema, duelSchema } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { createFixtureRequestsPort } from "./fixture-port";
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
