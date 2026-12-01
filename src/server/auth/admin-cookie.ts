import { createHmac, timingSafeEqual } from "node:crypto";
import type { AdminRole } from "@repo/shared/contract";
import { notFound } from "next/navigation";
import { db } from "~/server/db";
import { env } from "~/shared/config/env";
import { roleOfUser } from "./admin";

export const ADMIN_COOKIE = "__Host-os_admin";

interface CookieReader {
  get(name: string): { value: string } | undefined;
}

export interface AdminCookie {
  userId: string;
  /** When the TOTP verification behind this cookie happened. */
  totpAtMs: number;
  expiresAtMs: number;
}

const mac = (payload: string, secret: string) =>
  createHmac("sha256", secret).update(payload).digest("base64url");

/** `base64url(userId.totpAtMs.expiresAtMs).hmac`, signed with `ADMIN_SESSION_SECRET`. */
export function signAdminCookie(cookie: AdminCookie, secret = env.ADMIN_SESSION_SECRET): string {
  if (!secret) throw new Error("ADMIN_SESSION_SECRET is not set");
  const payload = Buffer.from(`${cookie.userId}.${cookie.totpAtMs}.${cookie.expiresAtMs}`).toString(
    "base64url",
  );
  return `${payload}.${mac(payload, secret)}`;
}

/** The signed cookie, or null when it is missing, tampered or expired. */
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
  const [userId, totpAt, expires, rest] = Buffer.from(payload, "base64url").toString().split(".");
  const totpAtMs = Number(totpAt);
  const expiresAtMs = Number(expires);
  if (!userId || rest !== undefined) return null;
  if (!Number.isSafeInteger(totpAtMs) || !Number.isSafeInteger(expiresAtMs)) return null;
  return expiresAtMs > now ? { userId, totpAtMs, expiresAtMs } : null;
}

/** `Set-Cookie` value for the admin cookie, valid until the admin session ends. */
export function adminCookieHeader(cookie: AdminCookie, now = Date.now()): string {
  const maxAge = Math.max(0, Math.floor((cookie.expiresAtMs - now) / 1000));
  return `${ADMIN_COOKIE}=${signAdminCookie(cookie)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
}

/** `Set-Cookie` value that clears the admin cookie. */
export const clearAdminCookieHeader = `${ADMIN_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;

/** @public The admin behind a console page request, or the plain 404. */
export async function requireAdmin(
  store: CookieReader,
): Promise<{ userId: string; role: AdminRole }> {
  const cookie = readAdminCookie(store);
  const role = cookie ? await roleOfUser(db, cookie.userId, cookie.totpAtMs) : null;
  if (!cookie || !role) notFound();
  return { userId: cookie.userId, role };
}

/** @public The super-admin behind a console page request, or the plain 404 (Staff included). */
export async function requireSuperAdmin(store: CookieReader): Promise<{ userId: string }> {
  const admin = await requireAdmin(store);
  if (admin.role !== "super_admin") notFound();
  return { userId: admin.userId };
}
