import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "~/server/db";

describe("row level security on public tables", () => {
  it("every public table has relrowsecurity", async () => {
    const withoutRls = await db.execute<{ relname: string }>(sql`
      select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind in ('r', 'p')
        and c.relname <> '__drizzle_migrations'
        and not c.relrowsecurity
      order by c.relname
    `);
    expect(withoutRls.map((row) => row.relname)).toEqual([]);
  });

  it("no public policies exist", async () => {
    const policies = await db.execute<{ policyname: string; tablename: string }>(sql`
      select policyname, tablename from pg_policies where schemaname = 'public'
    `);
    expect(policies.map((row) => `${row.tablename}.${row.policyname}`)).toEqual([]);
  });
});
