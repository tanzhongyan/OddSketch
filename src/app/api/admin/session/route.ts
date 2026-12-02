import { notFoundResponse } from "~/server/api/not-found";
import { getServerSession } from "~/server/auth";
import { ADMIN_SESSION_MS, resolveAdminAccess } from "~/server/auth/admin";
import { adminCookieHeader, clearAdminCookieHeader } from "~/server/auth/admin-cookie";
import { db } from "~/server/db";
import { logError, requestIdFrom } from "~/server/log";

/** Opens the console for an admin at AAL2: sets the signed admin cookie until the admin session ends. */
export async function POST(request: Request) {
  const session = await getServerSession(request.headers);
  const now = Date.now();
  const access = await resolveAdminAccess(db, session, now);
  if (!session || !access || session.totpAt === null || access.step !== "ready") {
    logError({
      requestId: requestIdFrom(request.headers),
      event: "admin.session_denied",
      userId: session?.id ?? null,
      error: access ? "step_up" : "not_listed",
    });
    return notFoundResponse();
  }
  const cookie = {
    userId: session.id,
    totpAtMs: session.totpAt,
    expiresAtMs: session.totpAt + ADMIN_SESSION_MS,
    role: access.role,
  };
  return new Response(null, {
    status: 204,
    headers: { "Set-Cookie": adminCookieHeader(cookie, now), "Cache-Control": "no-store" },
  });
}

/** Leaves the console: clears the admin cookie. */
export function DELETE() {
  return new Response(null, {
    status: 204,
    headers: { "Set-Cookie": clearAdminCookieHeader, "Cache-Control": "no-store" },
  });
}
