// Vitest globalSetup for the `db` project. Builds one migrated template database per migration set and
// hands its name to the workers, which clone a fresh database per test file (scripts/test-db-setup.ts).
// Files then share nothing, so they run in parallel and in any order.

import { createHash, randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import type { TestProject } from "vitest/node";

import { env } from "~/shared/config/env";

export interface TestDbContext {
  /** Connection URL to the server's `postgres` maintenance database. */
  adminUrl: string;
  /** Migrated database that each test file clones. */
  template: string;
  /** Name prefix for this run's per-file databases. */
  prefix: string;
}

declare module "vitest" {
  interface ProvidedContext {
    testDb: TestDbContext;
  }
}

const MIGRATIONS = join(import.meta.dirname, "..", "drizzle");
// A crashed run leaves its databases behind; the next run drops any older than this.
const STALE_MS = 6 * 60 * 60 * 1000;
// Serialises template builds between concurrent `vitest` runs on the same server.
const TEMPLATE_LOCK = 0x0dd5_7e57;

const withDatabase = (url: string, name: string) => {
  const next = new URL(url);
  next.pathname = `/${name}`;
  return next.toString();
};

const migrationsHash = () => {
  const hash = createHash("sha256");
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else hash.update(entry.name).update(readFileSync(full));
    }
  };
  walk(MIGRATIONS);
  return hash.digest("hex").slice(0, 12);
};

const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;

export default async function setup(project: TestProject) {
  const baseUrl = env.DATABASE_DIRECT_URL ?? env.DATABASE_URL;
  const baseName =
    new URL(baseUrl).pathname
      .slice(1)
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_") || "app";
  const adminUrl = withDatabase(baseUrl, "postgres");
  const template = `${baseName}_tmpl_${migrationsHash()}`;
  const runId = Date.now().toString(36);
  const prefix = `${baseName}_t_${runId}_${randomBytes(2).toString("hex")}`;

  const admin = postgres(adminUrl, { max: 1, onnotice: () => undefined });
  try {
    await admin`select pg_advisory_lock(${TEMPLATE_LOCK})`;
    try {
      const existing = await admin<{ datname: string }[]>`
        select datname from pg_database where datname like ${`${baseName}\\_t\\_%`}
          or datname like ${`${baseName}\\_tmpl\\_%`}`;
      for (const { datname } of existing) {
        const stamp = /_t_([0-9a-z]+)_/.exec(datname)?.[1];
        const stale = stamp
          ? Date.now() - Number.parseInt(stamp, 36) > STALE_MS
          : datname !== template;
        if (stale) await admin.unsafe(`drop database if exists ${quote(datname)} with (force)`);
      }
      if (!existing.some((row) => row.datname === template)) {
        await admin.unsafe(`create database ${quote(template)}`);
        const conn = postgres(withDatabase(baseUrl, template), {
          max: 1,
          onnotice: () => undefined,
        });
        try {
          await migrate(drizzle(conn), { migrationsFolder: MIGRATIONS });
        } catch (error) {
          await conn.end();
          await admin.unsafe(`drop database if exists ${quote(template)} with (force)`);
          throw error;
        }
        await conn.end();
      }
    } finally {
      await admin`select pg_advisory_unlock(${TEMPLATE_LOCK})`;
    }
  } finally {
    await admin.end();
  }

  project.provide("testDb", { adminUrl, template, prefix });

  return async () => {
    const sql = postgres(adminUrl, { max: 1, onnotice: () => undefined });
    try {
      const left = await sql<{ datname: string }[]>`
        select datname from pg_database where datname like ${`${prefix}\\_%`}`;
      for (const { datname } of left) {
        await sql.unsafe(`drop database if exists ${quote(datname)} with (force)`);
      }
    } finally {
      await sql.end();
    }
  };
}
