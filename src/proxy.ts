import { type NextRequest, NextResponse } from "next/server";
import { readAdminCookie } from "~/server/auth/admin-cookie-token";

const OWNER_ROOTS = ["/admin/staff", "/admin/audit", "/admin/payments", "/admin/flags"] as const;

/**
 * Owner-only console pages. Proxy answers Staff with a real 404 here, because a loading screen
 * would flush status 200 before the page's own notFound() runs.
 */
export function isOwnerRoute(pathname: string): boolean {
  const path = normalisePath(pathname);
  // A malformed escape cannot be matched safely, so it counts as an owner route (fail closed).
  if (path === null) return true;
  return OWNER_ROOTS.some((root) => path === root || path.startsWith(`${root}/`));
}

/** Decodes percent-escapes and collapses repeated slashes; null when an escape is malformed. */
function normalisePath(pathname: string): string | null {
  try {
    return decodeURIComponent(pathname).replace(/\/+/g, "/");
  } catch {
    return null;
  }
}

/**
 * Sets the request id every log line and error response carries. The matcher
 * skips static assets and images so they never become function invocations.
 * Owner routes answer the app's own not-found page with status 404 unless the
 * signed admin cookie carries role `super_admin`. No database read happens here.
 */
export function proxy(request: NextRequest) {
  const requestId = request.headers.get("x-request-id")?.trim() || crypto.randomUUID();
  const headers = new Headers(request.headers);
  headers.set("x-request-id", requestId);

  if (isOwnerRoute(request.nextUrl.pathname)) {
    const admin = readAdminCookie(request.cookies);
    if (admin?.role !== "super_admin") {
      const notFound = NextResponse.rewrite(new URL("/__admin_not_found", request.url), {
        status: 404,
        request: { headers },
      });
      notFound.headers.set("x-request-id", requestId);
      return notFound;
    }
  }

  const response = NextResponse.next({ request: { headers } });
  response.headers.set("x-request-id", requestId);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest|opengraph-image).*)",
  ],
};
