import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { listBillboard } from "~/features/ad-bounties/server/ads";
import { getDuel } from "~/features/ad-bounties/server/votes";
import { seedCatalogue } from "~/features/cosmetics/server";
import { db } from "~/server/db";
import { adEntries, campaignImages, campaigns, players, votes } from "~/server/db/schema";
import { SEED_REQUESTS, seedDemoRequests } from "./seed-requests";
import { unseed } from "./unseed";

const now = new Date("2026-12-04T12:00:00Z");
const extraPlayers: string[] = [];

beforeAll(async () => {
  await seedCatalogue(db);
});

afterEach(async () => {
  await unseed(db);
  if (extraPlayers.length > 0) {
    await db.delete(players).where(inArray(players.id, extraPlayers));
    extraPlayers.length = 0;
  }
});

async function rowCounts(campaignIds: string[]) {
  const entries = await db
    .select({ id: adEntries.id })
    .from(adEntries)
    .where(inArray(adEntries.campaignId, campaignIds));
  const voteRows = await db
    .select({ id: votes.id })
    .from(votes)
    .where(inArray(votes.campaignId, campaignIds));
  const requests = await db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(inArray(campaigns.id, campaignIds));
  return { entries: entries.length, votes: voteRows.length, requests: requests.length };
}

describe("seedDemoRequests", () => {
  it("puts open Requests and pinned winners on the Board", async () => {
    const result = await seedDemoRequests(db, now);
    expect(result.created).toBe(SEED_REQUESTS.length);

    const board = await listBillboard(db);
    const mine = board.requests.filter((request) => result.campaignIds.includes(request.id));
    expect(mine.map((r) => r.status).sort()).toEqual(["live", "live", "voting"]);
    expect(mine.some((r) => r.referenceImage !== null)).toBe(true);
    for (const request of mine) expect(request.requesterName).not.toBeNull();

    const pinnedSpec = SEED_REQUESTS.find((spec) => spec.target === "pinned");
    const winners = board.pinned.filter((drawing) =>
      result.campaignIds.includes(drawing.campaignId),
    );
    const [pinnedRequest] = (await listBillboard(db, winners[0]?.campaignId)).requests;
    expect(pinnedRequest?.status).toBe("pinned");
    expect(pinnedRequest?.description).toBe(pinnedSpec?.description);
    expect(winners).toHaveLength(pinnedSpec?.slots ?? 0);
    expect(winners.map((w) => w.artistHandle)).toEqual([
      "Mossy Ghost",
      "Sleepy Pumpkin",
      "Tiny Bat",
      "Lantern Lou",
    ]);

    const seeded = await db
      .select({ isSeed: campaigns.isSeed })
      .from(campaigns)
      .where(inArray(campaigns.id, result.campaignIds));
    expect(seeded.every((row) => row.isSeed)).toBe(true);

    const pictures = await db
      .select({ campaignId: campaignImages.campaignId })
      .from(campaignImages)
      .where(inArray(campaignImages.campaignId, result.campaignIds));
    expect(pictures).toHaveLength(SEED_REQUESTS.filter((spec) => spec.picture).length);
  });

  it("leaves a voting Request a signed-in player can vote on", async () => {
    const result = await seedDemoRequests(db, now);
    const [voting] = await db
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(eq(campaigns.status, "voting"));
    expect(voting && result.campaignIds.includes(voting.id)).toBe(true);

    const voterId = randomUUID();
    extraPlayers.push(voterId);
    await db.insert(players).values({ id: voterId, handle: "fresh-voter" });
    const duel = await getDuel(db, voterId, { campaignId: voting?.id ?? "" });
    expect(duel.done).toBe(false);
  });

  it("adds no rows when run again", async () => {
    const first = await seedDemoRequests(db, now);
    const before = await rowCounts(first.campaignIds);
    const second = await seedDemoRequests(db, new Date(now.getTime() + 3_600_000));
    expect(second.created).toBe(0);
    expect(second.campaignIds).toEqual(first.campaignIds);
    expect(await rowCounts(second.campaignIds)).toEqual(before);
  });

  it("is removed by unseed", async () => {
    const result = await seedDemoRequests(db, now);
    await unseed(db);
    expect(await rowCounts(result.campaignIds)).toEqual({ entries: 0, votes: 0, requests: 0 });
  });
});
