import type { FlagName } from "@repo/shared/contract";
import { type Db, db as defaultDb } from "~/server/db";
import { flagSettings } from "~/server/db/schema";
import { logError } from "~/server/log";

const CACHE_MS = 10_000;
const RETRY_MS = 5_000;

interface ConsoleFlagCacheOptions {
  load: () => Promise<{ name: string; value: boolean }[]>;
  now?: () => number;
}

/**
 * Flag values set in the console, read from Postgres at most every 10 seconds per instance.
 * A failed read keeps the last good values, or none, and retries after 5 seconds.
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

  return {
    async read(): Promise<Record<string, boolean>> {
      if (now() >= nextReadAt) {
        inFlight ??= refresh();
        await inFlight;
      }
      return values ?? {};
    },
    /** Drops the cached values, so this instance reads the store on its next call. */
    invalidate(): void {
      nextReadAt = Number.NEGATIVE_INFINITY;
    },
  };
}

export const consoleFlags = createConsoleFlagCache({
  load: () =>
    defaultDb.select({ name: flagSettings.name, value: flagSettings.value }).from(flagSettings),
});

/** Stores a console value for `name`. Call `consoleFlags.invalidate()` once the write commits. */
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
