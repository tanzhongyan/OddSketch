import { TRPCError } from "@trpc/server";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { Drawing } from "~/features/canvas-engine";
import type { Tx } from "~/features/points";
import { trackServer } from "~/server/analytics";
import type { db as database } from "~/server/db";
import { adEntries, campaigns, votes } from "~/server/db/schema";
import { applyVote } from "../lib/elo";
import { canonicalPair, pairKey, pickDuel } from "../lib/pairing";
import type { Duel } from "../types";

export type Db = typeof database;

function hasPgCode(err: unknown, target: string): boolean {
  if (typeof err !== "object" || err === null) return false;
  const record = err as { code?: unknown; cause?: { code?: unknown } };
  return record.code === target || record.cause?.code === target;
}

function requireVotingCampaign<T extends { status: string }>(campaign: T | undefined): T {
  if (!campaign) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Campaign not found" });
  }
  if (campaign.status !== "voting") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Voting is not open" });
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
      brand: campaigns.brand,
      brief: campaigns.brief,
    })
    .from(campaigns)
    .where(eq(campaigns.id, input.campaignId));

  const campaign = requireVotingCampaign(campaignRow);

  const ads = await db
    .select({
      id: adEntries.id,
      playerId: adEntries.playerId,
      elo: adEntries.elo,
      strokes: adEntries.strokes,
      votes: sql<number>`(
        select count(*)::int from "votes"
        where ("votes"."ad_low_id" = "ad_entries"."id" or "votes"."ad_high_id" = "ad_entries"."id")
      )`.as("votes"),
    })
    .from(adEntries)
    .where(
      and(eq(adEntries.campaignId, input.campaignId), eq(adEntries.moderationState, "approved")),
    );

  const votedRows = await db
    .select({
      adLowId: votes.adLowId,
      adHighId: votes.adHighId,
    })
    .from(votes)
    .where(and(eq(votes.campaignId, input.campaignId), eq(votes.voterId, voterId)));

  const voted = new Set(votedRows.map((row) => pairKey(row.adLowId, row.adHighId)));
  const skip = new Set(input.skip ?? []);

  const pick = pickDuel({ ads, voterId, voted, skip, random });
  if (!pick) {
    return { done: true };
  }

  const byId = new Map(ads.map((ad) => [ad.id, ad]));
  const leftAd = byId.get(pick.left);
  const rightAd = byId.get(pick.right);
  if (!leftAd || !rightAd) {
    return { done: true };
  }

  return {
    done: false,
    left: { adId: leftAd.id, strokes: leftAd.strokes as Drawing },
    right: { adId: rightAd.id, strokes: rightAd.strokes as Drawing },
    brand: campaign.brand,
    brief: campaign.brief,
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

    const candidates = await tx
      .select({
        id: adEntries.id,
        campaignId: adEntries.campaignId,
        playerId: adEntries.playerId,
        moderationState: adEntries.moderationState,
      })
      .from(adEntries)
      .where(inArray(adEntries.id, [low, high]));

    if (
      candidates.length !== 2 ||
      candidates.some(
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
      });
    } catch (err: unknown) {
      if (hasPgCode(err, "23505")) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "Already voted on this pair",
        });
      }
      throw err;
    }

    const lockedAds = await tx
      .select({
        id: adEntries.id,
        elo: adEntries.elo,
      })
      .from(adEntries)
      .where(inArray(adEntries.id, [low, high]))
      .orderBy(asc(adEntries.id))
      .for("update");

    const winnerAd = lockedAds.find((ad) => ad.id === input.winnerId);
    const loserAd = lockedAds.find((ad) => ad.id === input.loserId);
    if (!winnerAd || !loserAd) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Invalid vote pair",
      });
    }

    const updated = applyVote(winnerAd.elo, loserAd.elo);
    await tx.update(adEntries).set({ elo: updated.winner }).where(eq(adEntries.id, input.winnerId));
    await tx.update(adEntries).set({ elo: updated.loser }).where(eq(adEntries.id, input.loserId));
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
