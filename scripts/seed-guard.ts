/**
 * Shared target guard for the seed and unseed CLIs: they write to whatever DATABASE_URL
 * names, so refuse anything but a local database unless `--allow-remote` is passed and
 * the environment is not production.
 */

// shortcut: the docker service name is hard-coded to the compose service ("postgres"); rename it here if compose.yaml changes.
const LOCAL_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "[::1]",
  "postgres",
  "host.docker.internal",
]);

export const ALLOW_REMOTE_FLAG = "--allow-remote";

/** Arguments that are not flags, so a flag never shifts a positional argument. */
export function positionalArgs(args: readonly string[]): string[] {
  return args.filter((arg) => !arg.startsWith("--"));
}

export function assertSeedTarget(
  env: Record<string, string | undefined>,
  args: readonly string[],
): void {
  let host: string;
  try {
    const url = new URL(env.DATABASE_URL ?? "");
    // postgres.js lets ?host= / ?hostaddr= override the URL host, so judge the host it would use.
    host = url.searchParams.get("host") ?? url.hostname;
    // hostaddr is a second override, so it must be local too.
    const addr = url.searchParams.get("hostaddr");
    if (addr !== null && !LOCAL_HOSTS.has(addr.toLowerCase())) host = addr;
  } catch {
    throw new Error("DATABASE_URL must be set to a valid URL before seeding.");
  }
  if (LOCAL_HOSTS.has(host.toLowerCase())) return;
  if (!args.includes(ALLOW_REMOTE_FLAG)) {
    throw new Error(
      `Refusing to run: DATABASE_URL host "${host}" is not local. Pass ${ALLOW_REMOTE_FLAG} to seed a remote database.`,
    );
  }
  if (env.VERCEL_ENV === "production") {
    throw new Error("Refusing to run against a remote database in production.");
  }
}

function hostOf(value: string | undefined): string | null {
  try {
    return new URL(value ?? "").hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Dev accounts carry a published password, so both the database and Supabase Auth must be local;
 * `--allow-remote` never lifts this.
 */
export function assertDevAccountTarget(env: Record<string, string | undefined>): void {
  const db = hostOf(env.DATABASE_URL);
  if (db === null || !LOCAL_HOSTS.has(db)) {
    throw new Error("Refusing to create dev accounts: DATABASE_URL must point at a local host.");
  }
  const supabase = hostOf(env.NEXT_PUBLIC_SUPABASE_URL);
  if (supabase === null || !LOCAL_HOSTS.has(supabase)) {
    throw new Error(
      "Refusing to create dev accounts: NEXT_PUBLIC_SUPABASE_URL must point at a local host.",
    );
  }
}
