import { verifyAccessToken } from "./verify";

/** Supabase authenticator assurance level. `aal2` needs a verified second factor. */
export type AssuranceLevel = "aal1" | "aal2";

export interface SessionUser {
  id: string;
  /** False for a guest (anonymous Supabase user). */
  linked: boolean;
  /** Last non-anonymous provider on a linked account, else null. */
  provider: string | null;
  aal: AssuranceLevel;
  /** When the token's TOTP factor was verified, in epoch ms, else null. */
  totpAt: number | null;
}

/** The subset of Supabase access-token claims this app reads. */
export interface Claims {
  sub: string;
  is_anonymous?: boolean;
  app_metadata?: { providers?: string[] };
  aal?: string;
  /** Authentication methods with their time in epoch seconds. */
  amr?: { method?: string; timestamp?: number }[];
}

const BEARER_PREFIX = "Bearer ";

function totpTimeOf(amr: Claims["amr"]): number | null {
  const times = (Array.isArray(amr) ? amr : [])
    .filter((entry) => entry?.method === "totp" && Number.isFinite(entry.timestamp))
    .map((entry) => (entry.timestamp as number) * 1000);
  return times.length > 0 ? Math.max(...times) : null;
}

/** Map verified claims to a session. Roles never come from claims; admin rights are resolved per call. */
export function sessionFromClaims(claims: Claims): SessionUser {
  const linked = claims.is_anonymous === false;
  const provider = linked
    ? ((claims.app_metadata?.providers ?? []).filter((p) => p !== "anonymous").pop() ?? null)
    : null;
  return {
    id: claims.sub,
    linked,
    provider,
    aal: claims.aal === "aal2" ? "aal2" : "aal1",
    totpAt: totpTimeOf(claims.amr),
  };
}

/**
 * Resolve the caller session from a verified `Authorization: Bearer <token>` header.
 * Identity never comes from other headers. Any failure resolves to null.
 */
export async function getServerSession(headers: Headers): Promise<SessionUser | null> {
  const authorization = headers.get("authorization") ?? "";
  if (!authorization.startsWith(BEARER_PREFIX)) return null;
  const token = authorization.slice(BEARER_PREFIX.length);
  if (!token) return null;

  try {
    const claims = await verifyAccessToken(token);
    if (!claims?.sub) return null;
    return sessionFromClaims(claims);
  } catch {
    return null;
  }
}
