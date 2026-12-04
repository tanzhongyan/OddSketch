import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("~/server/db", () => ({ db: {} }));

import { SEED_MIGRATION_FILE, seedMigrationSql } from "./seed-migration";

const root = path.resolve(import.meta.dirname, "..");

describe("seed migration", () => {
  it("holds exactly the rows of the catalogue and power-up seed data", () => {
    expect(readFileSync(path.join(root, SEED_MIGRATION_FILE), "utf8")).toBe(seedMigrationSql());
  });

  it("inserts 53 cosmetics and 3 power-ups", () => {
    const [cosmetics = "", powerUps = ""] = seedMigrationSql().split("--> statement-breakpoint");
    expect(cosmetics.match(/^\('/gm)).toHaveLength(53);
    expect(powerUps.match(/^\('/gm)).toHaveLength(3);
  });

  it("seeds every sponsor item on a USD tier, the state 0002 moves older databases to", () => {
    expect(seedMigrationSql()).not.toContain("'sgd-");
    for (const [id, tier] of [
      ["gold-sticker-pack", "usd-2"],
      ["goldie", "usd-4"],
      ["golden-spoon", "usd-10"],
    ]) {
      const row = seedMigrationSql()
        .split("\n")
        .find((line) => line.startsWith(`('${id}',`));
      expect(row, id).toContain(`'${tier}'`);
    }
  });
});
