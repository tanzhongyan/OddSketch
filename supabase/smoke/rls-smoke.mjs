// RLS smoke test against local Supabase.
//
// Verifies:
// (a) connection role bypasses RLS (rolbypassrls or rolsuper)
// (b) insert is readable by the connection
// (c) anonymous guest sees nothing through the public API
// (d) guest insert is refused
// (e) every public table has relrowsecurity and pg_policies has no public rows
//
// Run: make smoke-rls
// Or:  node --env-file-if-exists=.env supabase/smoke/rls-smoke.mjs

import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const dbUrl = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

const FIX_MESSAGE =
  "Supabase is not running: run 'supabase start' and copy the URL and anon key from 'supabase status' into .env";

if (!anonKey) {
  console.error(FIX_MESSAGE);
  process.exit(1);
}

try {
  const healthRes = await fetch(`${url}/auth/v1/health`, {
    signal: AbortSignal.timeout(3000),
  });
  if (!healthRes.ok) {
    console.error(FIX_MESSAGE);
    process.exit(1);
  }
} catch {
  console.error(FIX_MESSAGE);
  process.exit(1);
}

let sql;
try {
  sql = postgres(dbUrl, {
    connect_timeout: 3,
    max: 1,
    onnotice: () => {},
  });
  await sql`select 1`;
} catch {
  console.error(FIX_MESSAGE);
  if (sql) await sql.end({ timeout: 1 });
  process.exit(1);
}

const results = [];
const check = (name, pass, detail) => {
  results.push({ name, pass, detail });
};

let insertedId = null;

try {
  // (a) connection role in DATABASE_URL has rolbypassrls or rolsuper
  const [roleRow] = await sql`
    select rolbypassrls or rolsuper as bypass
    from pg_roles
    where rolname = current_user
  `;
  const roleBypasses = Boolean(roleRow?.bypass);
  check(
    "a: role bypasses RLS",
    roleBypasses,
    roleBypasses ? "rolbypassrls or rolsuper is true" : "role does not bypass RLS",
  );

  // (b) insert is readable by the connection
  insertedId = crypto.randomUUID();
  await sql`
    insert into players (id, handle)
    values (${insertedId}, 'smoke-test')
  `;
  const readRows = await sql`
    select id, handle
    from players
    where id = ${insertedId}
  `;
  const readable = readRows.length === 1 && readRows[0].id === insertedId;
  check(
    "b: insert is readable by the connection",
    readable,
    readable ? "row visible to connection" : "row not found",
  );

  // Anonymous guest client
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: authError } = await client.auth.signInAnonymously();
  if (authError) {
    throw new Error(`Anonymous sign-in failed: ${authError.message}`);
  }

  // (c) anonymous guest sees nothing through the public API
  const { data: selectData, error: selectError } = await client
    .from("players")
    .select()
    .eq("id", insertedId);
  const seesNothing =
    Boolean(selectError) ||
    (Array.isArray(selectData) && !selectData.some((row) => row.id === insertedId));
  check(
    "c: anonymous guest sees nothing",
    seesNothing,
    selectError ? `request rejected: ${selectError.message}` : "0 matching rows returned to guest",
  );

  // (d) guest insert is refused
  const { error: insertError } = await client
    .from("players")
    .insert({ id: crypto.randomUUID(), handle: "guest-test" });
  const insertRefused = Boolean(insertError);
  check(
    "d: guest insert is refused",
    insertRefused,
    insertRefused ? `refused (${insertError.message})` : "insert unexpectedly succeeded",
  );

  // (e) every public table has relrowsecurity true and pg_policies has no public rows
  const tablesWithoutRls = await sql`
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and c.relname <> '__drizzle_migrations'
      and not c.relrowsecurity
    order by c.relname
  `;
  const publicPolicies = await sql`
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
  `;
  const rlsValid = tablesWithoutRls.length === 0 && publicPolicies.length === 0;
  const eDetail = !rlsValid
    ? [
        tablesWithoutRls.length > 0
          ? `tables without RLS: ${tablesWithoutRls.map((r) => r.relname).join(", ")}`
          : null,
        publicPolicies.length > 0
          ? `public policies exist: ${publicPolicies.map((p) => `${p.tablename}.${p.policyname}`).join(", ")}`
          : null,
      ]
        .filter(Boolean)
        .join("; ")
    : "all public tables have RLS and zero public policies";
  check("e: every table has RLS and zero public policies", rlsValid, eDetail);
} catch (error) {
  check("smoke test execution", false, error instanceof Error ? error.message : String(error));
} finally {
  if (insertedId && sql) {
    try {
      await sql`delete from players where id = ${insertedId}`;
    } catch (cleanupError) {
      console.error(`Failed to clean up test row ${insertedId}:`, cleanupError);
    }
  }
  if (sql) {
    await sql.end({ timeout: 1 });
  }
}

for (const r of results) {
  console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}: ${r.detail}`);
}

const passed = results.length === 5 && results.every((r) => r.pass);
process.exit(passed ? 0 : 1);
