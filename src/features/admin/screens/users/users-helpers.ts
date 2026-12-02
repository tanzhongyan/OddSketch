import { ADMIN_POINTS_ADJUST_MAX, type AdminRole } from "@repo/shared/contract";

/** Pure: returns a human explanation when points adjustment or banning is forbidden for a target. */
export function userActionRestriction(
  targetUserId: string,
  targetRole: AdminRole | null,
  viewerUserId: string,
): string | null {
  if (viewerUserId && targetUserId === viewerUserId) {
    return "You cannot adjust points or ban your own account.";
  }
  if (targetRole !== null) {
    return "You cannot adjust points or ban another admin.";
  }
  return null;
}

/** Pure: validates points delta input against `±ADMIN_POINTS_ADJUST_MAX` and non-zero integer rule. */
export function validatePointsDelta(
  raw: string,
): { ok: true; delta: number } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    return { ok: false, error: "Enter a whole number (positive or negative)." };
  }
  const delta = Number(trimmed);
  if (!Number.isSafeInteger(delta) || delta === 0) {
    return { ok: false, error: "Adjustment must be a non-zero whole number." };
  }
  if (delta < -ADMIN_POINTS_ADJUST_MAX || delta > ADMIN_POINTS_ADJUST_MAX) {
    return {
      ok: false,
      error: `Adjustment must be between -${ADMIN_POINTS_ADJUST_MAX.toLocaleString("en-US")} and +${ADMIN_POINTS_ADJUST_MAX.toLocaleString("en-US")}.`,
    };
  }
  return { ok: true, delta };
}

/** Pure: generates a UUID v4 idempotency key for a single open adjust-points form. */
export function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "00000000-0000-4000-8000-000000000000";
}
