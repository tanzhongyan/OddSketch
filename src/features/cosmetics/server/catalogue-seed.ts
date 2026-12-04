import { sql } from "drizzle-orm";
import type { Db } from "~/server/db";
import { cosmetics } from "~/server/db/schema";
import { CATALOGUE_SEED } from "../catalogue";

const SEED_TIERS = sql.join(
  CATALOGUE_SEED.flatMap((item) =>
    item.sponsorTier === null ? [] : [sql`(${item.id}, ${item.sponsorTier})`],
  ),
  sql`, `,
);

/**
 * Inserts every seed item whose id is missing, and moves a seed sponsor item still on an old SGD
 * tier to its seed tier. Never overwrites anything else, so staff edits survive.
 */
export async function seedCatalogue(db: Db): Promise<{ inserted: number }> {
  const rows = await db
    .insert(cosmetics)
    .values(CATALOGUE_SEED.map((item) => ({ ...item })))
    .onConflictDoNothing({ target: cosmetics.id })
    .returning({ id: cosmetics.id });
  await db.execute(sql`
    update ${cosmetics} set sponsor_tier = seed.tier
    from (values ${SEED_TIERS}) as seed(id, tier)
    where ${cosmetics.id} = seed.id and ${cosmetics.sponsorTier} like 'sgd-%'`);
  return { inserted: rows.length };
}
