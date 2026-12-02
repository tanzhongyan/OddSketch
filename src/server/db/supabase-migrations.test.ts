import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const migrationsDir = path.resolve(import.meta.dirname, "../../../supabase/migrations");

// Drizzle owns every public table. Supabase migrations may only hold Supabase-only schemas
// and must never add Realtime channel policies (rooms run on Cloudflare Durable Objects).
const publicTableReference =
  /\bpublic\.|\b(from|into|update|on|table|references|join)\s+(if\s+(not\s+)?exists\s+)?"?(players|rooms|votes|campaigns|ad_entries|ad_reports|inventory|points_ledger|match_results|daily_)/i;
const realtimePolicyReference = /\brealtime\.messages\b/i;

describe("supabase migrations", () => {
  it.each([
    'create policy x on "players" for select using (true);',
    "alter table if exists rooms enable row level security;",
    "create table t (p uuid references players (id));",
    "select * from votes join campaigns on true;",
  ])("the guard catches %s", (statement) => {
    expect(publicTableReference.test(statement)).toBe(true);
  });

  it("supabase migrations reference no public table and no realtime policies", () => {
    const files = existsSync(migrationsDir)
      ? readdirSync(migrationsDir).filter((name) => name.endsWith(".sql"))
      : [];
    const offenders = files.filter((name) => {
      const sql = readFileSync(path.join(migrationsDir, name), "utf8");
      return publicTableReference.test(sql) || realtimePolicyReference.test(sql);
    });
    expect(offenders).toEqual([]);
  });
});
