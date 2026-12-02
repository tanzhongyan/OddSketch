import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");

/** Extract top-level keys of the `server:` or `client:` schema blocks in `env.js`. */
function parseEnvJsKeys(source: string): string[] {
  const keys: string[] = [];
  for (const section of ["server", "client"]) {
    const match = source.match(new RegExp(`${section}:\\s*\\{([\\s\\S]*?)\\n {2}\\},`));
    if (!match?.[1]) throw new Error(`Could not locate ${section} block in env.js`);
    for (const line of match[1].split(/\r?\n/)) {
      const key = line.match(/^ {4}([A-Z][A-Z0-9_]+):/);
      if (key?.[1]) keys.push(key[1]);
    }
  }
  return keys;
}

/** Extract both active and commented variable assignments from `.env.example`. */
function parseEnvExampleKeys(source: string): string[] {
  const keys = new Set<string>();
  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^#?\s*([A-Z][A-Z0-9_]+)\s*=/);
    if (match?.[1]) keys.add(match[1]);
  }
  return [...keys];
}

/** Extract `{ name, readBy }` entries from the `## Environments` table in `DEVELOPMENT.md`. */
function parseDevMatrixRows(source: string): { name: string; readBy: string }[] {
  const heading = source.indexOf("## Environments");
  if (heading === -1) throw new Error("DEVELOPMENT.md has no ## Environments section");
  const after = source.slice(heading + "## Environments".length);
  const nextHeading = after.search(/\n## /);
  const section = nextHeading === -1 ? after : after.slice(0, nextHeading);

  const rows: { name: string; readBy: string }[] = [];
  for (const line of section.split(/\r?\n/)) {
    if (!line.startsWith("|")) continue;
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (cells.length < 5) continue;
    const [varCell, readByCell] = cells;
    if (!varCell || !readByCell || varCell === "Variable" || /^-+$/.test(varCell)) continue;
    for (const [, name] of varCell.matchAll(/`([A-Z][A-Z0-9_]+)`/g)) {
      if (name) rows.push({ name, readBy: readByCell });
    }
  }
  return rows;
}

const NON_APP_ENV_EXAMPLE_KEYS = new Set([
  "POSTGRES_PORT",
  "SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID",
  "SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET",
  "SUPABASE_AUTH_EXTERNAL_DISCORD_CLIENT_ID",
  "SUPABASE_AUTH_EXTERNAL_DISCORD_SECRET",
]);

describe("environment matrix drift", () => {
  const envJs = read("src/shared/config/env.js");
  const envExample = read(".env.example");
  const developmentMd = read("DEVELOPMENT.md");
  const readmeMd = read("README.md");

  const envJsKeys = parseEnvJsKeys(envJs)
    .filter((key) => key !== "NODE_ENV")
    .sort();
  const envExampleAllKeys = parseEnvExampleKeys(envExample).sort();
  const envExampleAppKeys = envExampleAllKeys
    .filter((key) => !NON_APP_ENV_EXAMPLE_KEYS.has(key))
    .sort();
  const matrixRows = parseDevMatrixRows(developmentMd);
  const matrixAllKeys = [...new Set(matrixRows.map((row) => row.name))].sort();
  const matrixAppKeys = [
    ...new Set(
      matrixRows
        .filter((row) => /\b(app server|browser)\b/i.test(row.readBy))
        .map((row) => row.name),
    ),
  ].sort();

  it("env.js, .env.example, and DEVELOPMENT.md list the exact same app variables", () => {
    expect(envExampleAppKeys).toEqual(envJsKeys);
    expect(matrixAppKeys).toEqual(envJsKeys);
  });

  it("every variable in .env.example appears in the DEVELOPMENT.md Environments table", () => {
    const missing = envExampleAllKeys.filter((key) => !matrixAllKeys.includes(key));
    expect(missing).toEqual([]);
  });

  it("ADMIN_USER_IDS does not appear in env.js, .env.example, DEVELOPMENT.md, or README.md", () => {
    for (const [label, content] of [
      ["env.js", envJs],
      [".env.example", envExample],
      ["DEVELOPMENT.md", developmentMd],
      ["README.md", readmeMd],
    ] as const) {
      expect(content, label).not.toMatch(/\bADMIN_USER_IDS\b/);
    }
  });

  it(".env.example does not contain a hard-coded oddsketch.app placeholder", () => {
    expect(envExample.toLowerCase()).not.toContain(["oddsketch", "app"].join("."));
  });
});

describe("env guard: SKIP_ENV_VALIDATION and the service role key", () => {
  const loadEnv = async (overrides: Record<string, string | undefined>) => {
    vi.resetModules();
    for (const [key, value] of Object.entries(overrides)) vi.stubEnv(key, value ?? "");
    return import("../src/shared/config/env.js");
  };
  const ID = "11111111-1111-4111-8111-111111111111";
  const INVALID_OR_MISSING = /Invalid environment variables|must be set in production/;
  const PRODUCTION_ENV: Record<string, string> = {
    NODE_ENV: "production",
    VERCEL_ENV: "production",
    NEXT_BUILDING: "",
    SKIP_ENV_VALIDATION: "",
    DATABASE_URL: "postgresql://postgres:password@localhost:5432/OddSketch",
    NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
    SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
    SUPER_ADMIN_USER_IDS: ID,
    ADMIN_SESSION_SECRET: "a".repeat(32),
    WORKER_URL: "https://rooms.example.com",
    WORKER_SECRET: "w".repeat(32),
    POWERUP_PROOF_SECRET: "p".repeat(32),
    NEXT_PUBLIC_ROOMS_URL: "wss://rooms.example.com",
    OPENAI_API_KEY: "sk-test-openai",
    STRIPE_SECRET_KEY: "sk_test_123",
    STRIPE_WEBHOOK_SECRET: "whsec_test_123",
    CRON_SECRET: "c".repeat(32),
    NEXT_PUBLIC_SITE_URL: "https://a.example",
  };
  const cleared = Object.fromEntries(
    Object.keys(PRODUCTION_ENV)
      .filter((k) => k !== "DATABASE_URL")
      .map((k) => [k, undefined]),
  );

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("boots in production when everything is set", async () => {
    await expect(loadEnv(PRODUCTION_ENV)).resolves.toBeDefined();
  });

  it("requires SUPABASE_SERVICE_ROLE_KEY in production", async () => {
    await expect(
      loadEnv({ ...PRODUCTION_ENV, SUPABASE_SERVICE_ROLE_KEY: undefined }),
    ).rejects.toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
  });

  it("still honours SKIP_ENV_VALIDATION outside production (Storybook, knip)", async () => {
    await expect(
      loadEnv({ ...cleared, NODE_ENV: "development", SKIP_ENV_VALIDATION: "1" }),
    ).resolves.toBeDefined();
  });

  it("ignores SKIP_ENV_VALIDATION when VERCEL_ENV=production", async () => {
    await expect(
      loadEnv({
        ...cleared,
        NODE_ENV: "development",
        VERCEL_ENV: "production",
        SKIP_ENV_VALIDATION: "1",
      }),
    ).rejects.toThrow(INVALID_OR_MISSING);
  });

  it("ignores SKIP_ENV_VALIDATION when NODE_ENV=production", async () => {
    await expect(
      loadEnv({ ...cleared, NODE_ENV: "production", SKIP_ENV_VALIDATION: "1" }),
    ).rejects.toThrow(INVALID_OR_MISSING);
  });

  it("skips validation for `next build` (NEXT_BUILDING=1) with SKIP_ENV_VALIDATION and no DATABASE_URL", async () => {
    await expect(
      loadEnv({
        ...cleared,
        DATABASE_URL: undefined,
        NODE_ENV: "production",
        SKIP_ENV_VALIDATION: "1",
        NEXT_BUILDING: "1",
      }),
    ).resolves.toBeDefined();
  });

  it("does not skip on NEXT_BUILDING=1 without SKIP_ENV_VALIDATION", async () => {
    await expect(
      loadEnv({
        ...cleared,
        DATABASE_URL: undefined,
        NODE_ENV: "production",
        NEXT_BUILDING: "1",
      }),
    ).rejects.toThrow(/Invalid environment variables/);
  });

  it("never skips on NEXT_BUILDING=1 when VERCEL_ENV=production", async () => {
    await expect(
      loadEnv({
        ...cleared,
        DATABASE_URL: undefined,
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        SKIP_ENV_VALIDATION: "1",
        NEXT_BUILDING: "1",
      }),
    ).rejects.toThrow(/Invalid environment variables/);
  });

  it("keeps skipping in the browser (window defined) with NODE_ENV=production, as Storybook does", async () => {
    vi.stubGlobal("window", {});
    try {
      await expect(
        loadEnv({ ...cleared, NODE_ENV: "production", SKIP_ENV_VALIDATION: "1" }),
      ).resolves.toBeDefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not require SUPABASE_SERVICE_ROLE_KEY in preview", async () => {
    await expect(
      loadEnv({
        ...PRODUCTION_ENV,
        NODE_ENV: "production",
        VERCEL_ENV: "preview",
        SUPABASE_SERVICE_ROLE_KEY: undefined,
        NEXT_PUBLIC_SITE_URL: undefined,
      }),
    ).resolves.toBeDefined();
  });
});
