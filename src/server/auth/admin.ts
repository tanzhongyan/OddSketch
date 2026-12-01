import type { AdminRole } from "@repo/shared/contract";
import { eq } from "drizzle-orm";
import type { Db } from "~/server/db";
import { adminAllowlist } from "~/server/db/schema";
import { env, splitIdList } from "~/shared/config/env";
import type { SessionUser } from "./index";

/** How long an admin session lasts after the TOTP verification. */
export const ADMIN_SESSION_MS = 8 * 60 * 60 * 1000;

/** The super-admin ids from env, also when env validation is skipped. */
export function superAdminIds(): string[] {
  return splitIdList(env.SUPER_ADMIN_USER_IDS);
}

/** `ready` only at AAL2 with a TOTP verification younger than `ADMIN_SESSION_MS`. */
export function adminStep(session: SessionUser, now: number): "verify" | "ready" {
  if (session.aal !== "aal2" || session.totpAt === null) return "verify";
  return now - session.totpAt < ADMIN_SESSION_MS ? "ready" : "verify";
}

/**
 * The admin role a caller would have at AAL2, read fresh from env and the allowlist.
 * Null for no session, a guest, or anyone not listed.
 */
export async function listedRole(db: Db, session: SessionUser | null): Promise<AdminRole | null> {
  if (!session?.linked) return null;
  return roleOfUser(db, session.id);
}

/**
 * The admin role of a user id, read fresh from env and the allowlist. With `totpAtMs`, Staff whose
 * factor was reset at or after that verification get null.
 */
export async function roleOfUser(
  db: Db,
  userId: string,
  totpAtMs?: number,
): Promise<AdminRole | null> {
  if (superAdminIds().includes(userId)) return "super_admin";
  const [row] = await db
    .select({ factorResetAt: adminAllowlist.factorResetAt })
    .from(adminAllowlist)
    .where(eq(adminAllowlist.userId, userId))
    .limit(1);
  if (!row) return null;
  if (totpAtMs !== undefined && row.factorResetAt && row.factorResetAt.getTime() >= totpAtMs) {
    return null;
  }
  return "staff";
}
