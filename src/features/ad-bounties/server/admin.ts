import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import type { Drawing } from "~/features/canvas-engine";
import { earnPoints, type Tx } from "~/features/points";
import type { db as database } from "~/server/db";
import { adEntries, adReports } from "~/server/db/schema";
import type { ReportedAd } from "../types";

export type Db = typeof database;

async function transitionPendingAd(
  db: Db | Tx,
  adId: string,
  nextState: "approved" | "rejected",
): Promise<string> {
  const [updated] = await db
    .update(adEntries)
    .set({ moderationState: nextState })
    .where(and(eq(adEntries.id, adId), eq(adEntries.moderationState, "pending")))
    .returning({ playerId: adEntries.playerId });

  if (updated) {
    return updated.playerId;
  }

  const [existing] = await db
    .select({ id: adEntries.id })
    .from(adEntries)
    .where(eq(adEntries.id, adId));

  if (!existing) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Ad not found",
    });
  }

  throw new TRPCError({
    code: "CONFLICT",
    message: "Ad is not pending",
  });
}

/**
 * Approves a pending ad and awards 50 points once to its artist.
 */
export async function approveAd(db: Db, adId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const playerId = await transitionPendingAd(tx, adId, "approved");
    await earnPoints(tx, {
      playerId,
      amount: 50,
      reason: "ad_approved",
      refKey: adId,
    });
  });
}

/**
 * Rejects a pending ad without awarding points.
 */
export async function rejectAd(db: Db, adId: string): Promise<void> {
  await transitionPendingAd(db, adId, "rejected");
}

/**
 * Hides an ad from any moderation state; idempotent when already hidden.
 */
export async function hideAd(db: Db, adId: string): Promise<void> {
  const [updated] = await db
    .update(adEntries)
    .set({ moderationState: "hidden" })
    .where(eq(adEntries.id, adId))
    .returning({ id: adEntries.id });

  if (!updated) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Ad not found",
    });
  }
}

/**
 * Lists all reported ads and all pending ads, ordered by report count descending then oldest first.
 */
export async function reviewReports(db: Db): Promise<ReportedAd[]> {
  const reportCount = sql<number>`count(${adReports.id})::int`;
  const oldestAt = sql<Date>`coalesce(min(${adReports.createdAt}), ${adEntries.createdAt})`;

  const rows = await db
    .select({
      adId: adEntries.id,
      reports: reportCount,
      state: adEntries.moderationState,
      strokes: adEntries.strokes,
    })
    .from(adEntries)
    .leftJoin(adReports, eq(adReports.adId, adEntries.id))
    .groupBy(adEntries.id)
    .having(or(sql`count(${adReports.id}) >= 1`, eq(adEntries.moderationState, "pending")))
    .orderBy(desc(reportCount), asc(oldestAt), asc(adEntries.id));

  return rows.map((row) => ({
    adId: row.adId,
    reports: row.reports,
    state: row.state as ReportedAd["state"],
    strokes: row.strokes as Drawing,
  }));
}
