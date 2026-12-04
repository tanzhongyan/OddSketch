import type {
  AdsListOutput,
  DoodleRequest,
  PinnedDrawing,
  RequestPrizes,
} from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, type SQL, sql } from "drizzle-orm";
import { PgTransaction } from "drizzle-orm/pg-core";
import type { Drawing } from "~/features/canvas-engine";
import { equippedOf } from "~/features/cosmetics/server";
import { earnPlayPoints, type Tx } from "~/features/points";
import { appError } from "~/server/api/app-error";
import type { Db } from "~/server/db";
import { isUniqueViolation } from "~/server/db/errors";
import {
  adEntries,
  adReports,
  campaignImages,
  campaignPlaces,
  campaigns,
  players,
  pointsLedger,
} from "~/server/db/schema";
import type { SubmitAdResult } from "../types";
import { moderateAd, REPORT_AUTO_HIDE_THRESHOLD } from "./moderation";

async function withTx<T>(dbOrTx: Db | Tx, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (dbOrTx instanceof PgTransaction) {
    return await fn(dbOrTx as unknown as Tx);
  }
  return await dbOrTx.transaction(fn);
}

/** Pays a newly approved drawing its Request's entry points once; nothing at 0. */
export async function payEntryPoints(
  tx: Tx,
  entry: { adId: string; playerId: string; entryPoints: number },
): Promise<void> {
  if (entry.entryPoints <= 0) return;
  const [alreadyPaid] = await tx
    .select({ id: pointsLedger.id })
    .from(pointsLedger)
    .where(and(eq(pointsLedger.reason, "ad_approved"), eq(pointsLedger.refKey, entry.adId)))
    .limit(1);
  if (alreadyPaid) return;
  await earnPlayPoints(tx, {
    playerId: entry.playerId,
    amount: entry.entryPoints,
    source: "ad_approved",
    refKey: entry.adId,
  });
}

function assertRequestOpen(
  campaign: { status: string; startsAt: Date; endsAt: Date } | undefined,
  now: Date,
): asserts campaign is { status: string; startsAt: Date; endsAt: Date } {
  if (!campaign) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Request not found" });
  }
  if (
    campaign.status !== "live" ||
    now.getTime() < campaign.startsAt.getTime() ||
    now.getTime() >= campaign.endsAt.getTime()
  ) {
    throw appError("request_not_open", "This Request is not taking drawings");
  }
}

export async function submitAd(
  db: Db | Tx,
  playerId: string,
  input: { campaignId: string; strokes: Drawing },
  now: Date,
): Promise<SubmitAdResult> {
  const [campaign] = await db
    .select({
      id: campaigns.id,
      status: campaigns.status,
      startsAt: campaigns.startsAt,
      endsAt: campaigns.endsAt,
    })
    .from(campaigns)
    .where(eq(campaigns.id, input.campaignId));

  assertRequestOpen(campaign, now);

  const verdict = await moderateAd({ strokes: input.strokes });

  return await withTx(db, async (tx) => {
    const [lockedCampaign] = await tx
      .select({
        id: campaigns.id,
        status: campaigns.status,
        startsAt: campaigns.startsAt,
        endsAt: campaigns.endsAt,
        entryPoints: campaigns.entryPoints,
      })
      .from(campaigns)
      .where(eq(campaigns.id, input.campaignId))
      .for("share");

    assertRequestOpen(lockedCampaign, now);

    try {
      const looks = await equippedOf(tx, playerId);
      const [row] = await tx
        .insert(adEntries)
        .values({
          campaignId: input.campaignId,
          playerId,
          strokes: input.strokes,
          moderationState: verdict,
          frame: looks.frame,
        })
        .returning({ id: adEntries.id });

      if (!row) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Drawing not stored" });
      }

      if (verdict === "approved") {
        await payEntryPoints(tx, {
          adId: row.id,
          playerId,
          entryPoints: lockedCampaign.entryPoints,
        });
      }

      return { adId: row.id, moderationState: verdict };
    } catch (err: unknown) {
      if (isUniqueViolation(err)) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "You already sent a drawing to this Request",
        });
      }
      throw err;
    }
  });
}

const requestColumns = {
  id: campaigns.id,
  description: campaigns.description,
  requesterName: campaigns.requesterName,
  requesterLink: campaigns.link,
  entryPoints: campaigns.entryPoints,
  status: campaigns.status,
  endsAt: campaigns.endsAt,
  votingEndsAt: campaigns.votingEndsAt,
  slots: campaigns.slots,
  altText: campaignImages.altText,
};

type RequestRow = {
  id: string;
  description: string;
  requesterName: string | null;
  requesterLink: string | null;
  entryPoints: number;
  status: "live" | "voting" | "pinned";
  endsAt: Date;
  votingEndsAt: Date;
  slots: number;
  altText: string | null;
};

function toDoodleRequest(row: RequestRow, places: RequestPrizes["places"]): DoodleRequest {
  return {
    id: row.id,
    description: row.description,
    referenceImage:
      row.altText !== null ? { url: `/api/requests/${row.id}/reference`, alt: row.altText } : null,
    requesterName: row.requesterName,
    requesterLink: row.requesterLink,
    prizes: {
      entryPoints: row.entryPoints,
      places,
    },
    status: row.status,
    drawEndsAt: row.endsAt.toISOString(),
    voteEndsAt: row.votingEndsAt.toISOString(),
    slots: row.slots,
  };
}

async function fetchPlacesByCampaign(
  db: Db | Tx,
  campaignIds: string[],
): Promise<Map<string, RequestPrizes["places"]>> {
  const byCampaign = new Map<string, RequestPrizes["places"]>();
  if (campaignIds.length === 0) return byCampaign;

  const rows = await db
    .select({
      campaignId: campaignPlaces.campaignId,
      place: campaignPlaces.place,
      cosmeticId: campaignPlaces.cosmeticId,
      points: campaignPlaces.points,
    })
    .from(campaignPlaces)
    .where(inArray(campaignPlaces.campaignId, campaignIds))
    .orderBy(asc(campaignPlaces.place));

  for (const row of rows) {
    const list = byCampaign.get(row.campaignId) ?? [];
    list.push({ place: row.place, cosmeticId: row.cosmeticId, points: row.points });
    byCampaign.set(row.campaignId, list);
  }
  return byCampaign;
}

async function fetchPinnedDrawings(
  db: Db | Tx,
  where: SQL,
  orderBy: SQL[],
): Promise<PinnedDrawing[]> {
  const rows = await db
    .select({
      id: adEntries.id,
      campaignId: adEntries.campaignId,
      rank: adEntries.pinRank,
      place: adEntries.place,
      strokes: adEntries.strokes,
      requesterName: campaigns.requesterName,
      requesterLink: campaigns.link,
      artistHandle: players.handle,
      artistCharacter: players.character,
      frame: adEntries.frame,
    })
    .from(adEntries)
    .innerJoin(campaigns, eq(adEntries.campaignId, campaigns.id))
    .leftJoin(players, eq(adEntries.playerId, players.id))
    .where(and(eq(adEntries.pinned, true), eq(adEntries.moderationState, "approved"), where))
    .orderBy(...orderBy);

  return rows.map((row) => ({
    id: row.id,
    campaignId: row.campaignId,
    rank: row.rank ?? 1,
    place: row.place ?? null,
    strokes: row.strokes as PinnedDrawing["strokes"],
    requesterName: row.requesterName,
    requesterLink: row.requesterLink,
    artistHandle: row.artistHandle ?? "Unknown ghost",
    artistCharacter: row.artistCharacter ?? "ghost",
    frame: row.frame ?? null,
  }));
}

export async function listBillboard(db: Db | Tx, campaignId?: string): Promise<AdsListOutput> {
  if (campaignId !== undefined) {
    const [campaignRow] = await db
      .select(requestColumns)
      .from(campaigns)
      .leftJoin(campaignImages, eq(campaignImages.campaignId, campaigns.id))
      .where(eq(campaigns.id, campaignId));

    if (
      !campaignRow ||
      (campaignRow.status !== "live" &&
        campaignRow.status !== "voting" &&
        campaignRow.status !== "pinned")
    ) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Request not found",
      });
    }

    const placesByCampaign = await fetchPlacesByCampaign(db, [campaignRow.id]);
    const request = toDoodleRequest(
      { ...campaignRow, status: campaignRow.status },
      placesByCampaign.get(campaignRow.id) ?? [],
    );

    if (request.status !== "pinned") {
      return {
        requests: [request],
        pinned: [],
      };
    }

    const pinned = await fetchPinnedDrawings(db, eq(adEntries.campaignId, campaignId), [
      asc(adEntries.pinRank),
      asc(adEntries.id),
    ]);

    return {
      requests: [request],
      pinned,
    };
  }

  const campaignRows = await db
    .select(requestColumns)
    .from(campaigns)
    .leftJoin(campaignImages, eq(campaignImages.campaignId, campaigns.id))
    .where(inArray(campaigns.status, ["live", "voting"]))
    .orderBy(desc(campaigns.startsAt), desc(campaigns.id));

  const openRows: RequestRow[] = [];
  for (const row of campaignRows) {
    if (row.status === "live" || row.status === "voting") {
      openRows.push({ ...row, status: row.status });
    }
  }

  const placesByCampaign = await fetchPlacesByCampaign(
    db,
    openRows.map((row) => row.id),
  );
  const requests = openRows.map((row) => toDoodleRequest(row, placesByCampaign.get(row.id) ?? []));

  const pinned = await fetchPinnedDrawings(db, eq(campaigns.status, "pinned"), [
    desc(campaigns.startsAt),
    asc(adEntries.pinRank),
    asc(adEntries.id),
  ]);

  return {
    requests,
    pinned,
  };
}

/** Records a report; resolves true when it was the one that hid the drawing. */
export async function reportAd(db: Db | Tx, reporterId: string, adId: string): Promise<boolean> {
  return await withTx(db, async (tx) => {
    const [ad] = await tx
      .select({
        id: adEntries.id,
        moderationState: adEntries.moderationState,
        campaignStatus: campaigns.status,
      })
      .from(adEntries)
      .innerJoin(campaigns, eq(adEntries.campaignId, campaigns.id))
      .where(eq(adEntries.id, adId))
      .for("update", { of: adEntries });

    if (
      ad?.moderationState !== "approved" ||
      (ad.campaignStatus !== "voting" && ad.campaignStatus !== "pinned")
    ) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Drawing not found",
      });
    }

    await tx
      .insert(adReports)
      .values({
        adId,
        reporterId,
      })
      .onConflictDoNothing();

    const [countRow] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(adReports)
      .where(eq(adReports.adId, adId));

    const count = countRow?.count ?? 0;
    if (count < REPORT_AUTO_HIDE_THRESHOLD) return false;
    await tx.update(adEntries).set({ moderationState: "hidden" }).where(eq(adEntries.id, adId));
    return true;
  });
}
