import { eq } from "drizzle-orm";
import { revalidateTag } from "next/cache";
import { afterEach, describe, expect, it, vi } from "vitest";
import { aal2Session, callerAs, grantStaffForTest } from "~/server/api/test-session";
import { db } from "~/server/db";
import { campaigns } from "~/server/db/schema";
import { requestRows } from "../testing/db-fixtures";
import { BOARD_TAG } from "./board-cache";

const rows = requestRows();

afterEach(async () => {
  vi.mocked(revalidateTag).mockClear();
  await rows.cleanup();
});

describe("the shared board cache", () => {
  it("serves a second read from the cache without touching the database", async () => {
    const campaign = await rows.campaign({ status: "live" });

    const first = await callerAs(null).ads.list({ campaignId: campaign.id });
    await db
      .update(campaigns)
      .set({ requesterName: "Changed" })
      .where(eq(campaigns.id, campaign.id));
    const second = await callerAs(null).ads.list({ campaignId: campaign.id });

    expect(second).toEqual(first);
  });

  it("gives every viewer the same board, signed in or not", async () => {
    const campaign = await rows.campaign({ status: "live" });
    const playerId = await rows.player();

    const anonymous = await callerAs(null).ads.list({ campaignId: campaign.id });
    const signedIn = await callerAs({
      id: playerId,
      aal: "aal1",
      totpAt: null,
      linked: true,
      provider: "google",
    }).ads.list({ campaignId: campaign.id });

    expect(signedIn).toEqual(anonymous);
  });

  it("shows a staff change on the very next read and names the board tag", async () => {
    const adminId = await rows.player();
    await grantStaffForTest(adminId);
    const staff = callerAs(aal2Session(adminId));
    const campaign = await rows.campaign({ status: "pinned" });
    const ad = await rows.ad(campaign.id, undefined, { pinned: true, pinRank: 1 });

    const before = await callerAs(null).ads.list({ campaignId: campaign.id });
    expect(before.pinned.map((p) => p.id)).toContain(ad.id);

    await staff.admin.hideAd({ adId: ad.id });

    expect(revalidateTag).toHaveBeenCalledWith(BOARD_TAG, { expire: 0 });
    const after = await callerAs(null).ads.list({ campaignId: campaign.id });
    expect(after.pinned.map((p) => p.id)).not.toContain(ad.id);
  });
});
