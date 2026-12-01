# Design: Admin Access

Requirements: [requirements.md](requirements.md). Numbers like 4.6 refer to it. Paths marked (planned) do not exist yet.

## Approaches

### How the server knows to render a console page

The Supabase browser client keeps the session in local storage, so a server render never sees the token.

| Approach                                                                                          | Trade-off                                                                                                                         |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| A. Client-only gate: the page renders a shell, then calls `admin.whoami` and swaps in the console | No new secret, but `/admin` answers 200 for everyone, which tells a prober the route exists.                                      |
| B. Move all Supabase sessions to cookies with `@supabase/ssr`                                     | Real server sessions, but a new dependency and a change to every auth path for players.                                           |
| C. A signed admin-only cookie set after the TOTP step (chosen)                                    | One route, one secret and one cookie. Player auth stays as it is, and `/admin` answers a real 404 to everyone without the cookie. |

Picked **C**. Data never rides on the cookie. Every admin procedure still checks the bearer token for AAL2 and the Admin_Window, so the cookie only decides whether the server renders console HTML.

### Where the step-up screen lives

The Listed_User has no cookie yet, so the server serves them the Plain_404 like everyone else. The root not-found page holds a small client component, `AdminStepUp`. It stays inert except on `/admin` URLs with a linked session. There it calls `admin.whoami`. On `NOT_FOUND` it renders nothing, so the page stays the plain 404. For a Listed_User it replaces the 404 text with enrolment or the challenge (4.2, 4.3, 6.3, 6.10).

### Session length

Supabase has no per-user session length on the free plan. The server reads the `totp` entry of the token's `amr` claim, which holds the verification time. A call is admin only while that time is younger than `ADMIN_SESSION_MS` (8 h). After that the next page load shows the challenge again. The player session itself is untouched.

## Flow

```mermaid
sequenceDiagram
  participant B as Browser
  participant N as Next server
  participant S as Supabase Auth
  B->>N: GET /admin (no cookie)
  N-->>B: 404 not-found page
  B->>N: admin.whoami (Bearer, AAL1)
  N-->>B: { step: "verify" } or NOT_FOUND
  B->>S: mfa.listFactors (enrol when none)
  B->>S: mfa.challenge + mfa.verify (6-digit code)
  S-->>B: new session at AAL2
  B->>N: POST /api/admin/session (Bearer, AAL2)
  N-->>B: 204, Set-Cookie __Host-os_admin
  B->>N: GET /admin (cookie)
  N-->>B: console page (role from env or allowlist)
```

## Role resolution

```ts
// src/server/auth/admin.ts (planned)
export type AdminRole = "staff" | "super_admin";
export const ADMIN_SESSION_MS = 8 * 60 * 60 * 1000;

/** Pure: the token facts the gate needs. */
export function adminStep(session: SessionUser, now: number): "verify" | "ready";

/** Reads env and admin_allowlist. Null when the caller is not a Listed_User. */
export async function listedRole(db: Db, session: SessionUser | null): Promise<AdminRole | null>;
```

- `listedRole` returns null for no session and for a guest (1.4). It returns `super_admin` for an id in `env.SUPER_ADMIN_USER_IDS`, else reads one `admin_allowlist` row (1.1, 1.2).
- `adminStep` reads `aal` and `totpAt` on the session. `ready` needs `aal === "aal2"` and a `totp` `amr` entry younger than `ADMIN_SESSION_MS` (4.6).
- `SessionUser` carries `aal` and `totpAt` (epoch ms or null), copied from verified claims, and no `role` (1.7). Delete `isAdmin` and `parseAdminIds` (1.6).

## Procedures

```ts
// src/server/api/trpc.ts
export const adminProcedure;      // Staff or Super_Admin, AAL2, inside the window
export const superAdminProcedure; // Super_Admin only, same checks
```

Both build on `publicProcedure`, then run one middleware:

1. Resolve `listedRole` and `adminStep`.
2. If the role is missing, the step is not `ready`, or a super-admin route meets a Staff, throw `TRPCError({ code: "NOT_FOUND" })` with the default message. Log a JSON line through `src/server/log.ts`, and write an `access.denied` audit row when a user id is known (6.4, 6.6, 6.7).
3. Apply `limits.admin` (60 per minute per user, 8.4).
4. Call `next` with `ctx.adminRole` and `ctx.ownerId` (8.6).

`admin.whoami` uses a third, private middleware that accepts a Listed_User at any step. It returns `{ step: "verify" }` below `ready`, or `{ step: "ready", role }` (6.5). The token does not say whether a factor exists, so `AdminStepUp` asks `supabase.auth.mfa.listFactors()` and picks enrolment or the challenge (6.10). On `ready` it opens the session and reloads (6.11). It is the only admin route that answers a Listed_User below AAL2.

`linkedProcedure` is the parent of player routes only. Admin routes do not sit on it, so a guest never sees the link message on an admin route (8.2).

## Session route

`src/app/api/admin/session/route.ts` (planned):

- `POST`: reads the bearer token, runs the gate. On `ready` it sets `__Host-os_admin` to `base64url(userId.expiresAtMs).hmac` with HMAC-SHA-256 over `ADMIN_SESSION_SECRET`. `expiresAtMs` is `totpAt + ADMIN_SESSION_MS`. It answers 204 (5.1 to 5.3).
- `DELETE`: clears the cookie and answers 204 (5.7).
- Any refusal answers the app's plain JSON 404 (5.8). There is no request body, so no parser runs.

`src/server/auth/admin-cookie.ts` (planned) holds `signAdminCookie` and `readAdminCookie`, with a constant-time compare. The console layout calls `readAdminCookie(cookies())`, then `listedRole`, and calls `notFound()` on any failure (5.4, 5.5).

## Headers and discovery

- `next.config.ts` `headers()` adds `X-Robots-Tag` and `Cache-Control: no-store` for `/admin/:path*` and `/api/admin/:path*` (7.1).
- `src/app/robots.ts` disallows `/admin` next to `/api/` (7.2).
- The console layout exports `metadata.robots = { index: false, follow: false }` (7.5).

## Tables

Weishen adds both tables in one migration with `make db-generate`, plus one custom SQL file for the trigger.

```ts
export const adminAllowlist = pgTable("admin_allowlist", (d) => ({
  userId: d.uuid("user_id").primaryKey(),
  role: d.varchar("role", { length: 16 }).notNull().default("staff"), // check: role = 'staff'
  grantedBy: d.uuid("granted_by").notNull(),
  grantedAt: d.timestamp("granted_at", { withTimezone: true }).defaultNow().notNull(),
})).enableRLS();

export const adminAudit = pgTable(
  "admin_audit",
  (d) => ({
    id: d.bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
    at: d.timestamp("at", { withTimezone: true }).defaultNow().notNull(),
    actorId: d.uuid("actor_id"), // null for a signed-out refusal
    actorRole: d.varchar("actor_role", { length: 16 }), // null for a refusal
    action: d.varchar("action", { length: 40 }).notNull(),
    targetType: d.varchar("target_type", { length: 24 }),
    targetId: d.varchar("target_id", { length: 128 }),
    detail: d.jsonb("detail").notNull().default({}),
    result: d.varchar("result", { length: 8 }).notNull(), // ok | denied | error
    requestId: d.varchar("request_id", { length: 64 }).notNull(),
  }),
  (t) => [index("admin_audit_at_idx").on(t.at), index("admin_audit_actor_idx").on(t.actorId, t.at)],
).enableRLS();
```

The trigger rejects every `update` and every `delete` where `at > now() - interval '365 days'` (9.6). The retention job deletes older rows (9.7).

`recordAudit(tx, entry)` in `src/server/auth/audit.ts` (planned) is the one writer. Every admin write passes its transaction in, so the write and the audit row commit together (9.1).

## Contract

`packages/shared/contract/api/admin.ts` gains:

- `ADMIN_ACTIONS`: the action names, listed in admin-console design "Audit actions".
- `adminWhoamiSchema`: `{ step: "verify" } | { step: "ready", role }`.
- `grantStaffInput { userId }`, `revokeStaffInput { userId }`, `resetStaffFactorInput { userId }`, and `staffRowSchema`.

`RouteLevel` gains `superAdmin`. The fe-be-contract spec adds the routes to `routeContract`.

## Env

| Variable                    | Side   | Rule                                                                   |
| --------------------------- | ------ | ---------------------------------------------------------------------- |
| `SUPER_ADMIN_USER_IDS`      | server | optional; comma list of UUIDs; trimmed, deduplicated                   |
| `ADMIN_SESSION_SECRET`      | server | required in production, at least 32 characters                         |
| `SUPABASE_SERVICE_ROLE_KEY` | server | already in the tech stack; used only to delete a Staff's factors (3.7) |

The platform spec lists them in its env matrix.

## Files

| Path                                                        | Change                                                                                   |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `src/shared/config/env.js`                                  | add `SUPER_ADMIN_USER_IDS`, `ADMIN_SESSION_SECRET`; delete `ADMIN_USER_IDS`              |
| `src/server/auth/index.ts`                                  | drop `role`, `parseAdminIds`, `isAdmin`; add `aal`, `totpAt`                             |
| `src/server/auth/admin.ts` (planned)                        | `listedRole`, `adminStep`, `ADMIN_SESSION_MS`                                            |
| `src/server/auth/admin-cookie.ts` (planned)                 | `signAdminCookie`, `readAdminCookie`                                                     |
| `src/server/auth/audit.ts` (planned)                        | `recordAudit`                                                                            |
| `src/server/api/trpc.ts`                                    | `adminProcedure`, `superAdminProcedure`                                                  |
| `src/server/api/rate-limit.ts`                              | `limits.admin`                                                                           |
| `src/app/api/admin/session/route.ts` (planned)              | `POST`, `DELETE`                                                                         |
| `src/app/not-found.tsx`                                     | renders `AdminStepUp`                                                                    |
| `src/features/admin/components/admin-step-up.tsx` (planned) | enrolment and challenge                                                                  |
| `src/features/admin/server/staff.ts` (planned)              | `admin.staff.list`, `admin.staff.grant`, `admin.staff.revoke`, `admin.staff.resetFactor` |

## Tests

| Test                                   | Kind | Proves                                                                  |
| -------------------------------------- | ---- | ----------------------------------------------------------------------- |
| `src/server/auth/admin.test.ts`        | unit | `adminStep` for AAL1, AAL2 inside and outside the window (4.6, 4.7)     |
| `src/server/auth/admin-cookie.test.ts` | unit | sign, read, tampered, expired (5.2 to 5.5)                              |
| `src/shared/config/env.test.ts`        | unit | `SUPER_ADMIN_USER_IDS` parse and boot failure (2.1 to 2.5)              |
| `src/server/api/admin-gate.db.test.ts` | db   | the NOT_FOUND matrix over `routeContract` (10.1 to 10.5, 10.7)          |
| `src/server/auth/audit.db.test.ts`     | db   | update and young delete rejected, old delete allowed (9.6)              |
| `e2e/admin-gate.spec.ts`               | e2e  | 404 for a guest and a linked non-admin, crawl finds no link (7.6, 10.6) |
