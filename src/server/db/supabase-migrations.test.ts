import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const migrationsDir = path.resolve(import.meta.dirname, "../../../supabase/migrations");

// Drizzle owns every public table. Supabase migrations may only hold Supabase-only schemas.
const publicTableReference =
  /\bpublic\.|\b(from|into|update|on|table)\s+(players|rooms|votes|campaigns|ad_entries|ad_reports|inventory|points_ledger|match_results|daily_)/i;

describe("supabase migrations", () => {
  it("supabase migrations reference no public table", () => {
    const files = readdirSync(migrationsDir).filter((name) => name.endsWith(".sql"));
    expect(files.length).toBeGreaterThan(0);
    const offenders = files.filter((name) =>
      publicTableReference.test(readFileSync(path.join(migrationsDir, name), "utf8")),
    );
    expect(offenders).toEqual([]);
  });
});
