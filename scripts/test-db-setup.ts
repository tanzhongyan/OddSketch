// Vitest setupFiles entry for the `db` project. Runs before each test file: clones the migrated template
// into a database of the file's own and points DATABASE_URL at it, then drops it when the file ends.
// Must not import ~/shared/config/env or ~/server/db, so they read the stubbed URL when the test loads them.

import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { afterAll, inject, vi } from "vitest";

const { adminUrl, template, prefix } = inject("testDb");
const name = `${prefix}_${randomBytes(4).toString("hex")}`;
const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;

const admin = postgres(adminUrl, { max: 1, onnotice: () => undefined });
try {
  // 55006: the template is briefly in use (another run building it); retry.
  for (let attempt = 0; ; attempt += 1) {
    try {
      await admin.unsafe(`create database ${quote(name)} template ${quote(template)}`);
      break;
    } catch (error) {
      if ((error as { code?: string }).code !== "55006" || attempt >= 20) throw error;
      await new Promise((resolve) => setTimeout(resolve, 100 + attempt * 50));
    }
  }
} finally {
  await admin.end();
}

const url = new URL(adminUrl);
url.pathname = `/${name}`;
vi.stubEnv("DATABASE_URL", url.toString());
vi.stubEnv("DATABASE_DIRECT_URL", url.toString());

afterAll(async () => {
  const shared = (
    globalThis as { conn?: { end: (options?: { timeout?: number }) => Promise<void> } }
  ).conn;
  await shared?.end({ timeout: 1 });
  const sql = postgres(adminUrl, { max: 1, onnotice: () => undefined });
  try {
    await sql.unsafe(`drop database if exists ${quote(name)} with (force)`);
  } finally {
    await sql.end();
  }
});
