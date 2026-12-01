import { type Duel, VOTE_MIN_DUELS } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { Tx } from "~/features/points";
import { trackServer } from "~/server/analytics";
import { appError } from "~/server/api/app-error";
import type { Db } from "~/server/db";
import { isUniqueViolation } from "~/server/db/errors";
import { adEntries, campaignImages, campaigns, votes } from "~/server/db/schema";
import { canonicalPair, duelSides, pairKey, pickDuel } from "../lib/pairing";
import { rateDuel } from "../lib/ratings";
import { countedDuels, oneSidedVoters, type SidedVote } from "../lib/side-bias";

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
      strokes: adEntries.strokes,
    })
    .from(adEntries)
    .where(
      and(eq(adEntries.campaignId, input.campaignId), eq(adEntries.moderationState, "approved")),
    );

  const voteRows = await db
    .select({
      voterId: votes.voterId,
      adLowId: votes.adLowId,
      adHighId: votes.adHighId,
      winnerSide: votes.winnerSide,
    })
    .from(votes)
    .where(eq(votes.campaignId, input.campaignId));

  const sidedVotes: SidedVote[] = voteRows.map((row) => ({
    voterId: row.voterId,
    adLowId: row.adLowId,
    adHighId: row.adHighId,
    winnerSide: row.winnerSide as "left" | "right",
  }));

  const dropped = oneSidedVoters(sidedVotes);
  const approvedIds = new Set(ads.map((ad) => ad.id));
  const approvedSidedVotes = sidedVotes.filter(
    (vote) => approvedIds.has(vote.adLowId) && approvedIds.has(vote.adHighId),
  );
  const duels = countedDuels(approvedSidedVotes, dropped);
  const voted = new Set(
    sidedVotes
      .filter((row) => row.voterId === voterId)
      .map((row) => pairKey(row.adLowId, row.adHighId)),
  );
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

  const byId = new Map(ads.map((ad) => [ad.id, ad]));
  const leftAd = byId.get(pick.left);
  const rightAd = byId.get(pick.right);
  if (!leftAd || !rightAd) {
    return { done: true };
  }

  type DuelStrokes = Extract<Duel, { done: false }>["left"]["strokes"];
  return {
    done: false,
    campaignId: campaign.id,
    left: { adId: leftAd.id, strokes: leftAd.strokes as DuelStrokes },
    right: { adId: rightAd.id, strokes: rightAd.strokes as DuelStrokes },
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
      .for("update");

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
