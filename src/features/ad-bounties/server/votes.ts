import { type Duel, ONE_SIDED_MIN_VOTES, VOTE_MIN_DUELS } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import {
  and,
  asc,
  count,
  countDistinct,
  eq,
  gte,
  inArray,
  lt,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import type { Tx } from "~/features/points";
import { trackServer } from "~/server/analytics";
import { appError } from "~/server/api/app-error";
import type { Db } from "~/server/db";
import { isUniqueViolation } from "~/server/db/errors";
import { adEntries, campaignImages, campaigns, voteIssuances, votes } from "~/server/db/schema";
import { canonicalPair, duelSides, pairKey, pickDuel } from "../lib/pairing";
import { rateDuel } from "../lib/ratings";

/** Most votes one voter may cast in one Request (requirement 5.12). */
export const VOTE_CAP_PER_REQUEST = 15;
/** How long a pair shown by `votes.duel` stays castable (requirement 5.13). */
export const VOTE_ISSUE_TTL_MS = 60 * 60 * 1000;

function requireVotingCampaign<T extends { status: string }>(campaign: T | undefined): T {
  if (!campaign) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Request not found" });
  }
  if (campaign.status !== "voting") {
    throw appError("request_not_open", "Voting is not open");
  }
  return campaign;
}

export async function getDuel(
  db: Db | Tx,
  voterId: string,
  input: { campaignId: string; skip?: string[] },
  random: () => number = Math.random,
): Promise<Duel> {
  const [campaignRow] = await db
    .select({
      id: campaigns.id,
      status: campaigns.status,
      description: campaigns.description,
      requesterName: campaigns.requesterName,
      altText: campaignImages.altText,
    })
    .from(campaigns)
    .leftJoin(campaignImages, eq(campaignImages.campaignId, campaigns.id))
    .where(eq(campaigns.id, input.campaignId));

  const campaign = requireVotingCampaign(campaignRow);

  const ads = await db
    .select({
      id: adEntries.id,
      playerId: adEntries.playerId,
      mu: adEntries.mu,
      sigma: adEntries.sigma,
    })
    .from(adEntries)
    .where(
      and(eq(adEntries.campaignId, input.campaignId), eq(adEntries.moderationState, "approved")),
    );
  if (ads.length < 2) {
    return { done: true };
  }

  // Counted duels per drawing, aggregated in SQL: votes from one-sided voters (7.1) are
  // dropped, and a vote counts only while both drawings are approved.
  const approvedIds = ads.map((ad) => ad.id);
  const oneSided = db
    .select({ voterId: votes.voterId })
    .from(votes)
    .where(eq(votes.campaignId, input.campaignId))
    .groupBy(votes.voterId)
    .having(and(gte(count(), ONE_SIDED_MIN_VOTES), eq(countDistinct(votes.winnerSide), 1)));
  const countedBy = (side: typeof votes.adLowId | typeof votes.adHighId) =>
    db
      .select({ adId: side, duels: count() })
      .from(votes)
      .where(
        and(
          eq(votes.campaignId, input.campaignId),
          inArray(votes.adLowId, approvedIds),
          inArray(votes.adHighId, approvedIds),
          notInArray(votes.voterId, oneSided),
        ),
      )
      .groupBy(side);
  const [lowCounts, highCounts, ownVotes] = await Promise.all([
    countedBy(votes.adLowId),
    countedBy(votes.adHighId),
    db
      .select({ adLowId: votes.adLowId, adHighId: votes.adHighId })
      .from(votes)
      .where(and(eq(votes.campaignId, input.campaignId), eq(votes.voterId, voterId))),
  ]);
  const duels = new Map<string, number>();
  for (const row of [...lowCounts, ...highCounts]) {
    duels.set(row.adId, (duels.get(row.adId) ?? 0) + row.duels);
  }
  if (ownVotes.length >= VOTE_CAP_PER_REQUEST) {
    return { done: true };
  }
  const voted = new Set(ownVotes.map((row) => pairKey(row.adLowId, row.adHighId)));
  const skip = new Set(input.skip ?? []);

  const entries = ads.map((ad) => ({
    id: ad.id,
    playerId: ad.playerId,
    duels: duels.get(ad.id) ?? 0,
    mu: ad.mu,
    sigma: ad.sigma,
  }));

  const pick = pickDuel({ entries, voterId, voted, skip, minDuels: VOTE_MIN_DUELS, random });
  if (!pick) {
    return { done: true };
  }

  const chosen = await db
    .select({ id: adEntries.id, strokes: adEntries.strokes, frame: adEntries.frame })
    .from(adEntries)
    .where(inArray(adEntries.id, [pick.left, pick.right]));
  const byId = new Map(chosen.map((ad) => [ad.id, ad]));
  const leftAd = byId.get(pick.left);
  const rightAd = byId.get(pick.right);
  if (!leftAd || !rightAd) {
    return { done: true };
  }

  await db
    .delete(voteIssuances)
    .where(
      and(
        eq(voteIssuances.voterId, voterId),
        eq(voteIssuances.campaignId, campaign.id),
        lt(voteIssuances.issuedAt, new Date(Date.now() - VOTE_ISSUE_TTL_MS)),
      ),
    );
  // Showing the same pair again must not add rows: one unexpired issuance is enough.
  const [alreadyIssued] = await db
    .select({ id: voteIssuances.id })
    .from(voteIssuances)
    .where(
      and(
        eq(voteIssuances.voterId, voterId),
        eq(voteIssuances.campaignId, campaign.id),
        or(
          and(eq(voteIssuances.leftAdId, leftAd.id), eq(voteIssuances.rightAdId, rightAd.id)),
          and(eq(voteIssuances.leftAdId, rightAd.id), eq(voteIssuances.rightAdId, leftAd.id)),
        ),
      ),
    )
    .limit(1);
  if (!alreadyIssued) {
    await db.insert(voteIssuances).values({
      voterId,
      campaignId: campaign.id,
      leftAdId: leftAd.id,
      rightAdId: rightAd.id,
    });
  }

  type DuelStrokes = Extract<Duel, { done: false }>["left"]["strokes"];
  return {
    done: false,
    campaignId: campaign.id,
    left: { adId: leftAd.id, strokes: leftAd.strokes as DuelStrokes, frame: leftAd.frame ?? null },
    right: {
      adId: rightAd.id,
      strokes: rightAd.strokes as DuelStrokes,
      frame: rightAd.frame ?? null,
    },
    description: campaign.description,
    referenceImage:
      campaign.altText !== null
        ? { url: `/api/requests/${campaign.id}/reference`, alt: campaign.altText }
        : null,
    requesterName: campaign.requesterName,
  };
}

export async function castVote(
  db: Db,
  voterId: string,
  input: { campaignId: string; winnerId: string; loserId: string },
): Promise<{ ok: true }> {
  if (input.winnerId === input.loserId) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "winnerId and loserId must differ",
    });
  }

  const { low, high } = canonicalPair(input.winnerId, input.loserId);
  const sides = duelSides(voterId, input.winnerId, input.loserId);
  const winnerSide: "left" | "right" = sides.left === input.winnerId ? "left" : "right";

  await db.transaction(async (tx) => {
    const [campaignRow] = await tx
      .select({
        id: campaigns.id,
        status: campaigns.status,
      })
      .from(campaigns)
      .where(eq(campaigns.id, input.campaignId))
      .for("share");

    requireVotingCampaign(campaignRow);

    // NO KEY UPDATE: this transaction changes only mu and sigma. It still serializes concurrent
    // votes on a drawing but, unlike FOR UPDATE, does not block the FOR KEY SHARE that getDuel's
    // vote_issuances insert takes on both drawings one at a time, which deadlocked (40P01).
    const lockedAds = await tx
      .select({
        id: adEntries.id,
        campaignId: adEntries.campaignId,
        playerId: adEntries.playerId,
        moderationState: adEntries.moderationState,
        mu: adEntries.mu,
        sigma: adEntries.sigma,
      })
      .from(adEntries)
      .where(inArray(adEntries.id, [low, high]))
      .orderBy(asc(adEntries.id))
      .for("no key update");

    if (
      lockedAds.length !== 2 ||
      lockedAds.some(
        (ad) =>
          ad.campaignId !== input.campaignId ||
          ad.moderationState !== "approved" ||
          ad.playerId === voterId,
      )
    ) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Invalid vote pair",
      });
    }

    // One voter's casts in a Request run one at a time, so a burst cannot pass the cap.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`${voterId}:${input.campaignId}`}))`,
    );
    const [cast] = await tx
      .select({ total: count() })
      .from(votes)
      .where(and(eq(votes.campaignId, input.campaignId), eq(votes.voterId, voterId)));
    if ((cast?.total ?? 0) >= VOTE_CAP_PER_REQUEST) {
      throw appError("vote_cap_reached", "No votes left in this Request");
    }
    const [issued] = await tx
      .select({ id: voteIssuances.id })
      .from(voteIssuances)
      .where(
        and(
          eq(voteIssuances.voterId, voterId),
          eq(voteIssuances.campaignId, input.campaignId),
          gte(voteIssuances.issuedAt, new Date(Date.now() - VOTE_ISSUE_TTL_MS)),
          or(
            and(eq(voteIssuances.leftAdId, low), eq(voteIssuances.rightAdId, high)),
            and(eq(voteIssuances.leftAdId, high), eq(voteIssuances.rightAdId, low)),
          ),
        ),
      )
      .limit(1);
    if (!issued) {
      throw appError("pair_not_issued", "That pair was not shown to you");
    }

    try {
      await tx.insert(votes).values({
        campaignId: input.campaignId,
        voterId,
        adLowId: low,
        adHighId: high,
        winnerId: input.winnerId,
        winnerSide,
      });
    } catch (err: unknown) {
      if (isUniqueViolation(err)) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "Already voted on this pair",
        });
      }
      throw err;
    }

    const winnerAd = lockedAds.find((ad) => ad.id === input.winnerId);
    const loserAd = lockedAds.find((ad) => ad.id === input.loserId);
    if (!winnerAd || !loserAd) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Invalid vote pair",
      });
    }

    const updated = rateDuel(
      { mu: winnerAd.mu, sigma: winnerAd.sigma },
      { mu: loserAd.mu, sigma: loserAd.sigma },
    );
    await tx
      .update(adEntries)
      .set({ mu: updated.winner.mu, sigma: updated.winner.sigma })
      .where(eq(adEntries.id, input.winnerId));
    await tx
      .update(adEntries)
      .set({ mu: updated.loser.mu, sigma: updated.loser.sigma })
      .where(eq(adEntries.id, input.loserId));
  });

  try {
    await trackServer({
      event: "vote",
      distinctId: voterId,
      properties: { campaignId: input.campaignId },
    });
  } catch {
    // Analytics failure must not fail the vote.
  }

  return { ok: true };
}
