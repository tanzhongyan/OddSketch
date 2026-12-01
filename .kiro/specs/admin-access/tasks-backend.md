# Implementation Plan: admin-access (backend)

**Goal:** Gate every admin page and procedure on a linked account, the env super-admin list or the staff allowlist, and TOTP at AAL2 inside an 8-hour window. Everyone else gets a plain 404 and `NOT_FOUND`.

**Architecture:** `listedRole` and `adminStep` in `src/server/auth/admin.ts` decide who is an admin. `adminProcedure` and `superAdminProcedure` in `src/server/api/trpc.ts` apply them on every call. A signed `__Host-os_admin` cookie, set by `/api/admin/session`, lets the console layout render on the server. `recordAudit` writes the append-only `admin_audit` table.

**Tech Stack:** TypeScript strict, tRPC 11, Drizzle, Supabase Auth (`getClaims`, MFA, admin API), Vitest, Playwright, `node:crypto`.

**Spec:** [requirements.md](requirements.md) and [design.md](design.md). Frontend: [tasks-frontend.md](tasks-frontend.md).

**Owner:** Weishen (`@weishenl`). Contract tasks are reviewed by both owners.

## Global Constraints

- Gates: `make verify` while working, `make check` before merging. Branches `be/<topic>`.
- The contract change in task 1 merges as its own pull request first.
- Existing tests change only for the contract changes named here:
  - Task 2 rewrites the admin-role cases in `src/server/auth/index.test.ts`, because `SessionUser` loses `role` and gains `aal` and `totpAt`.
  - Task 4 rewrites the admin cases in `src/server/api/trpc.db.test.ts` and `src/server/api/procedures.db.test.ts`, because a refused admin call becomes `NOT_FOUND`.
- Run `make db-generate` after each schema change; `make db-check` must pass.
- Commits: Conventional Commits, explicit paths, never `git add -A`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1", "2", "3"] },
    { "id": 1, "tasks": ["4"] },
    { "id": 2, "tasks": ["5", "6"] },
    { "id": 3, "tasks": ["7"] }
  ]
}
```

| Task | Side | Needs                                   | Blocks                                     |
| ---- | ---- | --------------------------------------- | ------------------------------------------ |
| 1    | Both | nothing                                 | 4, 6                                       |
| 2    | BE   | nothing                                 | 4                                          |
| 3    | BE   | nothing                                 | 4, 6                                       |
| 4    | BE   | 1, 2, 3                                 | 5, 6, admin-console tasks                  |
| 5    | BE   | 4                                       | 7, frontend F1                             |
| 6    | BE   | 4                                       | 7, admin-console frontend F9               |
| 7    | BE   | 5, 6, platform local Supabase with TOTP | frontend F1, every admin-console UI ticket |

## Tasks

- [x] 1. (Both) Admin gate contract
  - Files: `packages/shared/contract/api/admin.ts`, `packages/shared/contract/api/routes.ts`, `packages/shared/contract/fixtures/routes.ts`, `packages/shared/contract/api/api.test.ts`
  - Produces: `ADMIN_ACTIONS`; `adminWhoamiSchema` as `{ step: "verify" } | { step: "ready", role }`; `grantStaffInputSchema`, `revokeStaffInputSchema`, `resetStaffFactorInputSchema`, `staffListSchema`; `RouteLevel` value `superAdmin`; limit class `admin`; the four staff routes in `routeContract` with fixtures; `feedback.listAll` removed from `routeContract`
  - Proof: `bun run test:unit packages/shared/contract`
  - _Requirements: 3.1, 6.5, 8.1, 8.4, 9.5_

- [x] 2. (BE) Env list and session facts
  - Files: `src/shared/config/env.js`, `src/shared/config/env.test.ts`, `src/server/auth/index.ts`, `src/server/auth/index.test.ts`, `.env.example`, `DEVELOPMENT.md`, `README.md`
  - Produces: `SUPER_ADMIN_USER_IDS` parsed to a UUID list (trimmed, deduplicated, boot failure on a bad entry); `ADMIN_SESSION_SECRET` (32 characters minimum, required in production); `SessionUser` with `aal` and `totpAt` and no `role`; `ADMIN_USER_IDS`, `parseAdminIds` and `isAdmin` deleted
  - Proof: `bun run test:unit src/shared/config src/server/auth`
  - _Requirements: 1.3, 1.6, 1.7, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 5.9_

- [x] 3. (BE) Allowlist and audit tables
  - Files: `src/server/db/schema.ts`, a generated migration under `drizzle/`, a custom SQL migration for the audit trigger, `src/server/auth/audit.ts`, `src/server/auth/audit.db.test.ts`, `src/server/retention.ts`, `src/server/retention.db.test.ts`
  - Produces: `admin_allowlist` (role check `staff` only) and `admin_audit` with row-level security and no policy; a trigger rejecting updates and deletes younger than 365 days; `recordAudit(tx, entry)`; retention of audit rows older than 365 days
  - Proof: `bun run test src/server/auth/audit.db.test.ts src/server/retention.db.test.ts`
  - _Requirements: 1.5, 3.8, 9.4, 9.5, 9.6, 9.7_

- [x] 4. (BE) Admin procedures, gate probe and the admin feature
  - Files: `src/server/auth/admin.ts`, `src/server/auth/admin.test.ts`, `src/server/api/trpc.ts`, `src/server/api/rate-limit.ts`, `src/server/api/trpc.db.test.ts`, `src/server/api/procedures.db.test.ts`, create `src/server/api/admin-gate.db.test.ts`; run `make new-feature name=admin`; create `src/features/admin/server/router.ts` and `src/features/admin/server/requests.ts` from `src/features/ad-bounties/server/admin-router.ts`, then delete that file; `src/server/api/root.ts`; `src/features/feedback/server/router.ts` (delete `listAll`; admin-console backend B8 adds `admin.feedback.list`)
  - Produces: `listedRole`, `adminStep`, `ADMIN_SESSION_MS`; `adminProcedure` and `superAdminProcedure` on `publicProcedure` with `NOT_FOUND`, a JSON log line and an `access.denied` audit row on refusal; `limits.admin` at 60 per minute; `ctx.adminRole`; `admin.whoami`; the six existing Request admin routes under the new router with unchanged names; no `adminProcedure` left outside the `admin` router; the gate test iterating `routeContract`
  - Proof: `bun run test src/server/api/admin-gate.db.test.ts`
  - _Requirements: 1.1, 1.2, 1.4, 4.6, 4.7, 6.4, 6.5, 6.6, 6.7, 6.8, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 10.1, 10.2, 10.3, 10.4, 10.5, 10.7_

- [x] 5. (BE) Console session cookie, headers and robots
  - Files: create `src/server/auth/admin-cookie.ts`, `src/server/auth/admin-cookie.test.ts`, `src/app/api/admin/session/route.ts`, `src/app/api/admin/session/route.db.test.ts`; `next.config.ts`; `src/app/robots.ts`; `src/app/sitemap.ts` (check only)
  - Produces: `signAdminCookie`, `readAdminCookie`, `requireSuperAdmin`; `POST` sets `__Host-os_admin` until the window ends, `DELETE` clears it, any refusal is the plain JSON 404; `X-Robots-Tag` and `Cache-Control: no-store` on `/admin` and `/api/admin`; robots disallows `/admin`
  - Proof: `bun run test src/server/auth/admin-cookie.test.ts src/app/api/admin/session`
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 7.1, 7.2, 7.3_

- [ ] 6. (BE) Staff grant, revoke and factor reset
  - Files: create `src/features/admin/server/staff.ts`, `src/features/admin/server/staff.db.test.ts`; `src/features/admin/server/router.ts`
  - Produces: `admin.staff.list`, `admin.staff.grant`, `admin.staff.revoke`, `admin.staff.resetFactor` on `superAdminProcedure`; grant and revoke in one transaction with the audit row; factor reset through the Supabase admin API with an audit row holding the result
  - Proof: `bun run test src/features/admin/server/staff.db.test.ts`
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 9.1, 9.2_

- [ ] 7. (BE) E2E admin sign-in helper and gate test
  - Files: create `e2e/helpers/totp.ts`, `e2e/helpers/admin-session.ts`, `e2e/admin-gate.spec.ts`; `e2e/crawl.spec.ts`
  - Produces: `totp(secret, at)` per RFC 6238 on `node:crypto`; `signInAsAdmin(page, { role })` that creates a non-anonymous local Supabase user, lists or allowlists it, enrols and verifies TOTP, and stores the session in the page; a gate spec proving status 404 and the not-found page for a guest and a linked non-admin; the crawl asserting no `/admin` link
  - Proof: `bunx playwright test e2e/admin-gate.spec.ts e2e/crawl.spec.ts`
  - _Requirements: 7.4, 7.6, 10.6_
