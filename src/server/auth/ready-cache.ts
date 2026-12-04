import type { Db } from "~/server/db";
import type { SessionUser } from "./index";

type Ensure = (db: Db, session: SessionUser) => Promise<"ready" | "merged">;

interface ReadyCacheOptions {
  ttlMs?: number;
  maxEntries?: number;
  now?: () => number;
}

/**
 * Wraps `ensurePlayer` so a player already found ready on this server instance skips its reads for
 * a short while. The key includes the link state, so a guest who links is checked again at once.
 * Merged players and failures are never cached.
 */
export function createReadyCache(
  ensure: Ensure,
  { ttlMs = 30_000, maxEntries = 5_000, now = Date.now }: ReadyCacheOptions = {},
): Ensure {
  const readyUntil = new Map<string, number>();
  return async (db, session) => {
    const key = `${session.id}:${session.linked ? (session.provider ?? "linked") : ""}`;
    const expires = readyUntil.get(key);
    if (expires !== undefined && expires > now()) return "ready";
    const result = await ensure(db, session);
    if (result === "ready") {
      readyUntil.delete(key);
      if (readyUntil.size >= maxEntries) {
        const oldest = readyUntil.keys().next().value;
        if (oldest !== undefined) readyUntil.delete(oldest);
      }
      readyUntil.set(key, now() + ttlMs);
    }
    return result;
  };
}
