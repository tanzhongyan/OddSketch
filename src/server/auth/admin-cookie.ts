import type { AdminRole } from "@repo/shared/contract";
import { notFound } from "next/navigation";
import { db } from "~/server/db";
import { roleOfUser } from "./admin";
import {
  ADMIN_COOKIE,
  type AdminCookie,
  readAdminCookie,
  signAdminCookie,
} from "./admin-cookie-token";

export { ADMIN_COOKIE, type AdminCookie, readAdminCookie, signAdminCookie };

interface CookieReader {
  get(name: string): { value: string } | undefined;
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
