/**
 * Cleanup script to remove fake demo seed data: players and campaigns marked with `is_seed = true`.
 *
 * Deletion order:
 * 1. `votes` and `ad_reports` that reference or were made by seed players or their ads.
 * 2. `ad_entries` of seed players.
 * 3. `daily_submissions` of seed players.
 * 4. `inventory` of seed players.
 * 5. `points_ledger` of seed players.
 * 6. `players` marked with `is_seed = true`.
 * 7. Remaining `ad_entries` of campaigns marked with `is_seed = true` (their votes and reports cascade).
 * 8. `campaigns` marked with `is_seed = true`.
 *
 * The ledger delete runs inside one `db.transaction` that first runs
 * `alter table points_ledger disable trigger points_ledger_append_only`
 * and re-enables it before commit. The trigger stays on for everyone else.
 *
 * No router, procedure, query or leaderboard reads `is_seed` (requirement 13.3).
 */

import { eq, inArray, or, sql } from "drizzle-orm";
import type { db as defaultDb } from "~/server/db";
import {
  adEntries,
  adReports,
  campaigns,
  dailySubmissions,
  inventory,
  players,
  pointsLedger,
  votes,
} from "~/server/db/schema";

export type Db = typeof defaultDb;

/**
 * Guard refusing execution in production or preview environments.
 * Throws when NODE_ENV is "production" or VERCEL_ENV is "production" or "preview".
 */
export function assertNotProductionEnv(env: Record<string, string | undefined>): void {
  if (env.NODE_ENV === "production") {
    throw new Error("Refusing to unseed: NODE_ENV is production");
  }
  if (env.VERCEL_ENV === "production" || env.VERCEL_ENV === "preview") {
    throw new Error(`Refusing to unseed: VERCEL_ENV is ${env.VERCEL_ENV}`);
  }
}

/**
 * Removes all seed players and seed campaigns along with their dependent rows.
 * Safe to run multiple times: subsequent runs delete nothing and return 0 counts.
 */
export async function unseed(db: Db): Promise<{ players: number; campaigns: number }> {
  return await db.transaction(async (tx) => {
    // Disable append-only trigger for points_ledger to allow deleting seed rows
    await tx.execute(sql`alter table points_ledger disable trigger points_ledger_append_only`);
    try {
      const seedPlayers = await tx
        .select({ id: players.id })
        .from(players)
        .where(eq(players.isSeed, true));
      const seedPlayerIds = seedPlayers.map((p) => p.id);

      if (seedPlayerIds.length > 0) {
        // Find all ad entries belonging to seed players
        const seedPlayerAds = await tx
          .select({ id: adEntries.id })
          .from(adEntries)
          .where(inArray(adEntries.playerId, seedPlayerIds));
        const seedPlayerAdIds = seedPlayerAds.map((a) => a.id);

        // 1. Delete votes and ad_reports referencing or made by seed players or their ads
        if (seedPlayerAdIds.length > 0) {
          await tx
            .delete(votes)
            .where(
              or(
                inArray(votes.voterId, seedPlayerIds),
                inArray(votes.adLowId, seedPlayerAdIds),
                inArray(votes.adHighId, seedPlayerAdIds),
                inArray(votes.winnerId, seedPlayerAdIds),
              ),
            );

          await tx
            .delete(adReports)
            .where(
              or(
                inArray(adReports.reporterId, seedPlayerIds),
                inArray(adReports.adId, seedPlayerAdIds),
              ),
            );
        } else {
          await tx.delete(votes).where(inArray(votes.voterId, seedPlayerIds));
          await tx.delete(adReports).where(inArray(adReports.reporterId, seedPlayerIds));
        }

        // 2. Delete ad_entries of seed players
        await tx.delete(adEntries).where(inArray(adEntries.playerId, seedPlayerIds));

        // 3. Delete daily_submissions of seed players
        await tx.delete(dailySubmissions).where(inArray(dailySubmissions.playerId, seedPlayerIds));

        // 4. Delete inventory of seed players
        await tx.delete(inventory).where(inArray(inventory.playerId, seedPlayerIds));

        // 5. Delete points_ledger of seed players
        await tx.delete(pointsLedger).where(inArray(pointsLedger.playerId, seedPlayerIds));

        // 6. Delete seed players
        await tx.delete(players).where(inArray(players.id, seedPlayerIds));
      }

      // 7. Delete remaining ad_entries of seed campaigns (their votes and reports cascade) and the seed campaigns
      const seedCampaignsList = await tx
        .select({ id: campaigns.id })
        .from(campaigns)
        .where(eq(campaigns.isSeed, true));
      const seedCampaignIds = seedCampaignsList.map((c) => c.id);

      if (seedCampaignIds.length > 0) {
        await tx.delete(adEntries).where(inArray(adEntries.campaignId, seedCampaignIds));
        await tx.delete(campaigns).where(inArray(campaigns.id, seedCampaignIds));
      }

      return {
        players: seedPlayerIds.length,
        campaigns: seedCampaignIds.length,
      };
    } finally {
      // Re-enable trigger before committing transaction
      await tx.execute(sql`alter table points_ledger enable trigger points_ledger_append_only`);
    }
  });
}

// CLI entry point
if ((import.meta as unknown as { main?: boolean }).main) {
  try {
    assertNotProductionEnv(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  const { db } = await import("~/server/db");
  const result = await unseed(db);
  console.log(`unseed: deleted ${result.players} seed players, ${result.campaigns} seed campaigns`);
  process.exit(0);
}
