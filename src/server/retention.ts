import { and, eq, inArray, isNotNull, lt } from "drizzle-orm";
import type { Db } from "~/server/db";
import {
  adEntries,
  adImpressions,
  adminAudit,
  campaigns,
  dailySubmissions,
  matchResults,
  partnerApplications,
  productEvents,
  rooms,
  voteIssuances,
  votes,
} from "~/server/db/schema";

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export const ROOM_EXPIRY_MS = 24 * 60 * 60 * 1000;
export const STROKES_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
export const MATCH_RESULTS_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
export const ADS_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
export const VOTES_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
export const VOTE_ISSUANCES_RETENTION_MS = 24 * 60 * 60 * 1000;
export const IMPRESSIONS_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
export const ADMIN_AUDIT_RETENTION_MS = 365 * 24 * 60 * 60 * 1000;
export const PRODUCT_EVENTS_RETENTION_MS = 400 * 24 * 60 * 60 * 1000;
export const CLOSED_PARTNER_APPLICATIONS_RETENTION_MS = 180 * 24 * 60 * 60 * 1000;

export interface RetentionReport {
  strokesCleared: number;
  roomsDeleted: number;
  matchResultsDeleted: number;
  adsDeleted: number;
  votesDeleted: number;
  issuancesDeleted: number;
  impressionsDeleted: number;
  auditDeleted: number;
  productEventsDeleted: number;
  partnerApplicationsDeleted: number;
  errors: Record<string, string>;
}

/**
 * Deletes the `rooms` row with the specified code only when its `last_activity_at`
 * is older than 24 hours. Returns whether the row was deleted.
 */
export async function releaseExpiredRoomCode(
  tx: Tx | Db,
  code: string,
  now: Date,
): Promise<boolean> {
  const cutoff = new Date(now.getTime() - ROOM_EXPIRY_MS);
  const deleted = await tx
    .delete(rooms)
    .where(and(eq(rooms.code, code), lt(rooms.lastActivityAt, cutoff)))
    .returning({ code: rooms.code });
  return deleted.length > 0;
}

/**
 * Runs retention cleanup according to the rules in requirement 8.1:
 * 1. Clears `daily_submissions.strokes` older than 30 days.
 * 2. Deletes `rooms` inactive for more than 24 hours.
 * 3. Deletes `match_results` older than 30 days.
 * 4. Deletes unpinned `ad_entries` older than 90 days (cascading to reports and votes).
 * 5. Deletes `votes` whose campaign voting ended more than 30 days ago.
 * 6. Deletes `admin_audit` rows older than 365 days.
 * 7. Deletes `vote_issuances` older than 1 day and `ad_impressions` older than 90 days.
 * 8. Deletes declined and archived `partner_applications` 180 days after their last change.
 *
 * Each rule executes independently in its own try/catch. A failing rule reports
 * its error in `errors` without halting subsequent rules.
 */
export async function runRetention(db: Db, now: Date): Promise<RetentionReport> {
  const report: RetentionReport = {
    strokesCleared: 0,
    roomsDeleted: 0,
    matchResultsDeleted: 0,
    adsDeleted: 0,
    votesDeleted: 0,
    issuancesDeleted: 0,
    impressionsDeleted: 0,
    auditDeleted: 0,
    productEventsDeleted: 0,
    partnerApplicationsDeleted: 0,
    errors: {},
  };

  try {
    const cutoff = new Date(now.getTime() - STROKES_RETENTION_MS);
    const updated = await db
      .update(dailySubmissions)
      .set({ strokes: null })
      .where(and(isNotNull(dailySubmissions.strokes), lt(dailySubmissions.createdAt, cutoff)))
      .returning({ id: dailySubmissions.id });
    report.strokesCleared = updated.length;
  } catch (error) {
    report.errors.strokes = error instanceof Error ? error.message : String(error);
  }

  try {
    const cutoff = new Date(now.getTime() - ROOM_EXPIRY_MS);
    const deleted = await db
      .delete(rooms)
      .where(lt(rooms.lastActivityAt, cutoff))
      .returning({ code: rooms.code });
    report.roomsDeleted = deleted.length;
  } catch (error) {
    report.errors.rooms = error instanceof Error ? error.message : String(error);
  }

  try {
    const cutoff = new Date(now.getTime() - MATCH_RESULTS_RETENTION_MS);
    const deleted = await db
      .delete(matchResults)
      .where(lt(matchResults.endedAt, cutoff))
      .returning({ id: matchResults.id });
    report.matchResultsDeleted = deleted.length;
  } catch (error) {
    report.errors.matchResults = error instanceof Error ? error.message : String(error);
  }

  try {
    const cutoff = new Date(now.getTime() - ADS_RETENTION_MS);
    const deleted = await db
      .delete(adEntries)
      .where(and(eq(adEntries.pinned, false), lt(adEntries.createdAt, cutoff)))
      .returning({ id: adEntries.id });
    report.adsDeleted = deleted.length;
  } catch (error) {
    report.errors.ads = error instanceof Error ? error.message : String(error);
  }

  try {
    const cutoff = new Date(now.getTime() - VOTES_RETENTION_MS);
    const expiredCampaigns = db
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(lt(campaigns.votingEndsAt, cutoff));
    const deleted = await db
      .delete(votes)
      .where(inArray(votes.campaignId, expiredCampaigns))
      .returning({ id: votes.id });
    report.votesDeleted = deleted.length;
  } catch (error) {
    report.errors.votes = error instanceof Error ? error.message : String(error);
  }

  try {
    const cutoff = new Date(now.getTime() - VOTE_ISSUANCES_RETENTION_MS);
    const deleted = await db
      .delete(voteIssuances)
      .where(lt(voteIssuances.issuedAt, cutoff))
      .returning({ id: voteIssuances.id });
    report.issuancesDeleted = deleted.length;
  } catch (error) {
    report.errors.voteIssuances = error instanceof Error ? error.message : String(error);
  }

  try {
    const cutoff = new Date(now.getTime() - IMPRESSIONS_RETENTION_MS);
    const deleted = await db
      .delete(adImpressions)
      .where(lt(adImpressions.createdAt, cutoff))
      .returning({ id: adImpressions.id });
    report.impressionsDeleted = deleted.length;
  } catch (error) {
    report.errors.adImpressions = error instanceof Error ? error.message : String(error);
  }

  try {
    const cutoff = new Date(now.getTime() - ADMIN_AUDIT_RETENTION_MS);
    const deleted = await db
      .delete(adminAudit)
      .where(lt(adminAudit.at, cutoff))
      .returning({ id: adminAudit.id });
    report.auditDeleted = deleted.length;
  } catch (error) {
    report.errors.audit = error instanceof Error ? error.message : String(error);
  }

  try {
    const cutoff = new Date(now.getTime() - PRODUCT_EVENTS_RETENTION_MS);
    const deleted = await db
      .delete(productEvents)
      .where(lt(productEvents.createdAt, cutoff))
      .returning({ id: productEvents.id });
    report.productEventsDeleted = deleted.length;
  } catch (error) {
    report.errors.productEvents = error instanceof Error ? error.message : String(error);
  }

  try {
    const cutoff = new Date(now.getTime() - CLOSED_PARTNER_APPLICATIONS_RETENTION_MS);
    const deleted = await db
      .delete(partnerApplications)
      .where(
        and(
          inArray(partnerApplications.status, ["declined", "archived"]),
          lt(partnerApplications.updatedAt, cutoff),
        ),
      )
      .returning({ id: partnerApplications.id });
    report.partnerApplicationsDeleted = deleted.length;
  } catch (error) {
    report.errors.partnerApplications = error instanceof Error ? error.message : String(error);
  }

  return report;
}
