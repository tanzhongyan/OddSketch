import { TRPCError } from "@trpc/server";
import { and, eq, ne, sql } from "drizzle-orm";
import { earnPoints, type Tx } from "~/features/points";
import type { db as database } from "~/server/db";
import { adEntries, campaigns } from "~/server/db/schema";
import { type CampaignStatus, nextCampaignStatus } from "../lib/lifecycle";
import { pickPinned, rankAds } from "../lib/ranking";
import type { SeedCampaignInput } from "../schemas/ad-bounties";

export type Db = typeof database;

/**
 * Creates a new campaign in draft status.
 * Requirement: 1.3, 9.1
 */
export async function seedCampaign(db: Db, input: SeedCampaignInput): Promise<{ id: string }> {
  const [row] = await db
    .insert(campaigns)
    .values({
      brand: input.brand,
      brief: input.brief,
      link: input.link,
      prize: input.prize,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      votingEndsAt: input.votingEndsAt,
      slots: input.slots,
      status: "draft",
    })
    .returning({ id: campaigns.id });

  if (!row) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to create campaign",
    });
  }

  return { id: row.id };
}

/**
 * Pins top-ranked approved ads and awards 500 points to each winner.
 * Sets the campaign status to "pinned".
 * Requirement: 1.10, 1.11, 7.1, 7.2, 7.3, 7.4
 */
export async function pinCampaign(tx: Tx, campaignId: string): Promise<{ pinned: number }> {
  const [campaign] = await tx
    .select()
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
    .for("update");

  if (!campaign) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Campaign not found",
    });
  }

  if (campaign.status === "pinned") {
    return { pinned: 0 };
  }

  const adsWithVotes = await tx
    .select({
      id: adEntries.id,
      playerId: adEntries.playerId,
      elo: adEntries.elo,
      createdAt: adEntries.createdAt,
      votes: sql<number>`(
        select count(*)::int from "votes"
        where ("votes"."ad_low_id" = "ad_entries"."id" or "votes"."ad_high_id" = "ad_entries"."id")
      )`.as("votes"),
    })
    .from(adEntries)
    .where(and(eq(adEntries.campaignId, campaignId), eq(adEntries.moderationState, "approved")));

  const sortedEligible = rankAds(adsWithVotes);
  const picked = pickPinned(sortedEligible, campaign.slots);

  for (let i = 0; i < picked.length; i++) {
    const ad = picked[i];
    if (!ad) continue;

    await tx
      .update(adEntries)
      .set({
        pinned: true,
        pinRank: i + 1,
      })
      .where(eq(adEntries.id, ad.id));

    await earnPoints(tx, {
      playerId: ad.playerId,
      amount: 500,
      reason: "ad_pinned",
      refKey: ad.id,
    });
  }

  await tx.update(campaigns).set({ status: "pinned" }).where(eq(campaigns.id, campaignId));

  return { pinned: picked.length };
}

/**
 * Advances a campaign forward by one step along the lifecycle.
 * Draft -> Live -> Voting -> Pinned (running pinCampaign).
 * Harmlessly ignores duplicate calls matching expectedStatus.
 * Requirement: 1.2, 1.5, 1.9, 1.10
 */
export async function advanceCampaign(
  db: Db,
  campaignId: string,
  _now: Date,
  expectedStatus?: CampaignStatus,
): Promise<CampaignStatus> {
  return await db.transaction(async (tx) => {
    const [c] = await tx.select().from(campaigns).where(eq(campaigns.id, campaignId)).for("update");

    if (!c) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Campaign not found",
      });
    }

    const currentStatus = c.status as CampaignStatus;

    if (expectedStatus !== undefined && currentStatus !== expectedStatus) {
      return currentStatus;
    }

    if (currentStatus === "pinned") {
      throw new TRPCError({
        code: "CONFLICT",
        message: "Campaign is already pinned",
      });
    }

    if (currentStatus === "draft") {
      await tx.update(campaigns).set({ status: "live" }).where(eq(campaigns.id, campaignId));
      return "live";
    }

    if (currentStatus === "live") {
      await tx.update(campaigns).set({ status: "voting" }).where(eq(campaigns.id, campaignId));
      return "voting";
    }

    if (currentStatus === "voting" || currentStatus === "closed") {
      await pinCampaign(tx, campaignId);
      return "pinned";
    }

    throw new TRPCError({
      code: "CONFLICT",
      message: `Cannot advance campaign from status ${currentStatus}`,
    });
  });
}

/**
 * Runs time-driven transitions for all non-draft, non-pinned campaigns.
 * Each transition step executes in its own transaction.
 * A campaign past both ends progresses through all eligible steps.
 * One failing campaign does not halt the others.
 * Requirement: 1.5, 1.6, 1.7, 1.8, 1.10, 1.11
 */
export async function runCampaignTransitions(
  db: Db,
  now: Date,
): Promise<{ advanced: number; failures: { id: string; message: string }[] }> {
  const candidateCampaigns = await db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(and(ne(campaigns.status, "draft"), ne(campaigns.status, "pinned")));

  let advanced = 0;
  const failures: { id: string; message: string }[] = [];

  for (const candidate of candidateCampaigns) {
    try {
      while (true) {
        let stepped = false;
        await db.transaction(async (tx) => {
          const [c] = await tx
            .select()
            .from(campaigns)
            .where(eq(campaigns.id, candidate.id))
            .for("update");

          if (!c || c.status === "draft" || c.status === "pinned") {
            return;
          }

          const next = nextCampaignStatus(
            c as { status: CampaignStatus; endsAt: Date; votingEndsAt: Date },
            now,
          );

          if (!next) {
            return;
          }

          if (next === "voting") {
            await tx.update(campaigns).set({ status: "voting" }).where(eq(campaigns.id, c.id));
            stepped = true;
            advanced++;
          } else if (next === "closed") {
            await pinCampaign(tx, c.id);
            stepped = true;
            advanced++;
          }
        });

        if (!stepped) {
          break;
        }
      }
    } catch (err: unknown) {
      failures.push({
        id: candidate.id,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { advanced, failures };
}
