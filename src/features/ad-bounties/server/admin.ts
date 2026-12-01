import type { AdminRole, ReportQueue } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import type { Drawing } from "~/features/canvas-engine";
import type { Tx } from "~/features/points";
import { recordAudit } from "~/server/auth/audit";
import type { Db } from "~/server/db";
import { adEntries, adReports, campaigns } from "~/server/db/schema";
import { payEntryPoints } from "./ads";

export type StaffActor = {
  id: string;
  role: AdminRole;
  requestId: string;
};

async function transitionPendingAd(
  db: Db | Tx,
  adId: string,
  nextState: "approved" | "rejected",
): Promise<{ playerId: string; campaignId: string }> {
  const [updated] = await db
    .update(adEntries)
    .set({ moderationState: nextState })
    .where(and(eq(adEntries.id, adId), eq(adEntries.moderationState, "pending")))
    .returning({ playerId: adEntries.playerId, campaignId: adEntries.campaignId });

  if (updated) {
    return updated;
  }

  const [existing] = await db
    .select({ id: adEntries.id })
    .from(adEntries)
    .where(eq(adEntries.id, adId));

  if (!existing) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Drawing not found" });
  }

  throw new TRPCError({ code: "CONFLICT", message: "Drawing is not pending" });
}

/** Approves a pending drawing and pays its Request's entry points once. */
export async function approveAd(db: Db, adId: string, actor?: StaffActor): Promise<void> {
  await db.transaction(async (tx) => {
    const { playerId, campaignId } = await transitionPendingAd(tx, adId, "approved");
    const [campaign] = await tx
      .select({ entryPoints: campaigns.entryPoints })
      .from(campaigns)
      .where(eq(campaigns.id, campaignId));
    await payEntryPoints(tx, { adId, playerId, entryPoints: campaign?.entryPoints ?? 0 });
    if (actor) {
      await recordAudit(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "entry.approve",
        targetType: "ad",
        targetId: adId,
        result: "ok",
        requestId: actor.requestId,
      });
    }
  });
}

/** Rejects a pending drawing without awarding points. */
export async function rejectAd(db: Db, adId: string, actor?: StaffActor): Promise<void> {
  await db.transaction(async (tx) => {
    await transitionPendingAd(tx, adId, "rejected");
    if (actor) {
      await recordAudit(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "entry.reject",
        targetType: "ad",
        targetId: adId,
        result: "ok",
        requestId: actor.requestId,
      });
    }
  });
}

/** Hides a drawing from any moderation state; idempotent when already hidden. */
export async function hideAd(db: Db, adId: string, actor?: StaffActor): Promise<void> {
  await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(adEntries)
      .set({ moderationState: "hidden" })
      .where(eq(adEntries.id, adId))
      .returning({ id: adEntries.id });

    if (!updated) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Drawing not found",
      });
    }

    if (actor) {
      await recordAudit(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "entry.hide",
        targetType: "ad",
        targetId: adId,
        result: "ok",
        requestId: actor.requestId,
      });
    }
  });
}

/** Lists all reported drawings and all pending drawings, most reported first then oldest first. */
export async function reviewReports(db: Db): Promise<ReportQueue> {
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
    state: row.state as ReportQueue[number]["state"],
    strokes: row.strokes as Drawing,
  }));
}
