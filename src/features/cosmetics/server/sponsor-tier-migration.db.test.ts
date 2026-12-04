import { readFileSync } from "node:fs";
import path from "node:path";
import { inArray, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "~/server/db";
import { cosmetics } from "~/server/db/schema";

const MIGRATION = path.resolve(
  import.meta.dirname,
  "../../../../drizzle/0002_sponsor_usd_tiers.sql",
);
const IDS = ["gold-sticker-pack", "goldie", "golden-spoon"];

const runMigration = async () => {
  for (const statement of readFileSync(MIGRATION, "utf8").split("--> statement-breakpoint")) {
    await db.execute(sql.raw(statement));
  }
};

const tiers = async () =>
  Object.fromEntries(
    (
      await db
        .select({ id: cosmetics.id, tier: cosmetics.sponsorTier })
        .from(cosmetics)
        .where(inArray(cosmetics.id, IDS))
    ).map((row) => [row.id, row.tier]),
  );

describe("migration 0002 sponsor USD tiers", () => {
  it("moves a database seeded on SGD tiers to USD, and a second run changes nothing", async () => {
    await db.execute(sql`
      update ${cosmetics} set sponsor_tier = case id
        when 'gold-sticker-pack' then 'sgd-5' when 'goldie' then 'sgd-15' else 'sgd-50' end
      where id in ('gold-sticker-pack', 'goldie', 'golden-spoon')`);
    await runMigration();
    const expected = { "gold-sticker-pack": "usd-2", goldie: "usd-4", "golden-spoon": "usd-10" };
    expect(await tiers()).toEqual(expected);
    await runMigration();
    expect(await tiers()).toEqual(expected);
  });
});
