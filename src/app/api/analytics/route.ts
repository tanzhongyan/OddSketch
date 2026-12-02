import { clientAnalyticsPayloadSchema } from "@repo/shared/analytics";
import { like } from "drizzle-orm";
import { trackServer } from "~/server/analytics";
import { parseJsonBody } from "~/server/api/parse";
import { clientIpFrom, consumeRateLimit, rateLimitResponse } from "~/server/api/rate-limit";
import { getServerSession } from "~/server/auth";
import { db } from "~/server/db";
import { rateLimits } from "~/server/db/schema";
import { logError, logRequest, requestIdFrom } from "~/server/log";
import { recordProductEvent } from "~/server/product-events";
import { env } from "~/shared/config/env";

const ANON_COOKIE_NAME = "anon_id";
const ANON_ID_RE = /^anon_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readAnonCookie(headers: Headers): string | null {
  const rawCookie = headers.get("cookie");
  if (!rawCookie) return null;
  for (const part of rawCookie.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    if (part.slice(0, eqIdx).trim() !== ANON_COOKIE_NAME) continue;
    const value = part.slice(eqIdx + 1).trim();
    return ANON_ID_RE.test(value) ? value : null;
  }
  return null;
}

/** Clear the analytics counters in tests, since they now live in the database. */
export async function __resetAnalyticsRateLimitForTests(): Promise<void> {
  await db.delete(rateLimits).where(like(rateLimits.key, "analytics:%"));
}

/**
 * Client event intake. Rate-limits by IP in the shared store, validates against the client-only
 * taxonomy, derives a per-session or per-visitor anonymous id server-side, and
 * forwards via trackServer().
 */
export async function POST(request: Request) {
  const requestId = requestIdFrom(request.headers);
  const limit = await consumeRateLimit(db, {
    class: "analytics",
    limit: 60,
    windowMs: 60_000,
    userId: null,
    ip: clientIpFrom(request.headers),
  });
  if (!limit.allowed) {
    return rateLimitResponse(limit, requestId);
  }

  const parsed = await parseJsonBody(request, clientAnalyticsPayloadSchema);
  if (parsed instanceof Response) return parsed;

  const session = await getServerSession(request.headers);
  const existingAnonId = session ? null : readAnonCookie(request.headers);
  const generatedAnonId = session || existingAnonId ? null : `anon_${crypto.randomUUID()}`;
  const distinctId = session?.id ?? existingAnonId ?? generatedAnonId ?? "anon_fallback";

  const rawSlot = parsed.properties?.slot;
  const slot = typeof rawSlot === "string" && rawSlot.length > 0 ? rawSlot : null;
  // Fail open: losing an analytics row must not fail the visitor's request.
  try {
    await recordProductEvent(db, {
      event: parsed.event,
      playerId: session?.id ?? null,
      slot,
    });
  } catch (error) {
    logError({
      requestId,
      event: "analytics.store_failed",
      error: error instanceof Error ? error.message : "store error",
    });
  }

  const { tracked } = await trackServer({
    event: parsed.event,
    distinctId,
    properties: parsed.properties,
    processPersonProfile: Boolean(session),
  });

  const headers = new Headers({ "x-request-id": requestId });
  if (generatedAnonId) {
    const secure =
      env.NODE_ENV === "production" || request.url.startsWith("https:") ? "; Secure" : "";
    headers.set(
      "set-cookie",
      `${ANON_COOKIE_NAME}=${generatedAnonId}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure}`,
    );
  }

  logRequest({ requestId, event: "analytics", status: 200 });
  return Response.json({ tracked }, { headers });
}
