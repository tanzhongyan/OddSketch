import { env } from "~/shared/config/env";
import { verifyAccessToken } from "./verify";

export type UserRole = "user" | "admin";

export interface SessionUser {
  id: string;
  role: UserRole;
  /** False for a guest (anonymous Supabase user). */
  linked: boolean;
  /** Last non-anonymous provider on a linked account, else null. */
  provider: string | null;
}

/** The subset of Supabase access-token claims this app reads. */
export interface Claims {
  sub: string;
  is_anonymous?: boolean;
  app_metadata?: { providers?: string[] };
}

const BEARER_PREFIX = "Bearer ";

export function parseAdminIds(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean),
  );
}

export function sessionFromClaims(claims: Claims, adminIds: ReadonlySet<string>): SessionUser {
  const linked = claims.is_anonymous === false;
  const provider = linked
    ? ((claims.app_metadata?.providers ?? []).filter((p) => p !== "anonymous").pop() ?? null)
    : null;
  const role: UserRole = linked && adminIds.has(claims.sub) ? "admin" : "user";
  return { id: claims.sub, role, linked, provider };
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
    return sessionFromClaims(claims, parseAdminIds(env.ADMIN_USER_IDS));
  } catch {
    return null;
  }
}

/** @public Check whether a resolved session carries admin privileges. */
export function isAdmin(user: SessionUser | null): boolean {
  return user?.role === "admin";
}
