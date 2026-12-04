import { like } from "drizzle-orm";
import type { RateLimitResult } from "~/server/api/memory-limiter";
import { clientIpFrom, consumeRateLimit } from "~/server/api/rate-limit";
import { db } from "~/server/db";
import { rateLimits } from "~/server/db/schema";

const ANALYTICS_CLASS = "analytics";

/** Counts one analytics request against its IP: 60 a minute in the shared store. */
export function consumeAnalyticsRateLimit(headers: Headers): Promise<RateLimitResult> {
  return consumeRateLimit(db, {
    class: ANALYTICS_CLASS,
    limit: 60,
    windowMs: 60_000,
    userId: null,
    ip: clientIpFrom(headers),
  });
}

/** Clears the analytics counters, for tests that send many events. */
export async function resetAnalyticsRateLimit(): Promise<void> {
  await db.delete(rateLimits).where(like(rateLimits.key, `${ANALYTICS_CLASS}:%`));
}
