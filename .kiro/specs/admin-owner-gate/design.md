# Design

## Approaches

1. Route groups `(owner)` / `(console)`, loading screen only in `(console)` (built in e3d40a1). Works, but two folder names to keep straight and owner pages get no loading screen.
2. Proxy check with the role in the signed cookie (picked by the owner). One loading screen for all admin pages and a real 404 on owner pages; costs one HMAC check on four routes, no database read.
3. Accept status 200 with the not-found body and loosen the e2e test. Least work, but reveals that owner pages exist. Rejected.

## Why Proxy

`loading.tsx` wraps the pages below it in a Suspense boundary; showing its fallback starts streaming with status 200, so a later `notFound()` cannot change the status. The admin layout's `requireAdmin` still returns a real 404 to non-admins, because a loading screen does not wrap the layout of its own folder. The owner check is per page, inside the boundary, so it cannot. Proxy runs before rendering and can answer 404 (Next.js 16 docs, loading.js, "Status codes").

## Cookie

- New file `src/server/auth/admin-cookie-token.ts`: `ADMIN_COOKIE`, type `AdminCookie` (`userId`, `totpAtMs`, `expiresAtMs`, `role: AdminRole`), `signAdminCookie`, `readAdminCookie`. Imports only `node:crypto`, the `AdminRole` type / `ADMIN_ROLES` from `@repo/shared/contract`, and env. No database import.
- Payload: `base64url(userId.totpAtMs.expiresAtMs.role).hmac`. Read checks the HMAC first (timing-safe), then exactly 4 fields, safe integers, role in `ADMIN_ROLES`, not expired.
- `src/server/auth/admin-cookie.ts` re-exports these and keeps `adminCookieHeader`, `clearAdminCookieHeader`, `requireAdmin`, `requireSuperAdmin`, unchanged in behaviour.
- `src/app/api/admin/session/route.ts` adds `role: access.role` (`resolveAdminAccess` returns it).

## Proxy

- `isOwnerRoute(pathname: string): boolean`, pure, exported.
- For an Owner_Route: `readAdminCookie(request.cookies)`. Missing or role not `super_admin` returns `NextResponse.rewrite(new URL("/__admin_not_found", request.url), { status: 404 })`; that path matches no route, so the app's own not-found page renders, the same as any unknown URL.
- Every response, the rewrite included, carries `x-request-id`. Matcher unchanged.

## Files

Undo the route groups with `git mv` back to `src/app/admin/<name>`. Single `src/app/admin/loading.tsx`; its comment says the owner-only 404 comes from Proxy.

## Left to the builder

Test helper shapes, exact import order, how `request.cookies` is adapted to the reader interface.

## Calls made by the conductor

- A Staff promoted to Super_Admin reaches owner pages after their next admin sign-in.
- Proxy's 404 is the app's ordinary not-found page.

## Correctness properties

- P1: For any userId, totpAtMs, expiresAtMs > now and role in ADMIN_ROLES, `readAdminCookie(sign(c))` equals c. Validates: 1.1
- P2: For any signed cookie and any single-character change to it, any extra or missing field, any role outside ADMIN_ROLES, or any expiresAtMs <= now, `readAdminCookie` returns null. Validates: 1.2
- P3: For any path string, `isOwnerRoute` is true exactly when the path equals one of the four roots or starts with a root followed by `/`. Validates: 2.1
- P4: For any Owner_Route and any cookie that is missing, invalid or role `staff`, Proxy answers 404 and sets `x-request-id`. Validates: 2.1, 2.4
