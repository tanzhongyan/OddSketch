import { invalidateBoard } from "~/features/ad-bounties/server";
import { cronAuthorized, unauthorized } from "~/server/cron";
import { db } from "~/server/db";
import { runRetention } from "~/server/retention";

/**
 * Scheduled retention cleanup route.
 * Guarded by `CRON_SECRET` bearer token verification.
 */
export async function GET(request: Request) {
  if (!cronAuthorized(request)) {
    return unauthorized();
  }

  const report = await runRetention(db, new Date());
  if (report.adsDeleted > 0) invalidateBoard();
  const hasErrors = Object.keys(report.errors).length > 0;

  return Response.json(report, { status: hasErrors ? 500 : 200 });
}
