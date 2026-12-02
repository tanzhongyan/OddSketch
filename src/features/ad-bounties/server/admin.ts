import {
  ADMIN_PAGE_SIZE,
  type AdminRole,
  type QueueItem,
  type ReportQueue,
  type RequestDetail,
  type RequestPrizes,
  type RequestRow,
  timestampSchema,
} from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "~/features/points";
import { recordAudit } from "~/server/auth/audit";
import type { Db } from "~/server/db";
import {
  adEntries,
  adReports,
  campaignImages,
  campaignPlaces,
  campaigns,
  players,
} from "~/server/db/schema";
import { conservativeScore } from "../lib/ratings";
import { payEntryPoints } from "./ads";

export type StaffActor = {
  id: string;
  role: AdminRole;
  requestId: string;
};

const queueCursorSchema = z.strictObject({
  reports: z.number().int().min(0),
  oldestAt: timestampSchema,
  adId: z.uuid(),
});

const requestCursorSchema = z.strictObject({
  startsAt: timestampSchema,
  id: z.uuid(),
});

function encodeCursor(payload: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function decodeCursor<S extends z.ZodType>(cursor: string, schema: S): z.output<S> {
  try {
    const parsed = schema.safeParse(JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")));
    if (parsed.success) return parsed.data;
  } catch {
    // Fall through to BAD_REQUEST.
  }
  throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid cursor" });
}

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

/** Restores a hidden drawing back to `approved` in one transaction with an audit row. */
export async function restoreAd(db: Db, adId: string, actor?: StaffActor): Promise<void> {
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: adEntries.id,
        playerId: adEntries.playerId,
        campaignId: adEntries.campaignId,
        moderationState: adEntries.moderationState,
      })
      .from(adEntries)
      .where(eq(adEntries.id, adId))
      .for("update");

    if (!existing) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Drawing not found" });
    }
    if (existing.moderationState !== "hidden") {
      throw new TRPCError({ code: "CONFLICT", message: "Drawing is not hidden" });
    }

    await tx.update(adEntries).set({ moderationState: "approved" }).where(eq(adEntries.id, adId));

    const [campaign] = await tx
      .select({ entryPoints: campaigns.entryPoints })
      .from(campaigns)
      .where(eq(campaigns.id, existing.campaignId));
    await payEntryPoints(tx, {
      adId,
      playerId: existing.playerId,
      entryPoints: campaign?.entryPoints ?? 0,
    });

    if (actor) {
      await recordAudit(tx, {
        actorId: actor.id,
        actorRole: actor.role,
        action: "entry.restore",
        targetType: "ad",
        targetId: adId,
        result: "ok",
        requestId: actor.requestId,
      });
    }
  });
}

/** Cursor-paged moderation queue: reported drawings and pending drawings, most reported then oldest first. */
export async function reviewReports(db: Db, cursor?: string): Promise<ReportQueue> {
  const after = cursor ? decodeCursor(cursor, queueCursorSchema) : null;
  const reportCount = sql<number>`count(${adReports.id})::int`;
  const oldestExpr = sql`coalesce(min(${adReports.createdAt}), ${adEntries.createdAt})`;
  const oldestIsoExpr = sql<string>`to_char(${oldestExpr} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
  const latestReportExpr = sql<Date | null>`max(${adReports.createdAt})`;

  const baseFilter = or(sql`count(${adReports.id}) >= 1`, eq(adEntries.moderationState, "pending"));
  const cursorFilter = after
    ? sql`(
        count(${adReports.id})::int < ${after.reports}
        or (count(${adReports.id})::int = ${after.reports} and ${oldestExpr} > ${after.oldestAt}::timestamptz)
        or (count(${adReports.id})::int = ${after.reports} and ${oldestExpr} = ${after.oldestAt}::timestamptz and ${adEntries.id} > ${after.adId}::uuid)
      )`
    : undefined;

  const rows = await db
    .select({
      adId: adEntries.id,
      campaignId: adEntries.campaignId,
      reports: reportCount,
      oldestIso: oldestIsoExpr,
      latestReportAt: latestReportExpr,
      state: adEntries.moderationState,
      strokes: adEntries.strokes,
    })
    .from(adEntries)
    .leftJoin(adReports, eq(adReports.adId, adEntries.id))
    .groupBy(adEntries.id)
    .having(cursorFilter ? and(baseFilter, cursorFilter) : baseFilter)
    .orderBy(desc(reportCount), asc(oldestExpr), asc(adEntries.id))
    .limit(ADMIN_PAGE_SIZE + 1);

  const hasMore = rows.length > ADMIN_PAGE_SIZE;
  const pageRows = hasMore ? rows.slice(0, ADMIN_PAGE_SIZE) : rows;
  const last = pageRows.at(-1);

  const items: QueueItem[] = pageRows.map((row) => ({
    adId: row.adId,
    campaignId: row.campaignId,
    reports: row.reports,
    latestReportAt: row.latestReportAt ? new Date(row.latestReportAt).toISOString() : null,
    state: row.state as QueueItem["state"],
    strokes: row.strokes as QueueItem["strokes"],
  }));

  return {
    items,
    nextCursor:
      hasMore && last
        ? encodeCursor({ reports: last.reports, oldestAt: last.oldestIso, adId: last.adId })
        : null,
  };
}

async function placesForCampaigns(
  db: Db,
  campaignIds: readonly string[],
): Promise<Map<string, RequestPrizes["places"]>> {
  const byId = new Map<string, RequestPrizes["places"]>();
  if (campaignIds.length === 0) return byId;
  const rows = await db
    .select({
      campaignId: campaignPlaces.campaignId,
      place: campaignPlaces.place,
      cosmeticId: campaignPlaces.cosmeticId,
      points: campaignPlaces.points,
    })
    .from(campaignPlaces)
    .where(inArray(campaignPlaces.campaignId, [...campaignIds]))
    .orderBy(asc(campaignPlaces.place));
  for (const row of rows) {
    const list = byId.get(row.campaignId) ?? [];
    list.push({ place: row.place, cosmeticId: row.cosmeticId, points: row.points });
    byId.set(row.campaignId, list);
  }
  return byId;
}

async function countsForCampaigns(
  db: Db,
  campaignIds: readonly string[],
): Promise<{ entries: Map<string, number>; reports: Map<string, number> }> {
  const entries = new Map<string, number>();
  const reports = new Map<string, number>();
  if (campaignIds.length === 0) return { entries, reports };

  const [entryRows, reportRows] = await Promise.all([
    db
      .select({
        campaignId: adEntries.campaignId,
        count: sql<number>`count(*)::int`,
      })
      .from(adEntries)
      .where(inArray(adEntries.campaignId, [...campaignIds]))
      .groupBy(adEntries.campaignId),
    db
      .select({
        campaignId: adEntries.campaignId,
        count: sql<number>`count(${adReports.id})::int`,
      })
      .from(adReports)
      .innerJoin(adEntries, eq(adEntries.id, adReports.adId))
      .where(inArray(adEntries.campaignId, [...campaignIds]))
      .groupBy(adEntries.campaignId),
  ]);

  for (const r of entryRows) entries.set(r.campaignId, r.count);
  for (const r of reportRows) reports.set(r.campaignId, r.count);
  return { entries, reports };
}

/** Cursor-paged admin Request list, drafts included. Never selects reference image bytes. */
export async function listAdminRequests(
  db: Db,
  input: { status?: RequestRow["status"]; cursor?: string },
): Promise<{ items: RequestRow[]; nextCursor: string | null }> {
  const after = input.cursor ? decodeCursor(input.cursor, requestCursorSchema) : null;
  const startsIsoExpr = sql<string>`to_char(${campaigns.startsAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

  const conditions = [];
  if (input.status) conditions.push(eq(campaigns.status, input.status));
  if (after) {
    conditions.push(
      sql`(${campaigns.startsAt} < ${after.startsAt}::timestamptz or (${campaigns.startsAt} = ${after.startsAt}::timestamptz and ${campaigns.id} < ${after.id}::uuid))`,
    );
  }

  const rows = await db
    .select({
      id: campaigns.id,
      status: campaigns.status,
      description: campaigns.description,
      requesterName: campaigns.requesterName,
      link: campaigns.link,
      entryPoints: campaigns.entryPoints,
      startsAt: campaigns.startsAt,
      startsIso: startsIsoExpr,
      endsAt: campaigns.endsAt,
      votingEndsAt: campaigns.votingEndsAt,
      slots: campaigns.slots,
      altText: campaignImages.altText,
    })
    .from(campaigns)
    .leftJoin(campaignImages, eq(campaignImages.campaignId, campaigns.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(campaigns.startsAt), desc(campaigns.id))
    .limit(ADMIN_PAGE_SIZE + 1);

  const hasMore = rows.length > ADMIN_PAGE_SIZE;
  const pageRows = hasMore ? rows.slice(0, ADMIN_PAGE_SIZE) : rows;
  const ids = pageRows.map((r) => r.id);
  const [placesMap, counts] = await Promise.all([
    placesForCampaigns(db, ids),
    countsForCampaigns(db, ids),
  ]);

  const items: RequestRow[] = pageRows.map((row) => ({
    campaignId: row.id,
    status: row.status as RequestRow["status"],
    description: row.description,
    requesterName: row.requesterName,
    link: row.link,
    referenceImage:
      row.altText !== null ? { url: `/api/requests/${row.id}/reference`, alt: row.altText } : null,
    prizes: {
      entryPoints: row.entryPoints,
      places: placesMap.get(row.id) ?? [],
    },
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    votingEndsAt: row.votingEndsAt.toISOString(),
    slots: row.slots,
    entryCount: counts.entries.get(row.id) ?? 0,
    reportCount: counts.reports.get(row.id) ?? 0,
  }));

  const last = pageRows.at(-1);
  return {
    items,
    nextCursor: hasMore && last ? encodeCursor({ startsAt: last.startsIso, id: last.id }) : null,
  };
}

/** One Request with its entries and conservative ranks (once voting has started). */
export async function getAdminRequest(db: Db, campaignId: string): Promise<RequestDetail> {
  const [row] = await db
    .select({
      id: campaigns.id,
      status: campaigns.status,
      description: campaigns.description,
      requesterName: campaigns.requesterName,
      link: campaigns.link,
      entryPoints: campaigns.entryPoints,
      startsAt: campaigns.startsAt,
      endsAt: campaigns.endsAt,
      votingEndsAt: campaigns.votingEndsAt,
      slots: campaigns.slots,
      altText: campaignImages.altText,
    })
    .from(campaigns)
    .leftJoin(campaignImages, eq(campaignImages.campaignId, campaigns.id))
    .where(eq(campaigns.id, campaignId));

  if (!row) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Request not found" });
  }

  const [placesMap, entryRows] = await Promise.all([
    placesForCampaigns(db, [row.id]),
    db
      .select({
        adId: adEntries.id,
        artistHandle: players.handle,
        state: adEntries.moderationState,
        mu: adEntries.mu,
        sigma: adEntries.sigma,
        pinRank: adEntries.pinRank,
        createdAt: adEntries.createdAt,
        strokes: adEntries.strokes,
        reports: sql<number>`count(${adReports.id})::int`,
      })
      .from(adEntries)
      .leftJoin(players, eq(players.id, adEntries.playerId))
      .leftJoin(adReports, eq(adReports.adId, adEntries.id))
      .where(eq(adEntries.campaignId, row.id))
      .groupBy(adEntries.id, players.handle)
      .orderBy(asc(adEntries.createdAt), asc(adEntries.id)),
  ]);

  const rankByAdId = new Map<string, number>();
  const status = row.status as RequestRow["status"];
  if (status === "voting" || status === "closed" || status === "pinned") {
    const approved = entryRows.filter((e) => e.state === "approved");
    if (status === "pinned" && approved.some((e) => e.pinRank !== null)) {
      const sorted = [...approved].sort(
        (a, b) =>
          (a.pinRank ?? Number.MAX_SAFE_INTEGER) - (b.pinRank ?? Number.MAX_SAFE_INTEGER) ||
          conservativeScore(b) - conservativeScore(a) ||
          a.createdAt.getTime() - b.createdAt.getTime() ||
          (a.adId < b.adId ? -1 : a.adId > b.adId ? 1 : 0),
      );
      for (const [i, entry] of sorted.entries()) {
        rankByAdId.set(entry.adId, entry.pinRank ?? i + 1);
      }
    } else {
      const sorted = [...approved].sort(
        (a, b) =>
          conservativeScore(b) - conservativeScore(a) ||
          a.createdAt.getTime() - b.createdAt.getTime() ||
          (a.adId < b.adId ? -1 : a.adId > b.adId ? 1 : 0),
      );
      for (const [i, entry] of sorted.entries()) {
        rankByAdId.set(entry.adId, i + 1);
      }
    }
  }

  const totalReports = entryRows.reduce((sum, e) => sum + e.reports, 0);

  return {
    request: {
      campaignId: row.id,
      status,
      description: row.description,
      requesterName: row.requesterName,
      link: row.link,
      referenceImage:
        row.altText !== null
          ? { url: `/api/requests/${row.id}/reference`, alt: row.altText }
          : null,
      prizes: {
        entryPoints: row.entryPoints,
        places: placesMap.get(row.id) ?? [],
      },
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
      votingEndsAt: row.votingEndsAt.toISOString(),
      slots: row.slots,
      entryCount: entryRows.length,
      reportCount: totalReports,
    },
    entries: entryRows.map((entry) => ({
      adId: entry.adId,
      artistHandle: entry.artistHandle ?? "Unknown ghost",
      state: entry.state as RequestDetail["entries"][number]["state"],
      reports: entry.reports,
      rank: rankByAdId.get(entry.adId) ?? null,
      strokes: entry.strokes as RequestDetail["entries"][number]["strokes"],
    })),
  };
}
