import type { SeedCampaignInput } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { earnPlayPoints, type Tx } from "~/features/points";
import { appError } from "~/server/api/app-error";
import type { Db } from "~/server/db";
import {
  adEntries,
  campaignImages,
  campaignPlaces,
  campaigns,
  cosmetics,
} from "~/server/db/schema";
import { type CampaignStatus, nextCampaignStatus } from "../lib/lifecycle";
import { pickPinned, rankAds } from "../lib/ranking";
import { sniffImage } from "../lib/request-fields";
import { moderateImage } from "./moderation";

const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

type SeedDeps = { moderateImage?: typeof moderateImage };

/** Decodes, sniffs and moderates a picture upload. Nothing is stored here. */
async function checkPicture(
  upload: NonNullable<SeedCampaignInput["referenceImage"]>,
  moderate: typeof moderateImage,
) {
  const bytes = BASE64.test(upload.base64)
    ? new Uint8Array(Buffer.from(upload.base64, "base64"))
    : null;
  const sniffed = bytes ? sniffImage(bytes) : null;
  if (!bytes || !sniffed) {
    throw appError(
      "reference_image_invalid",
      "The picture must be a PNG, JPEG or WebP within the limits",
    );
  }
  let verdict: "clean" | "flagged";
  try {
    verdict = await moderate({ bytes, contentType: sniffed.contentType });
  } catch {
    throw appError("moderation_unavailable", "Moderation is not answering; try again");
  }
  if (verdict === "flagged")
    throw appError("moderation_flagged", "That picture was flagged by moderation");
  return { bytes, contentType: sniffed.contentType, altText: upload.alt };
}

/** Creates a draft Request with its places and picture in one transaction. */
export async function seedCampaign(
  db: Db,
  input: SeedCampaignInput,
  deps: SeedDeps = {},
): Promise<{ campaignId: string }> {
  const picture = input.referenceImage
    ? await checkPicture(input.referenceImage, deps.moderateImage ?? moderateImage)
    : null;

  return await db.transaction(async (tx) => {
    const cosmeticIds = [...new Set(input.prizes.places.map((p) => p.cosmeticId))];
    const known = await tx
      .select({ id: cosmetics.id })
      .from(cosmetics)
      .where(inArray(cosmetics.id, cosmeticIds));
    if (known.length !== cosmeticIds.length) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "A place names a cosmetic outside the catalogue",
      });
    }
    const [row] = await tx
      .insert(campaigns)
      .values({
        description: input.description,
        requesterName: input.requesterName,
        link: input.link,
        entryPoints: input.prizes.entryPoints,
        startsAt: new Date(input.startsAt),
        endsAt: new Date(input.endsAt),
        votingEndsAt: new Date(input.votingEndsAt),
        slots: input.slots,
        status: "draft",
      })
      .returning({ id: campaigns.id });
    if (!row) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Request not stored" });
    await tx
      .insert(campaignPlaces)
      .values(input.prizes.places.map((place) => ({ campaignId: row.id, ...place })));
    if (picture) await tx.insert(campaignImages).values({ campaignId: row.id, ...picture });
    return { campaignId: row.id };
  });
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

    await earnPlayPoints(tx, {
      playerId: ad.playerId,
      amount: 500,
      source: "ad_place",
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
