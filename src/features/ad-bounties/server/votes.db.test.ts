import { randomUUID } from "node:crypto";
import { duelSchema, ONE_SIDED_MIN_VOTES, VOTE_MIN_DUELS } from "@repo/shared/contract";
import { and, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import fc from "fast-check";
import type postgres from "postgres";
import { afterEach, describe, expect, it } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { __setAnalyticsAdapterForTests } from "~/server/analytics";
import { appCodeOf } from "~/server/api/app-error";
import { db } from "~/server/db";
import * as schema from "~/server/db/schema";
import { adEntries, voteIssuances, votes } from "~/server/db/schema";
import { canonicalPair, duelSides, pairKey } from "../lib/pairing";
import { rateDuel, START_RATING } from "../lib/ratings";
import { requestRows } from "../testing/db-fixtures";
import { pngHeader } from "../testing/image-headers";
import { castVote, getDuel, VOTE_CAP_PER_REQUEST, VOTE_ISSUE_TTL_MS } from "./votes";

const rows = requestRows();

afterEach(async () => {
  __setAnalyticsAdapterForTests(null);
  await rows.cleanup();
});

const ratingOf = async (adId: string) => {
  const [row] = await db
    .select({ mu: adEntries.mu, sigma: adEntries.sigma })
    .from(adEntries)
    .where(eq(adEntries.id, adId));
  return row;
};

describe("getDuel", () => {
  it("returns the contract duel with description, referenceImage and requesterName, and no artist, rating or count", async () => {
    const campaign = await rows.campaign(
      {
        description: "Draw a glowing bottle",
        requesterName: "Moonlight Soda",
        status: "voting",
      },
      {
        image: {
          contentType: "image/png",
          bytes: pngHeader(400, 300),
          altText: "A bottle that glows",
        },
      },
    );
    const adA = await rows.ad(campaign.id, undefined, {
      strokes: makeFakeDrawing(11),
      mu: 28,
      sigma: 6,
    });
    const adB = await rows.ad(campaign.id, undefined, {
      strokes: makeFakeDrawing(22),
      mu: 22,
      sigma: 7,
    });
    const voter = await rows.player();

    const duel = await getDuel(db, voter, { campaignId: campaign.id }, () => 0.1);

    expect(duelSchema.parse(duel)).toEqual(duel);
    expect(duel.done).toBe(false);
    if (duel.done) return;

    expect(Object.keys(duel).sort()).toEqual([
      "campaignId",
      "description",
      "done",
      "left",
      "referenceImage",
      "requesterName",
      "right",
    ]);
    expect(Object.keys(duel.left).sort()).toEqual(["adId", "frame", "strokes"]);
    expect(Object.keys(duel.right).sort()).toEqual(["adId", "frame", "strokes"]);
    expect(duel.campaignId).toBe(campaign.id);
    expect(duel.description).toBe("Draw a glowing bottle");
    expect(duel.requesterName).toBe("Moonlight Soda");
    expect(duel.referenceImage).toEqual({
      url: `/api/requests/${campaign.id}/reference`,
      alt: "A bottle that glows",
    });

    const expectedSides = duelSides(voter, adA.id, adB.id);
    expect(duel.left.adId).toBe(expectedSides.left);
    expect(duel.right.adId).toBe(expectedSides.right);
  });

  it("returns null referenceImage and requesterName for a team Request without a picture", async () => {
    const campaign = await rows.campaign({
      requesterName: null,
      link: null,
      status: "voting",
    });
    await rows.ad(campaign.id);
    await rows.ad(campaign.id);
    const voter = await rows.player();

    const duel = await getDuel(db, voter, { campaignId: campaign.id }, () => 0.2);

    expect(duelSchema.parse(duel)).toEqual(duel);
    expect(duel.done).toBe(false);
    if (duel.done) return;
    expect(duel.referenceImage).toBeNull();
    expect(duel.requesterName).toBeNull();
  });

  it("is done for 0 drawings, 1 drawing, only the voter's own + 1 other, and every pair voted", async () => {
    const voter = await rows.player();

    const c0 = await rows.campaign({ status: "voting" });
    await expect(getDuel(db, voter, { campaignId: c0.id })).resolves.toEqual({ done: true });

    const c1 = await rows.campaign({ status: "voting" });
    await rows.ad(c1.id);
    await expect(getDuel(db, voter, { campaignId: c1.id })).resolves.toEqual({ done: true });

    const cOwn = await rows.campaign({ status: "voting" });
    await rows.ad(cOwn.id, voter);
    await rows.ad(cOwn.id);
    await expect(getDuel(db, voter, { campaignId: cOwn.id })).resolves.toEqual({ done: true });

    const cAllVoted = await rows.campaign({ status: "voting" });
    const ad1 = await rows.ad(cAllVoted.id);
    const ad2 = await rows.ad(cAllVoted.id);
    await rows.vote(cAllVoted.id, voter, ad1.id, ad2.id);
    await expect(getDuel(db, voter, { campaignId: cAllVoted.id })).resolves.toEqual({ done: true });
  });

  it("returns done when every drawing below VOTE_MIN_DUELS is the voter's own", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const voter = await rows.player();
    await rows.ad(campaign.id, voter); // 0 duels, voter's own
    const adA = await rows.ad(campaign.id);
    const adB = await rows.ad(campaign.id);

    // Give adA and adB VOTE_MIN_DUELS counted duels via distinct voters
    for (let i = 0; i < VOTE_MIN_DUELS; i += 1) {
      const otherVoter = await rows.player();
      await rows.vote(campaign.id, otherVoter, adA.id, adB.id);
    }

    await expect(getDuel(db, voter, { campaignId: campaign.id })).resolves.toEqual({ done: true });
  });

  it("blocks drawings at VOTE_MIN_DUELS when a late drawing is approved", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const voter = await rows.player();
    const adA = await rows.ad(campaign.id);
    const adB = await rows.ad(campaign.id);
    const adC = await rows.ad(campaign.id);

    // Give adA, adB, adC at least VOTE_MIN_DUELS counted duels
    for (let i = 0; i < VOTE_MIN_DUELS; i += 1) {
      const otherVoter = await rows.player();
      await rows.vote(campaign.id, otherVoter, adA.id, adB.id);
      await rows.vote(campaign.id, otherVoter, adB.id, adC.id);
      await rows.vote(campaign.id, otherVoter, adA.id, adC.id);
    }

    // Late drawing approved during voting with 0 duels
    const lateAd = await rows.ad(campaign.id);

    const duel = await getDuel(db, voter, { campaignId: campaign.id }, () => 0);
    expect(duel.done).toBe(false);
    if (!duel.done) {
      expect([duel.left.adId, duel.right.adId]).toContain(lateAd.id);
    }
  });

  it("drops a one-sided voter's votes from duel counts while still excluding pairs they voted", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const oneSided = await rows.player();
    const honestVoter = await rows.player();

    // 6 drawings -> 15 pairs; one-sided voter taps "left" on 10 pairs involving ad0..ad4
    const ads = await Promise.all(Array.from({ length: 6 }, () => rows.ad(campaign.id)));
    const a0 = ads[0];
    const a1 = ads[1];
    if (!a0 || !a1) throw new Error("expected 6 ads");

    // Give a0..a4 ONE_SIDED_MIN_VOTES all-left votes from oneSided (none should count)
    const pairs: [string, string][] = [];
    for (let i = 0; i < 5; i += 1) {
      for (let j = i + 1; j < 5; j += 1) {
        const ai = ads[i];
        const aj = ads[j];
        if (ai && aj) pairs.push([ai.id, aj.id]);
      }
    }
    expect(pairs).toHaveLength(ONE_SIDED_MIN_VOTES);
    for (const [x, y] of pairs) {
      const sides = duelSides(oneSided, x, y);
      await rows.vote(campaign.id, oneSided, sides.left, sides.right, "left");
    }

    // Give a0 and a1 VOTE_MIN_DUELS honest duels, while a2..a5 have 0 counted duels
    for (let i = 0; i < VOTE_MIN_DUELS; i += 1) {
      await rows.vote(campaign.id, await rows.player(), a0.id, a1.id);
    }

    // Honest voter should never get (a0, a1) because a2..a5 have 0 counted duels
    const honestDuel = await getDuel(db, honestVoter, { campaignId: campaign.id }, () => 0);
    expect(honestDuel.done).toBe(false);
    if (!honestDuel.done) {
      expect(pairKey(honestDuel.left.adId, honestDuel.right.adId)).not.toBe(pairKey(a0.id, a1.id));
    }

    // One-sided voter still cannot re-vote any of their 10 voted pairs
    const votedByOneSided = new Set(pairs.map(([x, y]) => pairKey(x, y)));
    const nextForOneSided = await getDuel(db, oneSided, { campaignId: campaign.id }, () => 0);
    expect(nextForOneSided.done).toBe(false);
    if (!nextForOneSided.done) {
      expect(
        votedByOneSided.has(pairKey(nextForOneSided.left.adId, nextForOneSided.right.adId)),
      ).toBe(false);
    }
  });

  it("rejects outside voting with request_not_open and NOT_FOUND for an unknown Request", async () => {
    const voter = await rows.player();
    for (const status of ["draft", "live", "closed", "pinned"] as const) {
      const c = await rows.campaign({ status });
      const err = await getDuel(db, voter, { campaignId: c.id }).catch((e: unknown) => e);
      expect(appCodeOf(err)).toBe("request_not_open");
      expect(err).toMatchObject({ code: "CONFLICT" });
    }

    await expect(getDuel(db, voter, { campaignId: randomUUID() })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("never offers the voter's own, pending, rejected or hidden drawing", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const voter = await rows.player();

    await rows.ad(campaign.id, voter, { moderationState: "approved" });
    await rows.ad(campaign.id, undefined, { moderationState: "pending" });
    await rows.ad(campaign.id, undefined, { moderationState: "rejected" });
    await rows.ad(campaign.id, undefined, { moderationState: "hidden" });
    const validA = await rows.ad(campaign.id, undefined, { moderationState: "approved" });

    await expect(getDuel(db, voter, { campaignId: campaign.id })).resolves.toEqual({ done: true });

    const validB = await rows.ad(campaign.id, undefined, { moderationState: "approved" });
    const duel = await getDuel(db, voter, { campaignId: campaign.id });
    expect(duel.done).toBe(false);
    if (!duel.done) {
      expect([duel.left.adId, duel.right.adId].sort()).toEqual([validA.id, validB.id].sort());
    }
  });

  it("never offers a pair already voted, in either order", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const voter = await rows.player();
    const ad1 = await rows.ad(campaign.id);
    const ad2 = await rows.ad(campaign.id);
    const ad3 = await rows.ad(campaign.id);

    await rows.vote(campaign.id, voter, ad1.id, ad2.id);
    await rows.vote(campaign.id, voter, ad3.id, ad1.id);

    const duel = await getDuel(db, voter, { campaignId: campaign.id });
    expect(duel.done).toBe(false);
    if (!duel.done) {
      expect([duel.left.adId, duel.right.adId].sort()).toEqual([ad2.id, ad3.id].sort());
    }
  });

  it("avoids skipped pair keys unless nothing else is eligible", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const voter = await rows.player();
    const ad1 = await rows.ad(campaign.id);
    const ad2 = await rows.ad(campaign.id);
    const ad3 = await rows.ad(campaign.id);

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

/** Issues the pair to the voter when both drawings exist, then casts. */
async function castIssued(voter: string, input: Parameters<typeof castVote>[2]) {
  const found = await db
    .select({ id: adEntries.id })
    .from(adEntries)
    .where(inArray(adEntries.id, [input.winnerId, input.loserId]));
  if (found.length === 2) {
    await rows.issue(input.campaignId, voter, input.winnerId, input.loserId);
  }
  return castVote(db, voter, input);
}

describe("castVote", () => {
  it("stores canonical pair, winner, voter and duelSides winner_side, and updates mu and sigma by rateDuel", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const voter = await rows.player();
    const ad1 = await rows.ad(campaign.id, undefined, { mu: 26, sigma: 7 });
    const ad2 = await rows.ad(campaign.id, undefined, { mu: 24, sigma: 8 });

    await castIssued(voter, {
      campaignId: campaign.id,
      winnerId: ad2.id,
      loserId: ad1.id,
    });

    const expectedPair = canonicalPair(ad1.id, ad2.id);
    const expectedSide = duelSides(voter, ad2.id, ad1.id).left === ad2.id ? "left" : "right";
    const [voteRow] = await db
      .select()
      .from(votes)
      .where(and(eq(votes.campaignId, campaign.id), eq(votes.voterId, voter)));

    expect(voteRow).toBeDefined();
    expect(voteRow?.adLowId).toBe(expectedPair.low);
    expect(voteRow?.adHighId).toBe(expectedPair.high);
    expect(voteRow?.winnerId).toBe(ad2.id);
    expect(voteRow?.voterId).toBe(voter);
    expect(voteRow?.winnerSide).toBe(expectedSide);

    const expected = rateDuel({ mu: 24, sigma: 8 }, { mu: 26, sigma: 7 });
    const updatedWinner = await ratingOf(ad2.id);
    const updatedLoser = await ratingOf(ad1.id);

    expect(updatedWinner?.mu).toBeCloseTo(expected.winner.mu, 10);
    expect(updatedWinner?.sigma).toBeCloseTo(expected.winner.sigma, 10);
    expect(updatedLoser?.mu).toBeCloseTo(expected.loser.mu, 10);
    expect(updatedLoser?.sigma).toBeCloseTo(expected.loser.sigma, 10);
  });

  it("rejects a pair containing the voter's own drawing with BAD_REQUEST and changes nothing", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const voter = await rows.player();
    const ownAd = await rows.ad(campaign.id, voter);
    const otherAd = await rows.ad(campaign.id);

    await expect(
      castIssued(voter, { campaignId: campaign.id, winnerId: ownAd.id, loserId: otherAd.id }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const storedVotes = await db.select().from(votes).where(eq(votes.campaignId, campaign.id));
    expect(storedVotes).toHaveLength(0);
    const ownRating = await ratingOf(ownAd.id);
    expect(ownRating?.mu).toBeCloseTo(START_RATING.mu, 10);
    expect(ownRating?.sigma).toBeCloseTo(START_RATING.sigma, 10);
  });

  it("rejects a drawing from another Request, a pending, rejected or hidden drawing, or identical ids", async () => {
    const c1 = await rows.campaign({ status: "voting" });
    const c2 = await rows.campaign({ status: "voting" });
    const voter = await rows.player();

    const validAd = await rows.ad(c1.id, undefined, { moderationState: "approved" });
    const otherCampaignAd = await rows.ad(c2.id, undefined, { moderationState: "approved" });
    const pendingAd = await rows.ad(c1.id, undefined, { moderationState: "pending" });
    const rejectedAd = await rows.ad(c1.id, undefined, { moderationState: "rejected" });
    const hiddenAd = await rows.ad(c1.id, undefined, { moderationState: "hidden" });

    for (const badId of [
      otherCampaignAd.id,
      pendingAd.id,
      rejectedAd.id,
      hiddenAd.id,
      validAd.id,
    ]) {
      await expect(
        castIssued(voter, { campaignId: c1.id, winnerId: validAd.id, loserId: badId }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }

    const storedVotes = await db.select().from(votes).where(eq(votes.voterId, voter));
    expect(storedVotes).toHaveLength(0);
  });

  it("rejects outside voting with request_not_open and NOT_FOUND for an unknown Request", async () => {
    const voter = await rows.player();
    for (const status of ["draft", "live", "closed", "pinned"] as const) {
      const c = await rows.campaign({ status });
      const ad1 = await rows.ad(c.id);
      const ad2 = await rows.ad(c.id);
      const err = await castIssued(voter, {
        campaignId: c.id,
        winnerId: ad1.id,
        loserId: ad2.id,
      }).catch((e: unknown) => e);
      expect(appCodeOf(err)).toBe("request_not_open");
      expect(err).toMatchObject({ code: "CONFLICT" });
    }

    await expect(
      castIssued(voter, {
        campaignId: randomUUID(),
        winnerId: randomUUID(),
        loserId: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("a repeat of the same pair in either order is CONFLICT with no rating change", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const voter = await rows.player();
    const ad1 = await rows.ad(campaign.id);
    const ad2 = await rows.ad(campaign.id);

    await castIssued(voter, { campaignId: campaign.id, winnerId: ad1.id, loserId: ad2.id });
    const first = rateDuel(START_RATING, START_RATING);

    await expect(
      castIssued(voter, { campaignId: campaign.id, winnerId: ad2.id, loserId: ad1.id }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    const r1 = await ratingOf(ad1.id);
    const r2 = await ratingOf(ad2.id);
    expect(r1?.mu).toBeCloseTo(first.winner.mu, 10);
    expect(r1?.sigma).toBeCloseTo(first.winner.sigma, 10);
    expect(r2?.mu).toBeCloseTo(first.loser.mu, 10);
    expect(r2?.sigma).toBeCloseTo(first.loser.sigma, 10);
  });

  it("returns exactly { ok: true }", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const voter = await rows.player();
    const ad1 = await rows.ad(campaign.id);
    const ad2 = await rows.ad(campaign.id);

    const res = await castIssued(voter, {
      campaignId: campaign.id,
      winnerId: ad1.id,
      loserId: ad2.id,
    });
    expect(res).toEqual({ ok: true });
    expect(Object.keys(res)).toEqual(["ok"]);
  });

  it("records one vote analytics event with the Request id and no drawing id", async () => {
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

    const campaign = await rows.campaign({ status: "voting" });
    const voter = await rows.player();
    const ad1 = await rows.ad(campaign.id);
    const ad2 = await rows.ad(campaign.id);

    await castIssued(voter, { campaignId: campaign.id, winnerId: ad1.id, loserId: ad2.id });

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

    const campaign = await rows.campaign({ status: "voting" });
    const voter = await rows.player();
    const ad1 = await rows.ad(campaign.id);
    const ad2 = await rows.ad(campaign.id);

    await expect(
      castIssued(voter, { campaignId: campaign.id, winnerId: ad1.id, loserId: ad2.id }),
    ).resolves.toEqual({ ok: true });
  });

  it("two voters voting on overlapping pairs at once lose no update and do not deadlock", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const voterA = await rows.player();
    const voterB = await rows.player();
    const ad1 = await rows.ad(campaign.id);
    const ad2 = await rows.ad(campaign.id);
    const ad3 = await rows.ad(campaign.id);

    // allSettled: a rejection must not leave the other vote in flight while afterEach cleans up.
    const [resA, resB] = await Promise.allSettled([
      castIssued(voterA, { campaignId: campaign.id, winnerId: ad1.id, loserId: ad2.id }),
      castIssued(voterB, { campaignId: campaign.id, winnerId: ad2.id, loserId: ad3.id }),
    ]);

    expect(resA).toEqual({ status: "fulfilled", value: { ok: true } });
    expect(resB).toEqual({ status: "fulfilled", value: { ok: true } });

    const r1 = await ratingOf(ad1.id);
    const r2 = await ratingOf(ad2.id);
    const r3 = await ratingOf(ad3.id);

    // Compute both valid serializations (A then B, or B then A)
    const ab1 = rateDuel(START_RATING, START_RATING);
    const ab2 = rateDuel(ab1.loser, START_RATING);
    const orderAB = { r1: ab1.winner, r2: ab2.winner, r3: ab2.loser };

    const ba1 = rateDuel(START_RATING, START_RATING);
    const ba2 = rateDuel(START_RATING, ba1.winner);
    const orderBA = { r1: ba2.winner, r2: ba2.loser, r3: ba1.loser };

    const close = (a: number | undefined, b: number) => a !== undefined && Math.abs(a - b) < 1e-9;
    const matchesAB =
      close(r1?.mu, orderAB.r1.mu) &&
      close(r2?.mu, orderAB.r2.mu) &&
      close(r3?.mu, orderAB.r3.mu) &&
      close(r2?.sigma, orderAB.r2.sigma);
    const matchesBA =
      close(r1?.mu, orderBA.r1.mu) &&
      close(r2?.mu, orderBA.r2.mu) &&
      close(r3?.mu, orderBA.r3.mu) &&
      close(r2?.sigma, orderBA.r2.sigma);

    expect(matchesAB || matchesBA).toBe(true);
  });

  it("P12: duplicate votes rate once under concurrent calls", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.boolean(), { minLength: 1, maxLength: 8 }),
        async (winnerIsFirstList) => {
          const campaign = await rows.campaign({ status: "voting" });
          const voter = await rows.player();
          const ad1 = await rows.ad(campaign.id);
          const ad2 = await rows.ad(campaign.id);

          const results = await Promise.allSettled(
            winnerIsFirstList.map((firstWins) =>
              castIssued(voter, {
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
          const expected = rateDuel(START_RATING, START_RATING);
          const r1 = await ratingOf(ad1.id);
          const r2 = await ratingOf(ad2.id);

          const exp1 = winnerId === ad1.id ? expected.winner : expected.loser;
          const exp2 = winnerId === ad2.id ? expected.winner : expected.loser;
          expect(r1?.mu).toBeCloseTo(exp1.mu, 10);
          expect(r1?.sigma).toBeCloseTo(exp1.sigma, 10);
          expect(r2?.mu).toBeCloseTo(exp2.mu, 10);
          expect(r2?.sigma).toBeCloseTo(exp2.sigma, 10);

          await rows.cleanup();
        },
      ),
      { numRuns: 25 },
    );
  });

  it("handles concurrent distinct voters on overlapping pairs without deadlocking", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const adX = await rows.ad(campaign.id);
    const adY = await rows.ad(campaign.id);
    const adZ = await rows.ad(campaign.id);
    const voters = await Promise.all(Array.from({ length: 12 }, () => rows.player()));

    // allSettled: a rejection must not leave the other votes in flight while afterEach cleans up.
    const outcomes = await Promise.allSettled(
      voters.map((voter, idx) =>
        castIssued(voter, {
          campaignId: campaign.id,
          winnerId: idx % 2 === 0 ? adX.id : adY.id,
          loserId: idx % 3 === 0 ? adZ.id : idx % 2 === 0 ? adY.id : adX.id,
        }),
      ),
    );

    expect(outcomes.filter((o) => o.status === "rejected")).toEqual([]);
    const stored = await db.select().from(votes).where(eq(votes.campaignId, campaign.id));
    expect(stored).toHaveLength(12);
  });

  it("does not wait on another voter's open issuance insert, whose FK check holds FOR KEY SHARE on both drawings", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const voter = await rows.player();
    const other = await rows.player();
    const ad1 = await rows.ad(campaign.id);
    const ad2 = await rows.ad(campaign.id);
    await rows.issue(campaign.id, voter, ad1.id, ad2.id);

    let pending: Promise<unknown> = Promise.resolve();
    const outcome = await db.transaction(async (tx) => {
      // getDuel's insert: its FK checks take FOR KEY SHARE on both ad_entries rows until commit.
      await tx
        .insert(voteIssuances)
        .values({ voterId: other, campaignId: campaign.id, leftAdId: ad1.id, rightAdId: ad2.id });
      const cast = castVote(db, voter, {
        campaignId: campaign.id,
        winnerId: ad1.id,
        loserId: ad2.id,
      });
      pending = cast.catch(() => undefined);
      return Promise.race([
        cast,
        new Promise<"blocked">((resolve) => setTimeout(() => resolve("blocked"), 1_000)),
      ]);
    });
    await pending;

    expect(outcome).toEqual({ ok: true });
  });
});

describe("getDuel query shape", () => {
  it("loads drawing strokes only for the two chosen entries and never reads the vote rows of the whole Request", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const ads = await Promise.all(Array.from({ length: 4 }, () => rows.ad(campaign.id)));
    const voter = await rows.player();
    const other = await rows.player();
    const [a, b] = ads;
    if (!a || !b) throw new Error("expected ads");
    await rows.vote(campaign.id, other, a.id, b.id);

    const statements: string[] = [];
    const conn = (globalThis as unknown as { conn: postgres.Sql }).conn;
    const logged = drizzle(conn, {
      schema,
      logger: { logQuery: (query) => statements.push(query) },
    });
    const duel = await getDuel(logged, voter, { campaignId: campaign.id }, () => 0.1);

    expect(duel.done).toBe(false);
    const strokeQueries = statements.filter((statement) => statement.includes('"strokes"'));
    expect(strokeQueries).toHaveLength(1);
    expect(strokeQueries[0]).toContain('"ad_entries"."id" in');
    const voteReads = statements.filter((statement) => statement.includes('from "votes"'));
    expect(voteReads.length).toBeGreaterThan(0);
    for (const statement of voteReads) {
      expect(statement.includes("group by") || statement.includes('"votes"."voter_id" = $')).toBe(
        true,
      );
    }
  });
});

describe("issued pairs and the vote cap", () => {
  const setup = async (adCount = 2) => {
    const campaign = await rows.campaign({ status: "voting" });
    const voter = await rows.player();
    const ads = await Promise.all(Array.from({ length: adCount }, () => rows.ad(campaign.id)));
    return { campaign, voter, ads };
  };

  it("getDuel records the pair it returns as issued to the voter", async () => {
    const { campaign, voter } = await setup();
    const duel = await getDuel(db, voter, { campaignId: campaign.id });
    expect(duel.done).toBe(false);
    if (duel.done) return;
    const issued = await db
      .select()
      .from(voteIssuances)
      .where(and(eq(voteIssuances.campaignId, campaign.id), eq(voteIssuances.voterId, voter)));
    expect(issued).toHaveLength(1);
    expect(issued[0]?.leftAdId).toBe(duel.left.adId);
    expect(issued[0]?.rightAdId).toBe(duel.right.adId);
  });

  it("getDuel does not add a second issuance while an unexpired one exists for the same pair", async () => {
    const { campaign, voter } = await setup();
    await getDuel(db, voter, { campaignId: campaign.id });
    await getDuel(db, voter, { campaignId: campaign.id });
    const issued = await db.select().from(voteIssuances).where(eq(voteIssuances.voterId, voter));
    expect(issued).toHaveLength(1);
  });

  it("getDuel issues the pair again when the earlier issuance has expired", async () => {
    const { campaign, voter, ads } = await setup();
    const [a, b] = ads;
    if (!a || !b) throw new Error("expected ads");
    await rows.issue(campaign.id, voter, a.id, b.id, VOTE_ISSUE_TTL_MS + 60_000);
    await getDuel(db, voter, { campaignId: campaign.id });
    const issued = await db.select().from(voteIssuances).where(eq(voteIssuances.voterId, voter));
    expect(issued).toHaveLength(1);
    expect(issued[0]?.issuedAt.getTime()).toBeGreaterThan(Date.now() - 60_000);
  });

  it("getDuel issues nothing when it answers done", async () => {
    const { campaign, voter } = await setup(1);
    await getDuel(db, voter, { campaignId: campaign.id });
    const issued = await db.select().from(voteIssuances).where(eq(voteIssuances.voterId, voter));
    expect(issued).toHaveLength(0);
  });

  it("votes.cast refuses a pair never issued with pair_not_issued and stores nothing", async () => {
    const { campaign, voter, ads } = await setup();
    const [a, b] = ads;
    if (!a || !b) throw new Error("expected ads");
    const err = await castVote(db, voter, {
      campaignId: campaign.id,
      winnerId: a.id,
      loserId: b.id,
    }).catch((e: unknown) => e);
    expect(appCodeOf(err)).toBe("pair_not_issued");
    const stored = await db.select().from(votes).where(eq(votes.voterId, voter));
    expect(stored).toHaveLength(0);
  });

  it("accepts an issued pair in either winner order", async () => {
    const { campaign, voter, ads } = await setup();
    const [a, b] = ads;
    if (!a || !b) throw new Error("expected ads");
    await rows.issue(campaign.id, voter, a.id, b.id);
    await expect(
      castVote(db, voter, { campaignId: campaign.id, winnerId: b.id, loserId: a.id }),
    ).resolves.toEqual({ ok: true });
  });

  it("refuses a pair issued to another voter", async () => {
    const { campaign, voter, ads } = await setup();
    const [a, b] = ads;
    if (!a || !b) throw new Error("expected ads");
    const other = await rows.player();
    await rows.issue(campaign.id, other, a.id, b.id);
    const err = await castVote(db, voter, {
      campaignId: campaign.id,
      winnerId: a.id,
      loserId: b.id,
    }).catch((e: unknown) => e);
    expect(appCodeOf(err)).toBe("pair_not_issued");
  });

  it("refuses an issue older than the hour and accepts one just inside it", async () => {
    const { campaign, voter, ads } = await setup();
    const [a, b] = ads;
    if (!a || !b) throw new Error("expected ads");
    await rows.issue(campaign.id, voter, a.id, b.id, VOTE_ISSUE_TTL_MS + 60_000);
    const err = await castVote(db, voter, {
      campaignId: campaign.id,
      winnerId: a.id,
      loserId: b.id,
    }).catch((e: unknown) => e);
    expect(appCodeOf(err)).toBe("pair_not_issued");
    await rows.issue(campaign.id, voter, a.id, b.id, VOTE_ISSUE_TTL_MS - 60_000);
    await expect(
      castVote(db, voter, { campaignId: campaign.id, winnerId: a.id, loserId: b.id }),
    ).resolves.toEqual({ ok: true });
  });

  it("getDuel deletes this voter's expired issues", async () => {
    const { campaign, voter, ads } = await setup();
    const [a, b] = ads;
    if (!a || !b) throw new Error("expected ads");
    await rows.issue(campaign.id, voter, a.id, b.id, VOTE_ISSUE_TTL_MS + 60_000);
    await getDuel(db, voter, { campaignId: campaign.id });
    const issued = await db.select().from(voteIssuances).where(eq(voteIssuances.voterId, voter));
    expect(issued.every((row) => Date.now() - row.issuedAt.getTime() < VOTE_ISSUE_TTL_MS)).toBe(
      true,
    );
  });

  it("a repeat of a voted pair stays CONFLICT, not pair_not_issued", async () => {
    const { campaign, voter, ads } = await setup();
    const [a, b] = ads;
    if (!a || !b) throw new Error("expected ads");
    await rows.issue(campaign.id, voter, a.id, b.id);
    await castVote(db, voter, { campaignId: campaign.id, winnerId: a.id, loserId: b.id });
    await expect(
      castVote(db, voter, { campaignId: campaign.id, winnerId: b.id, loserId: a.id }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("accepts exactly VOTE_CAP_PER_REQUEST votes, then vote_cap_reached, and getDuel answers done", async () => {
    const { campaign, voter, ads } = await setup(7);
    const pairs: [string, string][] = [];
    for (let i = 0; i < ads.length; i += 1) {
      for (let j = i + 1; j < ads.length; j += 1) {
        const x = ads[i];
        const y = ads[j];
        if (x && y) pairs.push([x.id, y.id]);
      }
    }
    expect(pairs.length).toBeGreaterThan(VOTE_CAP_PER_REQUEST);
    for (const [x, y] of pairs) await rows.issue(campaign.id, voter, x, y);
    for (const [x, y] of pairs.slice(0, VOTE_CAP_PER_REQUEST)) {
      await castVote(db, voter, { campaignId: campaign.id, winnerId: x, loserId: y });
    }
    const extra = pairs[VOTE_CAP_PER_REQUEST];
    if (!extra) throw new Error("expected a 16th pair");
    const err = await castVote(db, voter, {
      campaignId: campaign.id,
      winnerId: extra[0],
      loserId: extra[1],
    }).catch((e: unknown) => e);
    expect(appCodeOf(err)).toBe("vote_cap_reached");
    const stored = await db.select().from(votes).where(eq(votes.voterId, voter));
    expect(stored).toHaveLength(VOTE_CAP_PER_REQUEST);
    await expect(getDuel(db, voter, { campaignId: campaign.id })).resolves.toEqual({ done: true });
  });

  it("the cap counts per Request, so a second Request still takes votes", async () => {
    const { campaign, voter, ads } = await setup(7);
    const pairs: [string, string][] = [];
    for (let i = 0; i < ads.length; i += 1) {
      for (let j = i + 1; j < ads.length; j += 1) {
        const x = ads[i];
        const y = ads[j];
        if (x && y) pairs.push([x.id, y.id]);
      }
    }
    for (const [x, y] of pairs.slice(0, VOTE_CAP_PER_REQUEST)) {
      await rows.vote(campaign.id, voter, x, y);
    }
    const other = await rows.campaign({ status: "voting" });
    const c = await rows.ad(other.id);
    const d = await rows.ad(other.id);
    await rows.issue(other.id, voter, c.id, d.id);
    await expect(
      castVote(db, voter, { campaignId: other.id, winnerId: c.id, loserId: d.id }),
    ).resolves.toEqual({ ok: true });
  });

  it("concurrent casts by one voter never pass the cap", async () => {
    const { campaign, voter, ads } = await setup(8);
    const pairs: [string, string][] = [];
    for (let i = 0; i < ads.length; i += 1) {
      for (let j = i + 1; j < ads.length; j += 1) {
        const x = ads[i];
        const y = ads[j];
        if (x && y) pairs.push([x.id, y.id]);
      }
    }
    for (const [x, y] of pairs) await rows.issue(campaign.id, voter, x, y);
    await Promise.allSettled(
      pairs
        .slice(0, VOTE_CAP_PER_REQUEST + 5)
        .map(([x, y]) => castVote(db, voter, { campaignId: campaign.id, winnerId: x, loserId: y })),
    );
    const stored = await db.select().from(votes).where(eq(votes.voterId, voter));
    expect(stored.length).toBeLessThanOrEqual(VOTE_CAP_PER_REQUEST);
  });
});

describe("a vote's ads belong to its campaign", () => {
  it("rejects a vote whose ad belongs to another campaign", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const other = await rows.campaign({ status: "voting" });
    const inCampaign = await rows.ad(campaign.id);
    const otherAd = await rows.ad(other.id);
    const voter = await rows.player();
    await expect(rows.vote(campaign.id, voter, inCampaign.id, otherAd.id)).rejects.toMatchObject({
      cause: { code: "23503" },
    });
  });

  it("accepts a vote between two ads of its campaign", async () => {
    const campaign = await rows.campaign({ status: "voting" });
    const a = await rows.ad(campaign.id);
    const b = await rows.ad(campaign.id);
    const voter = await rows.player();
    await expect(rows.vote(campaign.id, voter, a.id, b.id)).resolves.toMatchObject({
      campaignId: campaign.id,
    });
  });
});
