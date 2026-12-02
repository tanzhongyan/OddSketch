import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "~/server/db";
import { adImpressions } from "~/server/db/schema";
import { requestRows } from "../testing/db-fixtures";
import { recordAdView } from "./views";

const rows = requestRows();
const NOW = new Date("2026-12-02T10:20:00Z");

afterEach(async () => {
  await rows.cleanup();
});

const pinnedAd = async () => {
  const campaign = await rows.campaign({ status: "pinned" });
  const ad = await rows.ad(campaign.id, undefined, { pinned: true, pinRank: 1 });
  return ad;
};

const impressionsOf = (adId: string) =>
  db.select().from(adImpressions).where(eq(adImpressions.adEntryId, adId));

describe("recordAdView", () => {
  it("counts a first view and stores the slot, ad entry id and viewer", async () => {
    const ad = await pinnedAd();
    await expect(
      recordAdView(db, { slotId: "home-billboard", adEntryId: ad.id }, "viewer-1", NOW),
    ).resolves.toEqual({ counted: true });
    const stored = await impressionsOf(ad.id);
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ slotId: "home-billboard", viewerKey: "viewer-1" });
    expect(stored[0]?.hourBucket.toISOString()).toBe("2026-12-02T10:00:00.000Z");
  });

  it("counts the same viewer once per entry per slot per hour", async () => {
    const ad = await pinnedAd();
    const input = { slotId: "home-billboard", adEntryId: ad.id };
    await recordAdView(db, input, "viewer-1", NOW);
    await expect(
      recordAdView(db, input, "viewer-1", new Date("2026-12-02T10:59:00Z")),
    ).resolves.toEqual({ counted: false });
    await expect(
      recordAdView(db, input, "viewer-1", new Date("2026-12-02T11:01:00Z")),
    ).resolves.toEqual({ counted: true });
    expect(await impressionsOf(ad.id)).toHaveLength(2);
  });

  it("counts a different viewer separately", async () => {
    const ad = await pinnedAd();
    const input = { slotId: "daily-side", adEntryId: ad.id };
    await recordAdView(db, input, "viewer-1", NOW);
    await expect(recordAdView(db, input, "viewer-2", NOW)).resolves.toEqual({ counted: true });
  });

  it("ignores an unknown slot", async () => {
    const ad = await pinnedAd();
    await expect(
      recordAdView(db, { slotId: "made-up", adEntryId: ad.id }, "viewer-1", NOW),
    ).resolves.toEqual({ counted: false });
    expect(await impressionsOf(ad.id)).toHaveLength(0);
  });

  it("ignores an unknown, unpinned, unapproved or not-yet-pinned-Request drawing", async () => {
    const live = await rows.campaign({ status: "live" });
    const unpinned = await rows.ad(live.id);
    const pinnedCampaign = await rows.campaign({ status: "pinned" });
    const hidden = await rows.ad(pinnedCampaign.id, undefined, {
      pinned: true,
      moderationState: "hidden",
    });
    const early = await rows.ad(live.id, undefined, { pinned: true });
    for (const id of [randomUUID(), unpinned.id, hidden.id, early.id]) {
      await expect(
        recordAdView(db, { slotId: "board-wall", adEntryId: id }, "viewer-1", NOW),
      ).resolves.toEqual({ counted: false });
    }
    for (const id of [unpinned.id, hidden.id, early.id]) {
      expect(await impressionsOf(id)).toHaveLength(0);
    }
  });

  it("two simultaneous views by one viewer store one row", async () => {
    const ad = await pinnedAd();
    const input = { slotId: "home-billboard", adEntryId: ad.id };
    const results = await Promise.all([
      recordAdView(db, input, "viewer-1", NOW),
      recordAdView(db, input, "viewer-1", NOW),
    ]);
    expect(results.filter((r) => r.counted)).toHaveLength(1);
    expect(await impressionsOf(ad.id)).toHaveLength(1);
  });
});
