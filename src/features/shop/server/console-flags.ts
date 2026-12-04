import type { FlagName } from "@repo/shared/contract";
import { sql } from "drizzle-orm";
import { type Db, db as defaultDb } from "~/server/db";
import { flagSettings } from "~/server/db/schema";
import { logError } from "~/server/log";

const CACHE_MS = 10_000;
const RETRY_MS = 5_000;
const FIRST_READ_WAIT_MS = 500;
/** Postgres cancels the load query after this long. */
const STATEMENT_TIMEOUT_MS = 2_000;

interface ConsoleFlagCacheOptions {
  load: () => Promise<{ name: string; value: boolean }[]>;
  now?: () => number;
}

/**
 * Flag values set in the console, read from Postgres. The first `read()` on a cold instance waits
 * up to 500 ms for the load; after that it returns the last good values at once and refreshes in
 * the background every 10 seconds. A failed load retries after 5 seconds and keeps the last good
 * values, or none (`{}`), so the other flag sources apply.
 */
export function createConsoleFlagCache({ load, now = Date.now }: ConsoleFlagCacheOptions) {
  let values: Record<string, boolean> | null = null;
  let nextReadAt = Number.NEGATIVE_INFINITY;
  let inFlight: Promise<void> | null = null;

  const refresh = async (): Promise<void> => {
    try {
      const rows = await load();
      values = Object.fromEntries(rows.map((row) => [row.name, row.value]));
      nextReadAt = now() + CACHE_MS;
    } catch (error) {
      nextReadAt = now() + RETRY_MS;
      logError({
        requestId: "flags",
        event: "flags.console_unreadable",
        error: error instanceof Error ? error.message : "read error",
      });
    } finally {
      inFlight = null;
    }
  };

  const start = () => {
    inFlight ??= refresh();
    return inFlight;
  };

  return {
    async read(): Promise<Record<string, boolean>> {
      if (now() >= nextReadAt) void start();
      if (values === null && inFlight) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const wait = new Promise<void>((resolve) => {
          timer = setTimeout(resolve, FIRST_READ_WAIT_MS);
        });
        await Promise.race([inFlight, wait]);
        clearTimeout(timer);
      }
      return values ?? {};
    },
    /** Reloads now and waits for it, so a console write is visible on this instance at once. */
    async reload(): Promise<void> {
      await inFlight;
      nextReadAt = Number.NEGATIVE_INFINITY;
      await start();
    },
    /** Resolves when the refresh that `read()` started has finished. */
    async refreshing(): Promise<void> {
      await inFlight;
    },
  };
}

/** Reads every console flag value, cancelled by Postgres after `STATEMENT_TIMEOUT_MS`. */
export function loadConsoleFlags(db: Db) {
  return db.transaction(async (tx) => {
    await tx.execute(sql.raw(`set local statement_timeout = ${STATEMENT_TIMEOUT_MS}`));
    return tx.select({ name: flagSettings.name, value: flagSettings.value }).from(flagSettings);
  });
}

export const consoleFlags = createConsoleFlagCache({ load: () => loadConsoleFlags(defaultDb) });

/** Stores a console value for `name`. Call `consoleFlags.reload()` once the write commits. */
export async function setConsoleFlag(
  db: Pick<Db, "insert">,
  input: { name: FlagName; value: boolean; actorId: string },
): Promise<void> {
  const updatedAt = new Date();
  await db
    .insert(flagSettings)
    .values({ name: input.name, value: input.value, updatedBy: input.actorId, updatedAt })
    .onConflictDoUpdate({
      target: flagSettings.name,
      set: { value: input.value, updatedBy: input.actorId, updatedAt },
    });
}
