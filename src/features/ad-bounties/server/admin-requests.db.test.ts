import { randomUUID } from "node:crypto";
import { ADMIN_PAGE_SIZE } from "@repo/shared/contract";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "~/server/db";
import { adReports } from "~/server/db/schema";
import { conservativeScore } from "../lib/ratings";
import { requestRows } from "../testing/db-fixtures";
import { getAdminRequest, listAdminRequests } from "./admin";

const rows = requestRows();

afterEach(async () => {
  await rows.cleanup();
});

const invalidCursor = Buffer.from(JSON.stringify({ startsAt: "soon" }), "utf8").toString(
  "base64url",
);

describe("getAdminRequest", () => {
  it("answers NOT_FOUND for an unknown Request", async () => {
    await expect(getAdminRequest(db, randomUUID())).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Request not found",
    });
  });

  it("returns the reference picture link, places in order, and the entry and report counts", async () => {
    const campaign = await rows.campaign(
      { status: "live" },
      {
        places: [
          { cosmeticId: "espresso-auger", points: 100 },
          { cosmeticId: "spoke-pick", points: null },
        ],
        image: { contentType: "image/png", bytes: new Uint8Array([1, 2]), altText: "A cup" },
      },
    );
    const ad = await rows.ad(campaign.id, undefined, { moderationState: "pending" });
    await db.insert(adReports).values([
      { adId: ad.id, reporterId: await rows.player() },
      { adId: ad.id, reporterId: await rows.player() },
    ]);

    const detail = await getAdminRequest(db, campaign.id);

    expect(detail.request.referenceImage).toEqual({
      url: `/api/requests/${campaign.id}/reference`,
      alt: "A cup",
    });
    expect(detail.request.prizes.places.map((p) => [p.place, p.points])).toEqual([
      [1, 100],
      [2, null],
    ]);
    expect(detail.request.entryCount).toBe(1);
    expect(detail.request.reportCount).toBe(2);
    expect(detail.entries).toEqual([
      expect.objectContaining({ adId: ad.id, state: "pending", reports: 2, rank: null }),
    ]);
  });

  it("returns no reference link for a Request without a picture", async () => {
    const campaign = await rows.campaign({ status: "live" });
    const detail = await getAdminRequest(db, campaign.id);
    expect(detail.request.referenceImage).toBeNull();
    expect(detail.request.prizes.places).toEqual([
      { place: 1, cosmeticId: "espresso-auger", points: null },
    ]);
  });

  it("ranks approved drawings by conservative score in a voting Request, ties by age", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const strong = await rows.ad(campaign.id, await rows.player(), {
      moderationState: "approved",
      mu: 40,
      sigma: 1,
    });
    const wide = await rows.ad(campaign.id, await rows.player(), {
      moderationState: "approved",
      mu: 40,
      sigma: 9,
    });
    const weak = await rows.ad(campaign.id, await rows.player(), {
      moderationState: "approved",
      mu: 20,
      sigma: 1,
    });
    const hidden = await rows.ad(campaign.id, await rows.player(), {
      moderationState: "hidden",
      mu: 90,
      sigma: 1,
    });

    const detail = await getAdminRequest(db, campaign.id);
    const rankOf = (id: string) => detail.entries.find((e) => e.adId === id)?.rank;

    expect(conservativeScore({ mu: 40, sigma: 1 })).toBeGreaterThan(
      conservativeScore({ mu: 40, sigma: 9 }),
    );
    expect(rankOf(strong.id)).toBe(1);
    expect(rankOf(wide.id)).toBe(2);
    expect(rankOf(weak.id)).toBe(3);
    expect(rankOf(hidden.id)).toBeNull();
  });

  it("uses pin ranks in a pinned Request and places an unpinned approved drawing after them", async () => {
    const campaign = await rows.campaign({ status: "pinned" });
    const second = await rows.ad(campaign.id, await rows.player(), {
      moderationState: "approved",
      pinned: true,
      pinRank: 2,
    });
    const first = await rows.ad(campaign.id, await rows.player(), {
      moderationState: "approved",
      pinned: true,
      pinRank: 1,
    });
    const unpinned = await rows.ad(campaign.id, await rows.player(), {
      moderationState: "approved",
    });

    const detail = await getAdminRequest(db, campaign.id);
    const rankOf = (id: string) => detail.entries.find((e) => e.adId === id)?.rank;

    expect(rankOf(first.id)).toBe(1);
    expect(rankOf(second.id)).toBe(2);
    expect(rankOf(unpinned.id)).toBe(3);
  });

  it("ranks by score in a pinned Request that has no pin ranks yet", async () => {
    const campaign = await rows.campaign({ status: "pinned" });
    const low = await rows.ad(campaign.id, await rows.player(), {
      moderationState: "approved",
      mu: 10,
      sigma: 1,
    });
    const high = await rows.ad(campaign.id, await rows.player(), {
      moderationState: "approved",
      mu: 30,
      sigma: 1,
    });

    const detail = await getAdminRequest(db, campaign.id);
    const rankOf = (id: string) => detail.entries.find((e) => e.adId === id)?.rank;
    expect(rankOf(high.id)).toBe(1);
    expect(rankOf(low.id)).toBe(2);
  });

  it("gives no ranks while a Request is still live", async () => {
    const campaign = await rows.campaign({ status: "live" });
    const ad = await rows.ad(campaign.id, await rows.player(), { moderationState: "approved" });
    const detail = await getAdminRequest(db, campaign.id);
    expect(detail.entries.find((e) => e.adId === ad.id)?.rank).toBeNull();
  });
});

describe("listAdminRequests", () => {
  it("refuses an invalid cursor with BAD_REQUEST", async () => {
    await expect(listAdminRequests(db, { cursor: "%%%" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(listAdminRequests(db, { cursor: invalidCursor })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("filters by status and shows the picture link, entry and report counts", async () => {
    const campaign = await rows.campaign(
      { status: "closed" },
      { image: { contentType: "image/png", bytes: new Uint8Array([1]), altText: "Alt" } },
    );
    const ad = await rows.ad(campaign.id, await rows.player(), { moderationState: "approved" });
    await db.insert(adReports).values({ adId: ad.id, reporterId: await rows.player() });

    const result = await listAdminRequests(db, { status: "closed" });
    const row = result.items.find((item) => item.campaignId === campaign.id);
    expect(row).toMatchObject({
      status: "closed",
      entryCount: 1,
      reportCount: 1,
      referenceImage: { url: `/api/requests/${campaign.id}/reference`, alt: "Alt" },
    });
    expect(result.items.every((item) => item.status === "closed")).toBe(true);
  });

  it("pages every Request of one status exactly once, newest first", async () => {
    const created: string[] = [];
    const base = Date.now() - 3_600_000;
    for (let i = 0; i < ADMIN_PAGE_SIZE + 1; i += 1) {
      const campaign = await rows.campaign({
        status: "draft",
        startsAt: new Date(base + i * 1000),
      });
      created.push(campaign.id);
    }

    const seen: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const page = await listAdminRequests(db, { status: "draft", cursor });
      seen.push(...page.items.map((item) => item.campaignId));
      cursor = page.nextCursor ?? undefined;
      pages += 1;
      expect(pages).toBeLessThanOrEqual(10);
    } while (cursor);

    for (const id of created) expect(seen.filter((seenId) => seenId === id)).toHaveLength(1);
    const ours = seen.filter((id) => created.includes(id));
    const newestFirst = [...ours].sort((a, b) => created.indexOf(b) - created.indexOf(a));
    expect(ours).toEqual(newestFirst);
  });

  it("never returns the reference picture bytes in a list row", async () => {
    const campaign = await rows.campaign(
      { status: "draft" },
      { image: { contentType: "image/png", bytes: new Uint8Array([9, 9]), altText: "x" } },
    );
    const result = await listAdminRequests(db, { status: "draft" });
    const row = result.items.find((item) => item.campaignId === campaign.id);
    expect(row).toBeDefined();
    expect(row?.referenceImage).toEqual({
      url: `/api/requests/${campaign.id}/reference`,
      alt: "x",
    });
    expect(JSON.stringify(row)).not.toContain("bytes");
  });
});
