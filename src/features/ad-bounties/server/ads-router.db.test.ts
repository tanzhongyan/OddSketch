import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { callerAs } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { adEntries, adReports } from "~/server/db/schema";
import { requestRows } from "../testing/db-fixtures";
import { adsRouter } from "./ads-router";
import { REPORT_AUTO_HIDE_THRESHOLD } from "./moderation";

const rows = requestRows();

afterEach(async () => {
  await rows.cleanup();
});

const linked = (id: string): SessionUser => ({
  id,
  aal: "aal1",
  totpAt: null,
  linked: true,
  provider: "google",
});

const guest = (id: string): SessionUser => ({
  id,
  aal: "aal1",
  totpAt: null,
  linked: false,
  provider: null,
});

const reportersOf = async (adId: string) =>
  (
    await db
      .select({ reporterId: adReports.reporterId })
      .from(adReports)
      .where(eq(adReports.adId, adId))
  ).map((row) => row.reporterId);

describe("ads router report", () => {
  it("stores one report per signed-in reporter and says ok", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const ad = await rows.ad(campaign.id, await rows.player(), { moderationState: "approved" });
    const reporter = await rows.player();
    const caller = callerAs(linked(reporter), adsRouter);

    await expect(caller.report({ adId: ad.id })).resolves.toEqual({ ok: true });
    await expect(caller.report({ adId: ad.id })).resolves.toEqual({ ok: true });

    expect(await reportersOf(ad.id)).toEqual([reporter]);
  });

  it("hides a drawing once it reaches the auto-hide threshold", async () => {
    const campaign = await rows.campaign({ status: "pinned" });
    const ad = await rows.ad(campaign.id, await rows.player(), { moderationState: "approved" });

    for (let i = 0; i < REPORT_AUTO_HIDE_THRESHOLD; i += 1) {
      await callerAs(linked(await rows.player()), adsRouter).report({ adId: ad.id });
    }

    const [row] = await db
      .select({ moderationState: adEntries.moderationState })
      .from(adEntries)
      .where(eq(adEntries.id, ad.id));
    expect(row?.moderationState).toBe("hidden");
  });

  it("answers NOT_FOUND for a drawing that is still pending review", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const ad = await rows.ad(campaign.id, await rows.player(), { moderationState: "pending" });

    await expect(
      callerAs(linked(await rows.player()), adsRouter).report({ adId: ad.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await reportersOf(ad.id)).toEqual([]);
  });

  it("refuses a guest and stores nothing", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const ad = await rows.ad(campaign.id, await rows.player(), { moderationState: "approved" });

    await expect(
      callerAs(guest(await rows.player()), adsRouter).report({ adId: ad.id }),
    ).rejects.toThrow();
    expect(await reportersOf(ad.id)).toEqual([]);
  });
});
