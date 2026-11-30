import { describe, expect, it } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { createFixtureRequestsPort } from "./fixture-port";
import { errorCode } from "./requests-port";

const port = () => createFixtureRequestsPort(() => new Date("2026-11-01T12:00:00Z"), 0);

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return errorCode(error);
  }
  return undefined;
}

describe("fixture requests port", () => {
  it("lists a live, a voting and a pinned Request, with drawings only for the pinned one", async () => {
    const { campaigns, ads } = await port().billboard({});
    expect(campaigns.map((c) => c.status).sort()).toEqual(["live", "pinned", "voting"]);
    expect(ads.length).toBeGreaterThan(0);
    expect(
      ads.every((ad) => ad.campaignId === campaigns.find((c) => c.status === "pinned")?.id),
    ).toBe(true);
  });

  it("answers NOT_FOUND for an unknown Request", async () => {
    expect(await codeOf(port().billboard({ campaignId: "nope" }))).toBe("NOT_FOUND");
  });

  it("accepts one drawing per live Request and refuses a second", async () => {
    const p = port();
    const live = (await p.billboard({})).campaigns.find((c) => c.status === "live");
    const strokes = makeFakeDrawing(1);
    expect(await p.submit({ campaignId: live?.id ?? "", strokes })).toMatchObject({
      moderationState: "pending",
    });
    expect(await codeOf(p.submit({ campaignId: live?.id ?? "", strokes }))).toBe("CONFLICT");
  });

  it("refuses drawings and duels outside their phase", async () => {
    const p = port();
    const all = (await p.billboard({})).campaigns;
    const voting = all.find((c) => c.status === "voting");
    const live = all.find((c) => c.status === "live");
    expect(
      await codeOf(p.submit({ campaignId: voting?.id ?? "", strokes: makeFakeDrawing(1) })),
    ).toBe("FORBIDDEN");
    expect(await codeOf(p.duel({ campaignId: live?.id ?? "", skip: [] }))).toBe("FORBIDDEN");
  });

  it("runs the duel pool dry, answering CONFLICT for a repeated pair", async () => {
    const p = port();
    const voting = (await p.billboard({})).campaigns.find((c) => c.status === "voting");
    const campaignId = voting?.id ?? "";
    let casts = 0;
    for (;;) {
      const duel = await p.duel({ campaignId, skip: [] });
      if (duel.done) break;
      await p.cast({ campaignId, winnerId: duel.left.adId, loserId: duel.right.adId });
      casts += 1;
      expect(casts).toBeLessThan(20);
      if (casts === 1) {
        expect(
          await codeOf(p.cast({ campaignId, winnerId: duel.right.adId, loserId: duel.left.adId })),
        ).toBe("CONFLICT");
      }
    }
    expect(casts).toBe(6);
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
