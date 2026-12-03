import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { db } from "~/server/db";
import { adEntries, playerEquipped } from "~/server/db/schema";
import { requestRows } from "../testing/db-fixtures";
import { submitAd } from "./ads";

const rows = requestRows();
const NOW = new Date("2026-01-05T00:00:00Z");
const DAY_MS = 86_400_000;
const liveCampaign = () =>
  rows.campaign({
    status: "live",
    startsAt: new Date(NOW.getTime() - DAY_MS),
    endsAt: new Date(NOW.getTime() + DAY_MS),
    votingEndsAt: new Date(NOW.getTime() + 3 * DAY_MS),
  });

describe("submitAd saves the artist's equipped frame", () => {
  it("stores the frame equipped at entry time on the ad entry", async () => {
    const campaign = await liveCampaign();
    const playerId = await rows.player();
    await db
      .insert(playerEquipped)
      .values({ playerId, kind: "frame", cosmeticId: "washi-tape" })
      .onConflictDoUpdate({
        target: [playerEquipped.playerId, playerEquipped.kind],
        set: { cosmeticId: "washi-tape" },
      });

    const result = await submitAd(
      db,
      playerId,
      { campaignId: campaign.id, strokes: makeFakeDrawing(12) },
      NOW,
    );

    const [stored] = await db
      .select({ frame: adEntries.frame })
      .from(adEntries)
      .where(eq(adEntries.id, result.adId));
    expect(stored?.frame).toBe("washi-tape");
  });

  it("stores the starter frame when the player has none equipped", async () => {
    const campaign = await liveCampaign();
    const playerId = await rows.player();

    const result = await submitAd(
      db,
      playerId,
      { campaignId: campaign.id, strokes: makeFakeDrawing(13) },
      NOW,
    );

    const [stored] = await db
      .select({ frame: adEntries.frame })
      .from(adEntries)
      .where(eq(adEntries.id, result.adId));
    expect(stored?.frame).toBe("doodle-box");
  });
});
