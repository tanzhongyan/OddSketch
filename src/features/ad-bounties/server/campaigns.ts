import {
  type SeedCampaignInput,
  type UpdateDraftInput,
  VOTE_MIN_DUELS,
  VOTE_POINTS,
} from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { earnPlayPoints, type Tx } from "~/features/points";
import { appError } from "~/server/api/app-error";
import { recordAudit } from "~/server/auth/audit";
import type { Db } from "~/server/db";
import {
  adEntries,
  campaignImages,
  campaignPlaces,
  campaigns,
  cosmetics,
  inventory,
  players,
  votes,
} from "~/server/db/schema";
import { sniffImage } from "~/server/images/sniff";
import { type CampaignStatus, nextCampaignStatus } from "../lib/lifecycle";
import { pickWinners, rankEntries } from "../lib/ranking";
import { replayVotes, START_RATING } from "../lib/ratings";
import { countedDuels, oneSidedVoters, type SidedVote } from "../lib/side-bias";
import type { StaffActor } from "./admin";
import { moderateImage } from "./moderation";

const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

type SeedDeps = { moderateImage?: typeof moderateImage; actor?: StaffActor };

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
    if (deps.actor) {
      await recordAudit(tx, {
        actorId: deps.actor.id,
        actorRole: deps.actor.role,
        action: "request.create",
        targetType: "campaign",
        targetId: row.id,
        result: "ok",
        requestId: deps.actor.requestId,
      });
    }
    return { campaignId: row.id };
  });
}

/** Replaces every field of a draft Request in one transaction; CONFLICT for any other status. */
export async function updateDraft(
  db: Db,
  input: UpdateDraftInput,
  deps: SeedDeps = {},
): Promise<{ campaignId: string }> {
  const picture = input.referenceImage
    ? await checkPicture(input.referenceImage, deps.moderateImage ?? moderateImage)
    : null;

  return await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, input.campaignId))
      .for("update");

    if (!existing) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Request not found" });
    }
    if (existing.status !== "draft") {
      throw new TRPCError({ code: "CONFLICT", message: "Only draft requests can be edited" });
    }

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

    await tx
      .update(campaigns)
      .set({
        description: input.description,
        requesterName: input.requesterName,
        link: input.link,
        entryPoints: input.prizes.entryPoints,
        startsAt: new Date(input.startsAt),
        endsAt: new Date(input.endsAt),
        votingEndsAt: new Date(input.votingEndsAt),
        slots: input.slots,
      })
      .where(eq(campaigns.id, input.campaignId));

    await tx.delete(campaignPlaces).where(eq(campaignPlaces.campaignId, input.campaignId));
    await tx
      .insert(campaignPlaces)
      .values(input.prizes.places.map((place) => ({ campaignId: input.campaignId, ...place })));

    const [existingImage] = await tx
      .select({ campaignId: campaignImages.campaignId })
      .from(campaignImages)
      .where(eq(campaignImages.campaignId, input.campaignId));

    await tx.delete(campaignImages).where(eq(campaignImages.campaignId, input.campaignId));
    if (picture) {
      await tx.insert(campaignImages).values({ campaignId: input.campaignId, ...picture });
    }

    if (deps.actor) {
      await recordAudit(tx, {
        actorId: deps.actor.id,
        actorRole: deps.actor.role,
        action: "request.update",
        targetType: "campaign",
        targetId: input.campaignId,
        detail: {
          before: {
            description: existing.description,
            requesterName: existing.requesterName,
            link: existing.link,
            entryPoints: existing.entryPoints,
            slots: existing.slots,
            startsAt: existing.startsAt.toISOString(),
            endsAt: existing.endsAt.toISOString(),
            votingEndsAt: existing.votingEndsAt.toISOString(),
            hasReferenceImage: Boolean(existingImage),
          },
          after: {
            description: input.description,
            requesterName: input.requesterName,
            link: input.link,
            entryPoints: input.prizes.entryPoints,
            slots: input.slots,
            startsAt: input.startsAt,
            endsAt: input.endsAt,
            votingEndsAt: input.votingEndsAt,
            hasReferenceImage: Boolean(picture),
          },
        },
        result: "ok",
        requestId: deps.actor.requestId,
      });
    }

    return { campaignId: input.campaignId };
  });
}

/**
 * Closes a Request in one transaction: replays counted votes, ranks entries, writes final ratings,
 * pins winners, sets places, grants cosmetics, pays place points and vote points, then sets `pinned`.
 */
export async function closeCampaign(tx: Tx, campaignId: string): Promise<{ pinned: number }> {
  const [campaign] = await tx
    .select()
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
    .for("update");

  if (!campaign) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Request not found",
    });
  }

  if (campaign.status === "pinned") {
    return { pinned: 0 };
  }

  const entries = await tx
    .select({
      id: adEntries.id,
      playerId: adEntries.playerId,
      createdAt: adEntries.createdAt,
    })
    .from(adEntries)
    .where(and(eq(adEntries.campaignId, campaignId), eq(adEntries.moderationState, "approved")))
    .orderBy(asc(adEntries.id));

  const voteRows = await tx
    .select({
      id: votes.id,
      voterId: votes.voterId,
      adLowId: votes.adLowId,
      adHighId: votes.adHighId,
      winnerId: votes.winnerId,
      winnerSide: votes.winnerSide,
    })
    .from(votes)
    .where(eq(votes.campaignId, campaignId));

  const sidedVotes: SidedVote[] = voteRows.map((row) => ({
    voterId: row.voterId,
    adLowId: row.adLowId,
    adHighId: row.adHighId,
    winnerSide: row.winnerSide as "left" | "right",
  }));

  const dropped = oneSidedVoters(sidedVotes);
  const approvedIds = new Set(entries.map((entry) => entry.id));
  const approvedSidedVotes = sidedVotes.filter(
    (vote) => approvedIds.has(vote.adLowId) && approvedIds.has(vote.adHighId),
  );
  const duels = countedDuels(approvedSidedVotes, dropped);
  const countedVotes = voteRows.filter((vote) => !dropped.has(vote.voterId));

  const replayed = replayVotes(
    entries.map((entry) => entry.id),
    countedVotes.map((vote) => ({
      id: vote.id,
      winnerId: vote.winnerId,
      loserId: vote.winnerId === vote.adLowId ? vote.adHighId : vote.adLowId,
    })),
    campaignId,
  );

  const places = await tx
    .select({
      place: campaignPlaces.place,
      cosmeticId: campaignPlaces.cosmeticId,
      points: campaignPlaces.points,
    })
    .from(campaignPlaces)
    .where(eq(campaignPlaces.campaignId, campaignId))
    .orderBy(asc(campaignPlaces.place));

  const rankable = entries.map((entry) => {
    const rating = replayed.get(entry.id) ?? START_RATING;
    return {
      ...entry,
      mu: rating.mu,
      sigma: rating.sigma,
      duels: duels.get(entry.id) ?? 0,
    };
  });

  const ranked = rankEntries(rankable, VOTE_MIN_DUELS);
  const { pinned, placed } = pickWinners(ranked, campaign.slots, places);

  const pinRankById = new Map<string, number>();
  for (let i = 0; i < pinned.length; i += 1) {
    const entry = pinned[i];
    if (entry) pinRankById.set(entry.id, i + 1);
  }
  const placeById = new Map<string, number>();
  for (const winner of placed) {
    placeById.set(winner.entry.id, winner.place);
  }

  for (const entry of entries) {
    const rating = replayed.get(entry.id) ?? START_RATING;
    const pinRank = pinRankById.get(entry.id) ?? null;
    const place = placeById.get(entry.id) ?? null;
    await tx
      .update(adEntries)
      .set({
        mu: rating.mu,
        sigma: rating.sigma,
        pinned: pinRank !== null,
        pinRank,
        place,
      })
      .where(eq(adEntries.id, entry.id));
  }

  const votesByVoter = new Map<string, number>();
  for (const vote of countedVotes) {
    votesByVoter.set(vote.voterId, (votesByVoter.get(vote.voterId) ?? 0) + 1);
  }
  const voterIds = [...votesByVoter.keys()].sort();

  const creditPlayerIds = [
    ...new Set([
      ...placed
        .filter((winner) => winner.points !== null && winner.points > 0)
        .map((winner) => winner.entry.playerId),
      ...voterIds,
    ]),
  ].sort();
  if (creditPlayerIds.length > 0) {
    await tx
      .select({ id: players.id })
      .from(players)
      .where(inArray(players.id, creditPlayerIds))
      .orderBy(asc(players.id))
      .for("update");
  }

  for (const winner of placed) {
    await tx
      .insert(inventory)
      .values({
        playerId: winner.entry.playerId,
        cosmeticId: winner.cosmeticId,
        source: "campaign",
      })
      .onConflictDoNothing();

    if (winner.points !== null && winner.points > 0) {
      await earnPlayPoints(tx, {
        playerId: winner.entry.playerId,
        source: "ad_place",
        amount: winner.points,
        refKey: winner.entry.id,
      });
    }
  }

  for (const voterId of voterIds) {
    const counted = votesByVoter.get(voterId) ?? 0;
    if (counted <= 0) continue;
    await earnPlayPoints(tx, {
      playerId: voterId,
      source: "ad_vote",
      amount: VOTE_POINTS * counted,
      refKey: campaignId,
    });
  }

  await tx.update(campaigns).set({ status: "pinned" }).where(eq(campaigns.id, campaignId));

  return { pinned: pinned.length };
}

/**
 * Advances a Request forward by one step along the lifecycle.
 * Draft -> Live -> Voting -> Pinned (running closeCampaign).
 * Harmlessly ignores duplicate calls matching expectedStatus.
 */
export async function advanceCampaign(
  db: Db,
  campaignId: string,
  expectedStatus?: CampaignStatus,
  actor?: StaffActor,
  options?: { conflictOnMismatch?: boolean },
): Promise<CampaignStatus> {
  return await db.transaction(async (tx) => {
    const [c] = await tx.select().from(campaigns).where(eq(campaigns.id, campaignId)).for("update");

    if (!c) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Request not found",
      });
    }

    const currentStatus = c.status as CampaignStatus;

    if (expectedStatus !== undefined && currentStatus !== expectedStatus) {
      if (options?.conflictOnMismatch) {
        throw new TRPCError({
          code: "CONFLICT",
          message: `Request is already ${currentStatus} (expected ${expectedStatus})`,
        });
      }
      return currentStatus;
    }

    if (currentStatus === "pinned") {
      throw new TRPCError({
        code: "CONFLICT",
        message: "Request is already pinned",
      });
    }

    let nextStatus: CampaignStatus;
    if (currentStatus === "draft") {
      await tx.update(campaigns).set({ status: "live" }).where(eq(campaigns.id, campaignId));
      nextStatus = "live";
    } else if (currentStatus === "live") {
      await tx.update(campaigns).set({ status: "voting" }).where(eq(campaigns.id, campaignId));
      nextStatus = "voting";
    } else if (currentStatus === "voting" || currentStatus === "closed") {
      await closeCampaign(tx, campaignId);
      nextStatus = "pinned";
    } else {
      throw new TRPCError({
        code: "CONFLICT",
        message: `Cannot advance Request from status ${currentStatus}`,
      });
    }

    if (actor) {
      await recordAudit(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "request.advance",
        targetType: "campaign",
        targetId: campaignId,
        detail: { from: currentStatus, to: nextStatus },
        result: "ok",
        requestId: actor.requestId,
      });
    }

    return nextStatus;
  });
}

/**
 * Runs time-driven transitions for all non-draft, non-pinned Requests.
 * Each transition step executes in its own transaction.
 * One failing Request does not halt the others.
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
        const stepped = await db.transaction(async (tx) => {
          const [c] = await tx
            .select()
            .from(campaigns)
            .where(eq(campaigns.id, candidate.id))
            .for("update");

          if (!c || c.status === "draft" || c.status === "pinned") {
            return false;
          }

          const next = nextCampaignStatus(
            c as { status: CampaignStatus; endsAt: Date; votingEndsAt: Date },
            now,
          );

          if (!next) {
            return false;
          }

          if (next === "voting") {
            await tx.update(campaigns).set({ status: "voting" }).where(eq(campaigns.id, c.id));
            return true;
          }
          if (next === "closed") {
            await closeCampaign(tx, c.id);
            return true;
          }
          return false;
        });

        if (!stepped) {
          break;
        }
        advanced++;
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
