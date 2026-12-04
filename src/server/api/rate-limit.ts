import { PARTNER_APPLY_DAILY_MAX } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { lt, sql } from "drizzle-orm";
import type { Db } from "~/server/db";
import { rateLimits } from "~/server/db/schema";
import { logError } from "~/server/log";
import { env } from "~/shared/config/env";
import { createMemoryRateLimiter, type RateLimitResult } from "./memory-limiter";
import { middleware, RateLimitError } from "./trpc";

export interface ClientIpOptions {
  /** Number of trusted reverse-proxy hops appending to `x-forwarded-for`. Defaults to 1. */
  trustedProxyHops?: number;
  /**
   * Trusted edge platform whose single-hop IP header may be read:
   * - `"auto"` (default): trusts `x-vercel-forwarded-for` / `x-real-ip` only when `env.VERCEL_ENV` is set; otherwise reads `x-forwarded-for` from the right.
   * - `"vercel"`: trusts `x-vercel-forwarded-for` (rightmost) then `x-real-ip`.
   * - `"cloudflare"`: trusts `cf-connecting-ip`.
   * - `"none"`: ignores platform headers and reads `x-forwarded-for` from the right (falling back to `x-real-ip` only if XFF is absent).
   */
  trustPlatform?: "auto" | "vercel" | "cloudflare" | "none";
}

const splitHeaderValues = (raw: string | null): string[] =>
  raw
    ? raw
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean)
    : [];

/**
 * Extract the caller IP from reverse-proxy headers without trusting spoofed
 * leftmost `x-forwarded-for` entries or unverified edge headers. Self-hosted
 * deployments behind Nginx/Caddy must ensure the proxy appends the client IP
 * to `x-forwarded-for` and strips untrusted headers.
 */
export function clientIpFrom(headers: Headers, options: number | ClientIpOptions = 1): string {
  const { trustedProxyHops = 1, trustPlatform = "auto" } =
    typeof options === "number" ? { trustedProxyHops: options } : options;
  const platform = trustPlatform === "auto" ? (env.VERCEL_ENV ? "vercel" : "none") : trustPlatform;

  if (platform === "cloudflare") {
    const cfIp = headers.get("cf-connecting-ip")?.trim();
    if (cfIp) return cfIp;
  }

  if (platform === "vercel") {
    const vercelParts = splitHeaderValues(headers.get("x-vercel-forwarded-for"));
    const pickedVercel = vercelParts[vercelParts.length - 1];
    if (pickedVercel) return pickedVercel;

    const realIp = headers.get("x-real-ip")?.trim();
    if (realIp) return realIp;
  }

  const forwardedParts = splitHeaderValues(headers.get("x-forwarded-for"));
  if (forwardedParts.length > 0) {
    const hops = Number.isFinite(trustedProxyHops) ? Math.max(1, Math.floor(trustedProxyHops)) : 1;
    const picked = forwardedParts[Math.max(0, forwardedParts.length - hops)];
    if (picked) return picked;
  }

  const realIpFallback = headers.get("x-real-ip")?.trim();
  return realIpFallback || "unknown";
}

/** An address may spend this many times a class's per-user limit, so a new guest account does not reset it. */
export const IP_LIMIT_FACTOR = 5;

/** Chance per call that old counter rows are deleted. */
const PURGE_CHANCE = 0.01;
const PURGE_AFTER_MS = 24 * 3_600_000;

export interface ConsumeSpec {
  /** Class name; part of every key. */
  class: string;
  limit: number;
  windowMs: number;
  userId: string | null;
  ip: string | null;
}

/**
 * Counts one call in the shared `rate_limits` table, so the limit holds across server instances.
 * Fixed windows: the count restarts at each multiple of `windowMs`. A caller with a session is
 * counted under its id and under its address (at `IP_LIMIT_FACTOR` times the limit); a caller with
 * no session only under its address. An address of "unknown" is one shared bucket, so with a session it also counts at the 5x limit.
 * Fails open: if the store cannot be reached the call is allowed and the error is logged.
 */
export async function consumeRateLimit(db: Db, spec: ConsumeSpec): Promise<RateLimitResult> {
  const nowMs = Date.now();
  const windowStartMs = Math.floor(nowMs / spec.windowMs) * spec.windowMs;
  const resetAtMs = windowStartMs + spec.windowMs;
  const buckets: { key: string; limit: number }[] = [];
  if (spec.userId) buckets.push({ key: `${spec.class}:u:${spec.userId}`, limit: spec.limit });
  if (spec.ip) {
    buckets.push({
      key: `${spec.class}:ip:${spec.ip}`,
      limit: spec.userId ? spec.limit * IP_LIMIT_FACTOR : spec.limit,
    });
  }
  if (buckets.length === 0) buckets.push({ key: `${spec.class}:unknown`, limit: spec.limit });
  // One statement, keys in a fixed order, so concurrent calls cannot deadlock on a shared address row.
  buckets.sort((a, b) => (a.key < b.key ? -1 : 1));
  try {
    const windowStart = new Date(windowStartMs);
    const rows = await db
      .insert(rateLimits)
      .values(buckets.map(({ key }) => ({ key, windowStart, count: 1 })))
      .onConflictDoUpdate({
        target: [rateLimits.key, rateLimits.windowStart],
        set: { count: sql`${rateLimits.count} + 1` },
      })
      .returning({ key: rateLimits.key, count: rateLimits.count });
    if (Math.random() < PURGE_CHANCE) {
      void db
        .delete(rateLimits)
        .where(lt(rateLimits.windowStart, new Date(nowMs - PURGE_AFTER_MS)))
        .catch(() => undefined);
    }
    const remaining = Math.min(
      ...buckets.map(({ key, limit }) => limit - (rows.find((row) => row.key === key)?.count ?? 0)),
    );
    return {
      allowed: remaining >= 0,
      remaining: Math.max(0, remaining),
      resetAtMs,
      retryAfterSeconds: remaining >= 0 ? 0 : Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000)),
    };
  } catch (error) {
    logError({
      requestId: "rate-limit",
      event: "rate_limit.store_failed",
      error: error instanceof Error ? error.message : "store error",
    });
    return { allowed: true, remaining: spec.limit, resetAtMs, retryAfterSeconds: 0 };
  }
}

interface RateLimitOptions {
  limit: number;
  windowMs: number;
  keyPrefix: string;
  /** `memory` counts per server instance with no database write; `shared` holds across instances. */
  store?: "shared" | "memory";
  /** `ip` counts only under the caller's address, at `limit`, whether or not it has a session. */
  scope?: "user" | "ip";
}

type MemoryLimiters = {
  user: ReturnType<typeof createMemoryRateLimiter>;
  ip: ReturnType<typeof createMemoryRateLimiter>;
};

/**
 * Counts one call in this instance's memory: under the caller's id, and under its address at
 * `IP_LIMIT_FACTOR` times the limit. Cheap enough for reads; each instance keeps its own counts.
 */
function consumeMemoryRateLimit(
  limiters: MemoryLimiters,
  spec: Pick<ConsumeSpec, "userId" | "ip">,
): RateLimitResult {
  const results: RateLimitResult[] = [];
  if (spec.userId) results.push(limiters.user.check(spec.userId));
  if (spec.ip) results.push(limiters.ip.check(spec.ip));
  const refused = results.find((result) => !result.allowed);
  if (refused) return refused;
  return results.reduce((low, next) => (next.remaining < low.remaining ? next : low));
}

/**
 * Middleware enforcing a rate limit. Compose after the auth procedure so the caller's id is
 * known: `.use(limits.<class>)`.
 */
function rateLimit(opts: RateLimitOptions) {
  const memory: MemoryLimiters | null =
    opts.store === "memory"
      ? {
          user: createMemoryRateLimiter({ limit: opts.limit, windowMs: opts.windowMs }),
          ip: createMemoryRateLimiter({
            limit: opts.limit * IP_LIMIT_FACTOR,
            windowMs: opts.windowMs,
          }),
        }
      : null;
  return middleware(async ({ ctx, next }) => {
    const who = {
      userId: opts.scope === "ip" ? null : ctx.ownerId,
      ip: clientIpFrom(ctx.headers),
    };
    const result = memory
      ? consumeMemoryRateLimit(memory, who)
      : await consumeRateLimit(ctx.db, {
          class: opts.keyPrefix,
          limit: opts.limit,
          windowMs: opts.windowMs,
          ...who,
        });
    if (!result.allowed) {
      throw new TRPCError({
        code: "TOO_MANY_REQUESTS",
        message: "Too many requests",
        cause: new RateLimitError(result.retryAfterSeconds),
      });
    }
    return next();
  });
}

/** The shared classes. Routes use `.use(limits.<class>)` only, so each class is one bucket. */
export const limits = {
  dailySubmit: rateLimit({ limit: 10, windowMs: 60_000, keyPrefix: "daily.submit" }),
  vote: rateLimit({ limit: 30, windowMs: 60_000, keyPrefix: "vote" }),
  adSubmit: rateLimit({ limit: 5, windowMs: 3_600_000, keyPrefix: "ad.submit" }),
  roomCreate: rateLimit({ limit: 10, windowMs: 600_000, keyPrefix: "room.create" }),
  roomJoin: rateLimit({ limit: 30, windowMs: 60_000, keyPrefix: "room.join" }),
  adView: rateLimit({ limit: 60, windowMs: 60_000, keyPrefix: "ad.view" }),
  read: rateLimit({ limit: 120, windowMs: 60_000, keyPrefix: "read", store: "memory" }),
  write: rateLimit({ limit: 30, windowMs: 60_000, keyPrefix: "write" }),
  shop: rateLimit({ limit: 20, windowMs: 3_600_000, keyPrefix: "shop" }),
  partnerApply: rateLimit({
    limit: PARTNER_APPLY_DAILY_MAX,
    windowMs: 86_400_000,
    keyPrefix: "partner.apply",
    scope: "ip",
  }),
  admin: rateLimit({ limit: 60, windowMs: 60_000, keyPrefix: "admin" }),
} as const;

/** Standard HTTP 429 response carrying Retry-After and the request id. */
export function rateLimitResponse(result: RateLimitResult, requestId: string): Response {
  return Response.json(
    { error: "Too many requests", requestId },
    {
      status: 429,
      headers: {
        "Retry-After": String(result.retryAfterSeconds),
        "X-RateLimit-Remaining": String(result.remaining),
        "x-request-id": requestId,
      },
    },
  );
}
