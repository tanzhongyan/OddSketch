/**
 * Resets a hosted Supabase database before launch: drops `public` and `drizzle`, deletes every
 * `auth.users` row, recreates `public` with Supabase's grants, then applies the migrations.
 * Usage: DATABASE_DIRECT_URL_<REF>=<url> bun scripts/db-reset-remote.ts --ref <ref>
 * Only refs that have a `DATABASE_DIRECT_URL_<REF>` variable are accepted, and you must type `RESET <ref>`.
 */

import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import postgres from "postgres";

const URL_PREFIX = "DATABASE_DIRECT_URL_";
const REF_PATTERN = /^[a-z0-9]+$/;

type Env = Record<string, string | undefined>;

export interface ResetInput {
  ref: string | undefined;
  confirmation: string | undefined;
  env: Env;
}

/** The refs that have a direct URL in the environment. */
export function knownRefs(env: Env): string[] {
  return Object.entries(env)
    .filter(([key, value]) => key.startsWith(URL_PREFIX) && value)
    .map(([key]) => key.slice(URL_PREFIX.length).toLowerCase())
    .sort();
}

/** The project ref a Supabase connection URL points at, or null when it names none or a query parameter could redirect it. */
export function refOfUrl(connectionUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(connectionUrl);
  } catch {
    return null;
  }
  for (const name of ["host", "hostaddr", "port", "options", "service"]) {
    if (url.searchParams.has(name)) return null;
  }
  const host = url.hostname.toLowerCase();
  const direct = /^db\.([a-z0-9]+)\.supabase\.co$/.exec(host);
  if (direct) return direct[1] ?? null;
  const pooled = /^postgres\.([a-z0-9]+)$/.exec(decodeURIComponent(url.username).toLowerCase());
  if (pooled && host.endsWith(".pooler.supabase.com")) return pooled[1] ?? null;
  return null;
}

/** Returns the database URL for a known ref whose host names that ref, or throws. */
export function resolveTarget(ref: string | undefined, env: Env): string {
  if (!ref || !REF_PATTERN.test(ref)) throw new Error("Pass --ref <project ref>.");
  const refs = knownRefs(env);
  if (!refs.includes(ref)) {
    throw new Error(
      `Refusing to reset "${ref}": it is not one of ${refs.map((r) => `"${r}"`).join(", ") || "no refs"} set as ${URL_PREFIX}<REF>.`,
    );
  }
  const name = `${URL_PREFIX}${ref.toUpperCase()}`;
  const url = env[name] ?? "";
  const hostRef = refOfUrl(url);
  if (hostRef !== ref) {
    throw new Error(
      `Refusing to reset: ${name} points at ${hostRef ? `project "${hostRef}"` : "a host that names no Supabase project"}, not "${ref}".`,
    );
  }
  return url;
}

export function assertConfirmed(ref: string, confirmation: string | undefined): void {
  if (confirmation !== `RESET ${ref}`) {
    throw new Error(`Refusing to reset: type exactly "RESET ${ref}" to confirm.`);
  }
}

/** Returns the database URL to reset, or throws when any guard fails. */
export function assertResetTarget({ ref, confirmation, env }: ResetInput): string {
  const url = resolveTarget(ref, env);
  assertConfirmed(ref as string, confirmation);
  return url;
}

const RESET_STATEMENTS = [
  "drop schema public cascade",
  "create schema public",
  "grant usage on schema public to anon, authenticated, service_role",
  "grant all on schema public to postgres, service_role",
  "alter default privileges for role postgres in schema public grant all on tables to postgres, anon, authenticated, service_role",
  "alter default privileges for role postgres in schema public grant all on sequences to postgres, anon, authenticated, service_role",
  "alter default privileges for role postgres in schema public grant all on functions to postgres, anon, authenticated, service_role",
  "drop schema if exists drizzle cascade",
  "delete from auth.users",
];

async function main() {
  const args = process.argv.slice(2);
  const ref = args[args.indexOf("--ref") + 1];
  let url: string;
  try {
    url = resolveTarget(args.includes("--ref") ? ref : undefined, process.env);
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }

  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const [tables] = await sql<{ n: number }[]>`
      select count(*)::int as n from pg_tables where schemaname in ('public', 'drizzle')`;
    const [users] = await sql<{ n: number }[]>`select count(*)::int as n from auth.users`;
    console.log(
      `Project ${ref} will lose: schemas public and drizzle (${tables?.n ?? 0} tables) and ${users?.n ?? 0} auth.users rows.`,
    );
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const confirmation = await rl.question(`Type "RESET ${ref}" to continue: `);
    rl.close();
    assertConfirmed(ref as string, confirmation);

    await sql.begin(async (tx) => {
      for (const statement of RESET_STATEMENTS) await tx.unsafe(statement);
    });
    console.log("Reset done. Applying migrations.");
  } finally {
    await sql.end();
  }

  const migrate = spawnSync("bun", ["run", "db:migrate"], {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, DATABASE_URL: url, DATABASE_DIRECT_URL: url },
  });
  if (migrate.status !== 0) process.exit(migrate.status ?? 1);

  const check = postgres(url, { max: 1, prepare: false });
  try {
    const [row] = await check<{ cosmetics: number; power_ups: number }[]>`
      select (select count(*) from cosmetics)::int as cosmetics, (select count(*) from power_ups)::int as power_ups`;
    console.log(`Migrated. Seeded ${row?.cosmetics} cosmetics and ${row?.power_ups} power-ups.`);
  } finally {
    await check.end();
  }
}

if (import.meta.main) await main();
