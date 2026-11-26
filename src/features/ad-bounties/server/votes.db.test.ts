import { randomUUID } from "node:crypto";

import { and, eq, inArray } from "drizzle-orm";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { __setAnalyticsAdapterForTests } from "~/server/analytics";
import { db } from "~/server/db";
import { adEntries, campaigns, players, votes } from "~/server/db/schema";
import { applyVote } from "../lib/elo";
import { canonicalPair, pairKey } from "../lib/pairing";
import { castVote, getDuel } from "./votes";

const tracked = {
  players: [] as string[],
  campaigns: [] as string[],
  ads: [] as string[],
};

async function cleanupTracked() {
  if (tracked.ads.length > 0) {
    await db.delete(votes).where(inArray(votes.adLowId, tracked.ads));
    await db.delete(votes).where(inArray(votes.adHighId, tracked.ads));
    await db.delete(adEntries).where(inArray(adEntries.id, tracked.ads));
    tracked.ads = [];
  }
  if (tracked.campaigns.length > 0) {
    await db.delete(votes).where(inArray(votes.campaignId, tracked.campaigns));
    await db.delete(adEntries).where(inArray(adEntries.campaignId, tracked.campaigns));
    await db.delete(campaigns).where(inArray(campaigns.id, tracked.campaigns));
    tracked.campaigns = [];
  }
  if (tracked.players.length > 0) {
    await db.delete(votes).where(inArray(votes.voterId, tracked.players));
    await db.delete(adEntries).where(inArray(adEntries.playerId, tracked.players));
    await db.delete(players).where(inArray(players.id, tracked.players));
    tracked.players = [];
  }
}

afterEach(async () => {
  __setAnalyticsAdapterForTests(null);
  await cleanupTracked();
});

async function createPlayer(overrides: Partial<typeof players.$inferInsert> = {}) {
  const id = randomUUID();
  tracked.players.push(id);
  await db.insert(players).values({
    id,
    handle: `voter-${id.slice(0, 8)}`,
    character: "ghost",
    ...overrides,
  });
  return id;
}

async function createCampaign(overrides: Partial<typeof campaigns.$inferInsert> = {}) {
  const startsAt = overrides.startsAt ?? new Date("2026-01-01T00:00:00Z");
  const endsAt = overrides.endsAt ?? new Date("2026-01-10T00:00:00Z");
  const votingEndsAt = overrides.votingEndsAt ?? new Date("2026-01-12T00:00:00Z");

  const [row] = await db
    .insert(campaigns)
    .values({
      brand: "Moonlight Soda",
      brief: "Draw a glowing bottle",
      link: "https://moonlight.example",
      prize: "$100",
      startsAt,
      endsAt,
      votingEndsAt,
      slots: 3,
      status: "voting",
      ...overrides,
    })
    .returning();

  if (!row) {
    throw new Error("Failed to insert campaign");
  }
  tracked.campaigns.push(row.id);
  return row;
}

async function createAd(
  campaignId: string,
  playerId: string,
  overrides: Partial<typeof adEntries.$inferInsert> = {},
) {
  const [row] = await db
    .insert(adEntries)
    .values({
      campaignId,
      playerId,
      strokes: makeFakeDrawing(1),
      moderationState: "approved",
      elo: 1000,
      pinned: false,
      ...overrides,
    })
    .returning();

  if (!row) {
    throw new Error("Failed to insert ad");
  }
  tracked.ads.push(row.id);
  return row;
}

describe("getDuel", () => {
  it("returns two approved ads as { adId, strokes } plus brand and brief, and no artist, Elo, count or player id", async () => {
    const campaign = await createCampaign({
      brand: "FizzPop",
      brief: "Fizzing stars",
      status: "voting",
    });
    const authorA = await createPlayer();
    const authorB = await createPlayer();
    const voter = await createPlayer();
    const adA = await createAd(campaign.id, authorA, { strokes: makeFakeDrawing(11), elo: 1200 });
    const adB = await createAd(campaign.id, authorB, { strokes: makeFakeDrawing(22), elo: 950 });

    const duel = await getDuel(db, voter, { campaignId: campaign.id }, () => 0.1);

    expect(duel.done).toBe(false);
    if (duel.done) return;

    expect(Object.keys(duel).sort()).toEqual(["brand", "brief", "done", "left", "right"]);
    expect(Object.keys(duel.left).sort()).toEqual(["adId", "strokes"]);
    expect(Object.keys(duel.right).sort()).toEqual(["adId", "strokes"]);
    expect(duel.brand).toBe("FizzPop");
    expect(duel.brief).toBe("Fizzing stars");
    expect([duel.left.adId, duel.right.adId].sort()).toEqual([adA.id, adB.id].sort());
  });

  it("is done when no pair remains, for 0 ads, 1 ad, only the voter's own ads, and every pair voted", async () => {
    const voter = await createPlayer();
    const authorA = await createPlayer();
    const authorB = await createPlayer();

    // 0 ads
    const c0 = await createCampaign({ status: "voting" });
    await expect(getDuel(db, voter, { campaignId: c0.id })).resolves.toEqual({ done: true });

    // 1 ad
    const c1 = await createCampaign({ status: "voting" });
    await createAd(c1.id, authorA);
    await expect(getDuel(db, voter, { campaignId: c1.id })).resolves.toEqual({ done: true });

    // Only voter's own ad + 1 other ad -> no pair without voter's own ad
    const cOwn = await createCampaign({ status: "voting" });
    await createAd(cOwn.id, voter);
    await createAd(cOwn.id, authorA);
    await expect(getDuel(db, voter, { campaignId: cOwn.id })).resolves.toEqual({ done: true });

    // Every pair voted
    const cAllVoted = await createCampaign({ status: "voting" });
    const ad1 = await createAd(cAllVoted.id, authorA);
    const ad2 = await createAd(cAllVoted.id, authorB);
    const pair = canonicalPair(ad1.id, ad2.id);
    await db.insert(votes).values({
      campaignId: cAllVoted.id,
      voterId: voter,
      adLowId: pair.low,
      adHighId: pair.high,
      winnerId: ad1.id,
    });
    await expect(getDuel(db, voter, { campaignId: cAllVoted.id })).resolves.toEqual({ done: true });
  });

  it("FORBIDDEN 'Voting is not open' outside voting, NOT_FOUND for an unknown campaign", async () => {
    const voter = await createPlayer();
    for (const status of ["draft", "live", "closed", "pinned"] as const) {
      const c = await createCampaign({ status });
      await expect(getDuel(db, voter, { campaignId: c.id })).rejects.toMatchObject({
        code: "FORBIDDEN",
        message: "Voting is not open",
      });
    }

    await expect(getDuel(db, voter, { campaignId: randomUUID() })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("never offers the voter's own ad or an unapproved or hidden ad", async () => {
    const campaign = await createCampaign({ status: "voting" });
    const voter = await createPlayer();
    const author1 = await createPlayer();
    const author2 = await createPlayer();
    const author3 = await createPlayer();
    const author4 = await createPlayer();

    await createAd(campaign.id, voter, { moderationState: "approved" });
    await createAd(campaign.id, author1, { moderationState: "pending" });
    await createAd(campaign.id, author2, { moderationState: "rejected" });
    await createAd(campaign.id, author3, { moderationState: "hidden" });
    const validA = await createAd(campaign.id, author4, { moderationState: "approved" });

    // Only one valid approved ad from someone else -> done
    await expect(getDuel(db, voter, { campaignId: campaign.id })).resolves.toEqual({ done: true });

    const author5 = await createPlayer();
    const validB = await createAd(campaign.id, author5, { moderationState: "approved" });
    const duel = await getDuel(db, voter, { campaignId: campaign.id });
    expect(duel.done).toBe(false);
    if (!duel.done) {
      expect([duel.left.adId, duel.right.adId].sort()).toEqual([validA.id, validB.id].sort());
    }
  });

  it("never offers a pair already voted, in either order", async () => {
    const campaign = await createCampaign({ status: "voting" });
    const voter = await createPlayer();
    const a1 = await createPlayer();
    const a2 = await createPlayer();
    const a3 = await createPlayer();

    const ad1 = await createAd(campaign.id, a1);
    const ad2 = await createAd(campaign.id, a2);
    const ad3 = await createAd(campaign.id, a3);

    // Vote on (ad1, ad2) and (ad1, ad3), leaving only (ad2, ad3)
    const p12 = canonicalPair(ad1.id, ad2.id);
    const p13 = canonicalPair(ad1.id, ad3.id);
    await db.insert(votes).values([
      {
        campaignId: campaign.id,
        voterId: voter,
        adLowId: p12.low,
        adHighId: p12.high,
        winnerId: ad1.id,
      },
      {
        campaignId: campaign.id,
        voterId: voter,
        adLowId: p13.low,
        adHighId: p13.high,
        winnerId: ad3.id,
      },
    ]);

    const duel = await getDuel(db, voter, { campaignId: campaign.id });
    expect(duel.done).toBe(false);
    if (!duel.done) {
      expect([duel.left.adId, duel.right.adId].sort()).toEqual([ad2.id, ad3.id].sort());
    }
  });

  it("prefers the ad with the fewest votes", async () => {
    const campaign = await createCampaign({ status: "voting" });
    const voter = await createPlayer();
    const otherVoter = await createPlayer();
    const a1 = await createPlayer();
    const a2 = await createPlayer();
    const a3 = await createPlayer();

    const ad1 = await createAd(campaign.id, a1, { elo: 1000 });
    const ad2 = await createAd(campaign.id, a2, { elo: 1000 });
    const ad3 = await createAd(campaign.id, a3, { elo: 1000 });

    // Give ad1 and ad2 one vote each from otherVoter; ad3 has 0 votes
    const p12 = canonicalPair(ad1.id, ad2.id);
    await db.insert(votes).values({
      campaignId: campaign.id,
      voterId: otherVoter,
      adLowId: p12.low,
      adHighId: p12.high,
      winnerId: ad1.id,
    });

    const duel = await getDuel(db, voter, { campaignId: campaign.id }, () => 0);
    expect(duel.done).toBe(false);
    if (!duel.done) {
      expect([duel.left.adId, duel.right.adId]).toContain(ad3.id);
    }
  });

  it("avoids skipped pair keys unless nothing else is eligible", async () => {
    const campaign = await createCampaign({ status: "voting" });
    const voter = await createPlayer();
    const a1 = await createPlayer();
    const a2 = await createPlayer();
    const a3 = await createPlayer();

    const ad1 = await createAd(campaign.id, a1, { elo: 1000 });
    const ad2 = await createAd(campaign.id, a2, { elo: 1000 });
    const ad3 = await createAd(campaign.id, a3, { elo: 1000 });

    const skipped12 = pairKey(ad1.id, ad2.id);
    const skipped13 = pairKey(ad1.id, ad3.id);

    const duel = await getDuel(
      db,
      voter,
      { campaignId: campaign.id, skip: [skipped12, skipped13] },
      () => 0,
    );
    expect(duel.done).toBe(false);
    if (!duel.done) {
      expect(pairKey(duel.left.adId, duel.right.adId)).toBe(pairKey(ad2.id, ad3.id));
    }

    // When all eligible pairs are skipped, still returns one
    const skipped23 = pairKey(ad2.id, ad3.id);
    const fallbackDuel = await getDuel(
      db,
      voter,
      { campaignId: campaign.id, skip: [skipped12, skipped13, skipped23] },
      () => 0,
    );
    expect(fallbackDuel.done).toBe(false);
  });
});

describe("castVote", () => {
  it("stores the canonical pair, the winner and the session voter, and updates both ratings by applyVote", async () => {
    const campaign = await createCampaign({ status: "voting" });
    const voter = await createPlayer();
    const a1 = await createPlayer();
    const a2 = await createPlayer();
    const ad1 = await createAd(campaign.id, a1, { elo: 1020 });
    const ad2 = await createAd(campaign.id, a2, { elo: 980 });

    await castVote(db, voter, {
      campaignId: campaign.id,
      winnerId: ad2.id,
      loserId: ad1.id,
    });

    const expectedPair = canonicalPair(ad1.id, ad2.id);
    const [voteRow] = await db
      .select()
      .from(votes)
      .where(and(eq(votes.campaignId, campaign.id), eq(votes.voterId, voter)));

    expect(voteRow).toBeDefined();
    expect(voteRow?.adLowId).toBe(expectedPair.low);
    expect(voteRow?.adHighId).toBe(expectedPair.high);
    expect(voteRow?.winnerId).toBe(ad2.id);
    expect(voteRow?.voterId).toBe(voter);

    const expectedElo = applyVote(980, 1020);
    const [updatedWinner] = await db
      .select({ elo: adEntries.elo })
      .from(adEntries)
      .where(eq(adEntries.id, ad2.id));
    const [updatedLoser] = await db
      .select({ elo: adEntries.elo })
      .from(adEntries)
      .where(eq(adEntries.id, ad1.id));

    expect(updatedWinner?.elo).toBe(expectedElo.winner);
    expect(updatedLoser?.elo).toBe(expectedElo.loser);
  });

  it("rejects a pair containing the voter's own ad: BAD_REQUEST, nothing changed", async () => {
    const campaign = await createCampaign({ status: "voting" });
    const voter = await createPlayer();
    const other = await createPlayer();
    const ownAd = await createAd(campaign.id, voter, { elo: 1000 });
    const otherAd = await createAd(campaign.id, other, { elo: 1000 });

    await expect(
      castVote(db, voter, {
        campaignId: campaign.id,
        winnerId: ownAd.id,
        loserId: otherAd.id,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const voteRows = await db.select().from(votes).where(eq(votes.campaignId, campaign.id));
    expect(voteRows).toHaveLength(0);
    const [ownRow] = await db
      .select({ elo: adEntries.elo })
      .from(adEntries)
      .where(eq(adEntries.id, ownAd.id));
    expect(ownRow?.elo).toBe(1000);
  });

  it("rejects an ad from another campaign, a pending ad and a hidden ad", async () => {
    const c1 = await createCampaign({ status: "voting" });
    const c2 = await createCampaign({ status: "voting" });
    const voter = await createPlayer();
    const a1 = await createPlayer();
    const a2 = await createPlayer();
    const a3 = await createPlayer();
    const a4 = await createPlayer();

    const validAd = await createAd(c1.id, a1, { moderationState: "approved" });
    const otherCampaignAd = await createAd(c2.id, a2, { moderationState: "approved" });
    const pendingAd = await createAd(c1.id, a3, { moderationState: "pending" });
    const hiddenAd = await createAd(c1.id, a4, { moderationState: "hidden" });

    for (const badId of [otherCampaignAd.id, pendingAd.id, hiddenAd.id, validAd.id]) {
      await expect(
        castVote(db, voter, {
          campaignId: c1.id,
          winnerId: validAd.id,
          loserId: badId,
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }

    const voteRows = await db.select().from(votes).where(eq(votes.voterId, voter));
    expect(voteRows).toHaveLength(0);
  });

  it("FORBIDDEN 'Voting is not open' when the campaign is not voting", async () => {
    const voter = await createPlayer();
    const a1 = await createPlayer();
    const a2 = await createPlayer();

    for (const status of ["draft", "live", "closed", "pinned"] as const) {
      const c = await createCampaign({ status });
      const ad1 = await createAd(c.id, a1);
      const ad2 = await createAd(c.id, a2);
      await expect(
        castVote(db, voter, { campaignId: c.id, winnerId: ad1.id, loserId: ad2.id }),
      ).rejects.toMatchObject({
        code: "FORBIDDEN",
        message: "Voting is not open",
      });
    }
  });

  it("a repeat of the same pair in either order is CONFLICT with no Elo change", async () => {
    const campaign = await createCampaign({ status: "voting" });
    const voter = await createPlayer();
    const a1 = await createPlayer();
    const a2 = await createPlayer();
    const ad1 = await createAd(campaign.id, a1, { elo: 1000 });
    const ad2 = await createAd(campaign.id, a2, { elo: 1000 });

    await castVote(db, voter, { campaignId: campaign.id, winnerId: ad1.id, loserId: ad2.id });
    const firstElo = applyVote(1000, 1000);

    await expect(
      castVote(db, voter, { campaignId: campaign.id, winnerId: ad2.id, loserId: ad1.id }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    const [r1] = await db
      .select({ elo: adEntries.elo })
      .from(adEntries)
      .where(eq(adEntries.id, ad1.id));
    const [r2] = await db
      .select({ elo: adEntries.elo })
      .from(adEntries)
      .where(eq(adEntries.id, ad2.id));
    expect(r1?.elo).toBe(firstElo.winner);
    expect(r2?.elo).toBe(firstElo.loser);
  });

  it("returns exactly { ok: true }", async () => {
    const campaign = await createCampaign({ status: "voting" });
    const voter = await createPlayer();
    const a1 = await createPlayer();
    const a2 = await createPlayer();
    const ad1 = await createAd(campaign.id, a1);
    const ad2 = await createAd(campaign.id, a2);

    const res = await castVote(db, voter, {
      campaignId: campaign.id,
      winnerId: ad1.id,
      loserId: ad2.id,
    });
    expect(res).toEqual({ ok: true });
    expect(Object.keys(res)).toEqual(["ok"]);
  });

  it("records one vote analytics event with the campaign id and no ad id", async () => {
    const captured: Array<{
      event: string;
      distinctId: string;
      properties?: Record<string, unknown>;
    }> = [];
    __setAnalyticsAdapterForTests({
      async capture(payload) {
        captured.push({
          event: payload.event,
          distinctId: payload.distinctId,
          properties: payload.properties,
        });
      },
      async getFeatureFlag() {
        return false;
      },
    });

    const campaign = await createCampaign({ status: "voting" });
    const voter = await createPlayer();
    const a1 = await createPlayer();
    const a2 = await createPlayer();
    const ad1 = await createAd(campaign.id, a1);
    const ad2 = await createAd(campaign.id, a2);

    await castVote(db, voter, { campaignId: campaign.id, winnerId: ad1.id, loserId: ad2.id });

    expect(captured).toEqual([
      {
        event: "vote",
        distinctId: voter,
        properties: { campaignId: campaign.id },
      },
    ]);
  });

  it("a failing analytics capture does not fail the vote", async () => {
    __setAnalyticsAdapterForTests({
      async capture() {
        throw new Error("PostHog unreachable");
      },
      async getFeatureFlag() {
        return false;
      },
    });

    const campaign = await createCampaign({ status: "voting" });
    const voter = await createPlayer();
    const a1 = await createPlayer();
    const a2 = await createPlayer();
    const ad1 = await createAd(campaign.id, a1);
    const ad2 = await createAd(campaign.id, a2);

    await expect(
      castVote(db, voter, { campaignId: campaign.id, winnerId: ad1.id, loserId: ad2.id }),
    ).resolves.toEqual({ ok: true });
  });

  it("two voters voting on overlapping pairs at once lose no update and do not deadlock", async () => {
    const campaign = await createCampaign({ status: "voting" });
    const voterA = await createPlayer();
    const voterB = await createPlayer();
    const p1 = await createPlayer();
    const p2 = await createPlayer();
    const p3 = await createPlayer();

    const ad1 = await createAd(campaign.id, p1, { elo: 1000 });
    const ad2 = await createAd(campaign.id, p2, { elo: 1000 });
    const ad3 = await createAd(campaign.id, p3, { elo: 1000 });

    const [resA, resB] = await Promise.all([
      castVote(db, voterA, { campaignId: campaign.id, winnerId: ad1.id, loserId: ad2.id }),
      castVote(db, voterB, { campaignId: campaign.id, winnerId: ad2.id, loserId: ad3.id }),
    ]);

    expect(resA).toEqual({ ok: true });
    expect(resB).toEqual({ ok: true });

    const [r1] = await db
      .select({ elo: adEntries.elo })
      .from(adEntries)
      .where(eq(adEntries.id, ad1.id));
    const [r2] = await db
      .select({ elo: adEntries.elo })
      .from(adEntries)
      .where(eq(adEntries.id, ad2.id));
    const [r3] = await db
      .select({ elo: adEntries.elo })
      .from(adEntries)
      .where(eq(adEntries.id, ad3.id));

    // Sum of all three ratings is conserved at 3000 regardless of lock acquisition order
    expect((r1?.elo ?? 0) + (r2?.elo ?? 0) + (r3?.elo ?? 0)).toBe(3000);
    // And both updates were applied: ad1 > 1000 and ad3 < 1000
    expect(r1?.elo).toBeGreaterThan(1000);
    expect(r3?.elo).toBeLessThan(1000);
  });

  it("P8: duplicate votes change Elo once under concurrent calls", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.boolean(), { minLength: 1, maxLength: 8 }),
        async (winnerIsFirstList) => {
          const campaign = await createCampaign({ status: "voting" });
          const voter = await createPlayer();
          const a1 = await createPlayer();
          const a2 = await createPlayer();
          const ad1 = await createAd(campaign.id, a1, { elo: 1000 });
          const ad2 = await createAd(campaign.id, a2, { elo: 1000 });

          const results = await Promise.allSettled(
            winnerIsFirstList.map((firstWins) =>
              castVote(db, voter, {
                campaignId: campaign.id,
                winnerId: firstWins ? ad1.id : ad2.id,
                loserId: firstWins ? ad2.id : ad1.id,
              }),
            ),
          );

          const fulfilled = results.filter((r) => r.status === "fulfilled");
          const rejected = results.filter((r) => r.status === "rejected");

          expect(fulfilled).toHaveLength(1);
          expect(rejected).toHaveLength(winnerIsFirstList.length - 1);
          for (const rej of rejected) {
            expect(rej.reason).toMatchObject({ code: "CONFLICT" });
          }

          const storedVotes = await db
            .select()
            .from(votes)
            .where(and(eq(votes.campaignId, campaign.id), eq(votes.voterId, voter)));
          expect(storedVotes).toHaveLength(1);

          const winnerId = storedVotes[0]?.winnerId;
          const expected = applyVote(1000, 1000);
          const [r1] = await db
            .select({ elo: adEntries.elo })
            .from(adEntries)
            .where(eq(adEntries.id, ad1.id));
          const [r2] = await db
            .select({ elo: adEntries.elo })
            .from(adEntries)
            .where(eq(adEntries.id, ad2.id));

          expect(r1?.elo).toBe(winnerId === ad1.id ? expected.winner : expected.loser);
          expect(r2?.elo).toBe(winnerId === ad2.id ? expected.winner : expected.loser);

          await cleanupTracked();
        },
      ),
      { numRuns: 25 },
    );
  });
});
