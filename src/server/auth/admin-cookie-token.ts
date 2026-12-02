import { createHmac, timingSafeEqual } from "node:crypto";
import { ADMIN_ROLES, type AdminRole } from "@repo/shared/contract";
import { env } from "~/shared/config/env";

// Pure token code with no database import, so Proxy can verify the cookie without a DB read.

export const ADMIN_COOKIE = "__Host-os_admin";

interface CookieReader {
  get(name: string): { value: string } | undefined;
}

export interface AdminCookie {
  userId: string;
  /** When the TOTP verification behind this cookie happened. */
  totpAtMs: number;
  expiresAtMs: number;
  role: AdminRole;
}

const mac = (payload: string, secret: string) =>
  createHmac("sha256", secret).update(payload).digest("base64url");

/** `base64url(userId.totpAtMs.expiresAtMs.role).hmac`, signed with `ADMIN_SESSION_SECRET`. */
export function signAdminCookie(cookie: AdminCookie, secret = env.ADMIN_SESSION_SECRET): string {
  if (!secret) throw new Error("ADMIN_SESSION_SECRET is not set");
  const body = `${cookie.userId}.${cookie.totpAtMs}.${cookie.expiresAtMs}.${cookie.role}`;
  const payload = Buffer.from(body).toString("base64url");
  return `${payload}.${mac(payload, secret)}`;
}

/** The signed cookie, or null when it is missing, tampered, expired or malformed. */
export function readAdminCookie(
  store: CookieReader,
  now = Date.now(),
  secret = env.ADMIN_SESSION_SECRET,
): AdminCookie | null {
  const raw = store.get(ADMIN_COOKIE)?.value;
  if (!raw || !secret) return null;
  const [payload, signature, extra] = raw.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const expected = Buffer.from(mac(payload, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  const fields = Buffer.from(payload, "base64url").toString().split(".");
  if (fields.length !== 4) return null;
  const [userId, totpAt, expires, role] = fields as [string, string, string, string];
  const totpAtMs = Number(totpAt);
  const expiresAtMs = Number(expires);
  if (!userId || !(ADMIN_ROLES as readonly string[]).includes(role)) return null;
  if (!Number.isSafeInteger(totpAtMs) || !Number.isSafeInteger(expiresAtMs)) return null;
  if (expiresAtMs <= now) return null;
  return { userId, totpAtMs, expiresAtMs, role: role as AdminRole };
}
