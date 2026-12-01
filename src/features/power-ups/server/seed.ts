import { POWER_UP_IDS, POWER_UP_SEED_PRICES } from "@repo/shared/contract";
import type { Db } from "~/server/db";
import { powerUps } from "~/server/db/schema";

/** Inserts each power-up with its seed price when missing. Never overwrites a staff price. */
export async function seedPowerUps(db: Db): Promise<{ inserted: number }> {
  const rows = await db
    .insert(powerUps)
    .values(POWER_UP_IDS.map((id) => ({ id, pricePoints: POWER_UP_SEED_PRICES[id] })))
    .onConflictDoNothing({ target: powerUps.id })
    .returning({ id: powerUps.id });
  return { inserted: rows.length };
}
