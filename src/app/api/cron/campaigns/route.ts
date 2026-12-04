import { invalidateBoard } from "~/features/ad-bounties/server";
import { runCampaignTransitions } from "~/features/ad-bounties/server/campaigns";
import { cronAuthorized, unauthorized } from "~/server/cron";
import { db } from "~/server/db";

/**
 * Scheduled campaign lifecycle transition route.
 * Guarded by `CRON_SECRET` bearer token verification.
 */
export async function GET(request: Request) {
  if (!cronAuthorized(request)) {
    return unauthorized();
  }

  const report = await runCampaignTransitions(db, new Date());
  invalidateBoard();
  const hasFailures = report.failures.length > 0;

  return Response.json(report, { status: hasFailures ? 500 : 200 });
}
