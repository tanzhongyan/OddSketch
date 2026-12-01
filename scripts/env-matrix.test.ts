import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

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
