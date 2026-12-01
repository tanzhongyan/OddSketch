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

  it("inserts 46 cosmetics and 3 power-ups", () => {
    const [cosmetics = "", powerUps = ""] = seedMigrationSql().split("--> statement-breakpoint");
    expect(cosmetics.match(/^\('/gm)).toHaveLength(46);
    expect(powerUps.match(/^\('/gm)).toHaveLength(3);
  });
});
