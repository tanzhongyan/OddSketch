# Implementation Plan: Admin owner gate

**Goal:** Owner-only admin pages answer Staff with a real 404 from Proxy, so every admin page can share one loading screen.

**Architecture:** The signed Admin_Cookie gains the role. Proxy verifies the cookie (HMAC, no database) on four Owner_Routes and rewrites to a not-found path with status 404. The route groups from e3d40a1 are undone.

**Tech Stack:** Next.js 16 (proxy.ts), TypeScript, vitest, fast-check (already a dependency), Playwright.

**Spec:** `.kiro/specs/admin-owner-gate/requirements.md` and `design.md` — the plan argues from the spec, so executors read both.

## Global Constraints

- Owner_Routes are exactly `/admin/staff`, `/admin/audit`, `/admin/payments`, `/admin/flags` and their sub-paths.
- Proxy never imports `~/server/db`.
- Cookie name stays `__Host-os_admin`; `adminCookieHeader` attributes unchanged.
- Console URLs do not change; `e2e/admin/owner.spec.ts` is not edited.

## Review Focus

- `/admin/staffing` or `/admin/flagsx` must NOT be treated as owner routes (task 2 test).
- A cookie signed under the old 3-field format must read as null, not crash (task 1 test).
- A cookie with role `super_admin` but expired must 404 in Proxy (task 2 test).
- Proxy 404 must still carry `x-request-id` (task 2 test).
- `/admin` itself must keep its own loading screen and layout 404 for strangers (task 4 e2e).

## Tasks

- [x] 1. Role in the signed cookie
  - Files: create `src/server/auth/admin-cookie-token.ts`, test `src/server/auth/admin-cookie-token.test.ts`; modify `src/server/auth/admin-cookie.ts` (move sign/read out, re-export), `src/server/auth/admin-cookie.test.ts` (add `role` to fixtures), `src/app/api/admin/session/route.ts` (`role: access.role`) and its test if one exists.
  - Produces: `ADMIN_COOKIE`, `interface AdminCookie { userId: string; totpAtMs: number; expiresAtMs: number; role: AdminRole }`, `signAdminCookie(cookie: AdminCookie, secret?: string): string`, `readAdminCookie(store: { get(name: string): { value: string } | undefined }, now?: number, secret?: string): AdminCookie | null`.
  - Step 1: write failing tests in `admin-cookie-token.test.ts` (no db mock needed — that is the point): `"round-trips role"`, `"old 3-field cookie reads as null"`, `"unknown role reads as null"`, `"5 fields reads as null"`, `"expired reads as null"`, `"tampered signature reads as null"`.
  - Step 2: run `bun run test:unit src/server/auth`; expected FAIL (module not found).
  - Step 3: implement per design.md "Cookie"; re-export from `admin-cookie.ts`; set the role in the session route.
  - Step 4: run `bun run test:unit src/server/auth src/app/api/admin`; expected PASS.
  - _Requirements: 1.1, 1.2, 1.3_
- [x] 1.1 Property test P1 (round trip) with fast-check in `admin-cookie-token.test.ts`. _Validates: 1.1_
- [x] 1.2 Property test P2 (any single-character change, any role outside ADMIN_ROLES, any expiry <= now gives null). _Validates: 1.2_

- [x] 2. Proxy gate
  - Files: modify `src/proxy.ts`; create `src/proxy.test.ts`.
  - Consumes: `readAdminCookie`, `ADMIN_COOKIE` from task 1 (import from `~/server/auth/admin-cookie-token`, never from `admin-cookie.ts`).
  - Produces: `export function isOwnerRoute(pathname: string): boolean`.
  - Step 1: write failing tests: `isOwnerRoute` true for the 4 roots and `/admin/staff/x`, false for `/admin`, `/admin/staffing`, `/admin/flagsx`, `/staff`; proxy with no cookie on `/admin/payments` gives status 404 and `x-request-id`; staff cookie gives 404; expired super_admin cookie gives 404; valid super_admin cookie passes (not 404) with `x-request-id`; `/admin/users` with no cookie passes through (layout handles it). Build requests with `new NextRequest("http://localhost/admin/payments", { headers: { cookie: ... } })`, signing with a test secret via `vi.stubEnv("ADMIN_SESSION_SECRET", ...)` or the secret parameter.
  - Step 2: run `bun run test:unit src/proxy.test.ts`; expected FAIL.
  - Step 3: implement per design.md "Proxy": `NextResponse.rewrite(new URL("/__admin_not_found", request.url), { status: 404 })` with the request-id header set on it.
  - Step 4: run the same command; expected PASS.
  - _Requirements: 2.1, 2.2, 2.3, 2.4_
- [x] 2.1 Property test P3 (`isOwnerRoute` over arbitrary path strings). _Validates: 2.1_
- [x] 2.2 Property test P4 (any Owner_Route x any missing/invalid/staff cookie gives 404 with `x-request-id`). _Validates: 2.1, 2.4_

- [x] 3. One loading screen
  - Files: `git mv` every entry of `src/app/admin/(owner)/` and `src/app/admin/(console)/` back to `src/app/admin/`; remove the empty group folders; edit the comment in `src/app/admin/loading.tsx` to one line: owner-only 404 comes from Proxy (`src/proxy.ts`).
  - Step 1: move; run `ls src/app/admin`; expected no `(owner)` or `(console)`.
  - Step 2: run `bun x tsc --noEmit -p .` filtered to `src/app/admin`; expected no errors.
  - _Requirements: 3.1, 3.2, 3.3, 4.1_

- [ ] 4. Verify (open: owner step; needs Supabase keys and a local run)
  - Step 1: run `PREVIEW_URL= bun x playwright test e2e/admin e2e/admin-gate.spec.ts`; expected all pass, including `owner.spec.ts` (staff get status 404 on all four Owner_Routes) unchanged.
  - Step 2: run `make check` on a migrated local database; expected exit 0.
  - Step 3: run `make e2e`; expected exit 0.
  - _Requirements: 2.1, 3.1, 4.1, 4.2_
  - 2026-12-03: step 2 done (`make check` exits 0 on main); steps 1 and 3 (Playwright and `make e2e`) not run yet.

> Review fixes (review-admin-owner-gate.md findings 1, 3, 5): owner paths are matched after percent-decoding and slash collapsing, with a malformed escape treated as an owner route; the 404 rewrite carries the request headers.
