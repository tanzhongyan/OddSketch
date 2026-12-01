import type { Db } from "~/server/db";
import { cosmetics } from "~/server/db/schema";
import { CATALOGUE_SEED } from "../catalogue";

/** Inserts every seed item whose id is missing. Never overwrites a row, so staff edits survive. */
export async function seedCatalogue(db: Db): Promise<{ inserted: number }> {
  const rows = await db
    .insert(cosmetics)
    .values(CATALOGUE_SEED.map((item) => ({ ...item })))
    .onConflictDoNothing({ target: cosmetics.id })
    .returning({ id: cosmetics.id });
  return { inserted: rows.length };
}
