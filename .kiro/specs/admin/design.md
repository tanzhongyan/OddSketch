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

## From admin-console

Requirements: [requirements.md](requirements.md). Numbers like 7.6 refer to it. Gate, cookie, audit writer and procedures: [admin-access design](../admin/design.md). Paths marked (planned) do not exist yet.

### Approaches

#### Where the admin router lives

| Approach                                                                                                                                                        | Trade-off                                                                                                                                                   |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Keep growing `src/features/ad-bounties/server/admin-router.ts`                                                                                               | No move, but users, rooms, shop and staff routes would sit in the Requests feature.                                                                         |
| B. Rename every admin route into nested groups                                                                                                                  | Uniform names, but it renames the eight existing `admin.*` routes in the contract, the ports and two other specs.                                           |
| C. One `admin` router in a new `admin` feature. The Requests routes have flat names, and every other screen has a nested group such as `admin.daily.*` (chosen) | The contract's Requests names hold. Each screen's routes sit in one file. The domain rules stay in their own features and are called through their barrels. |

Picked **C**. `src/server/api/root.ts` imports `adminRouter` from `~/features/admin/server/router`. Delete `src/features/ad-bounties/server/admin-router.ts`; its six procedures live in `requests.ts` with the contract's names and shapes. The group names match the admin route table in fe-be-contract design.

#### How a ban takes effect

| Approach             | Trade-off                                                                                                                                                                                                                              |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. App table only    | Immediate in tRPC, but the player keeps getting fresh tokens, so the Worker still lets them join rooms.                                                                                                                                |
| B. Supabase ban only | Blocks sign-in and token refresh, but a token already issued works for up to an hour, and nothing records the reason.                                                                                                                  |
| C. Both (chosen)     | The `player_bans` row holds the reason and blocks player mutations at once. The Supabase ban stops new tokens, so the Worker refuses them after the current token ends. A kick removes a banned player from a live room straight away. |

#### Where the Overview numbers come from

Share copies, activation and ad slot counts today go only to PostHog. PostHog may be unset, and its query API needs a personal key. The console therefore stores four events first-party in `product_events` (Requirement 13). Everything else is a count over tables that already exist.

#### Where uploaded item art is stored

Supabase is used for Auth and Postgres only (S15), so there is no object store. Uploaded art goes into an `item_art` table and is served from the app domain, the same way ad-bounties serves Request reference pictures. Both use one image check from `src/server/images/` (planned), moved there from ad-bounties when the second caller arrives.

### Screens

```mermaid
flowchart LR
  L[admin layout: cookie + role] --> O[Overview /admin]
  L --> RV[Revenue]
  L --> D[Daily schedule] --> T[Themes]
  L --> RQ[Requests] --> RN[New / edit draft]
  RQ --> Q[Moderation queue]
  L --> RM[Rooms]
  L --> SH[Shop items] --> PU[Power-ups]
  L --> U[Users] --> UD[User detail]
  L --> F[Feedback]
  L -.super only.-> ST[Staff] & AU[Audit] & PY[Payments] & FL[Flags]
```

- `src/app/admin/layout.tsx` reads the Admin_Cookie, resolves the role, and calls `notFound()` on failure (admin-access 5.4, 5.5). It renders `AdminShell` with the role and the handle.
- Each Super_Admin page calls `requireSuperAdmin()` from `src/server/auth/admin-cookie.ts` and calls `notFound()` for a Staff (admin-access 5.6).
- Pages are server components that render one client screen component. Screens read data with `useTRPC()` from `~/trpc/react`.

#### Layout at 1440 px and 375 px

- 1440 px: a left navigation rail (grouped: Play, Content, People, Money, Owner), a header with handle, role badge and "Leave console", and a main column up to 1200 px wide.
- 375 px: the rail becomes a menu button in the header. `DataTable` renders each row as a stacked card with the first column as its title. Forms become one column. Sticky action bars hold the primary button.
- The Daily schedule is a 7-column month grid at 1440 px and a week-grouped list at 375 px (2.2).

#### Shared console components

| Component                | Path (planned)                   | Job                                                                                           |
| ------------------------ | -------------------------------- | --------------------------------------------------------------------------------------------- |
| `AdminShell`, `AdminNav` | `src/features/admin/components/` | header, rail, menu, role filter (1.1, 1.2, 1.4)                                               |
| `DataTable`              | same                             | columns, cursor paging, empty, error with request id, stacked cards under 768 px (1.4 to 1.7) |
| `DateRangeField`         | same                             | two date inputs, 90-day cap, last 30 days default (1.5)                                       |
| `ConfirmDialog`          | same                             | names the target; holds an optional `ReasonField` (1.9)                                       |
| `ReasonField`            | same                             | 10 to 200 characters with a live count                                                        |
| `AuditToast`             | same                             | result text and a link to `/admin/audit?id=<id>` (1.10)                                       |
| `AdminStepUp`            | same                             | admin-access Step_Up                                                                          |

The ad-bounties `admin-ad-card.tsx`, `admin-ad-queue.tsx`, `admin-ad-queue-view.tsx`, their stories and `hooks/use-admin-queue.ts` move into `src/features/admin/` as the moderation queue. ad-bounties keeps no admin UI.

New UI primitives come from shadcn on Base UI, already a dependency: `table.tsx`, `select.tsx` and `checkbox.tsx` in `src/shared/components/ui/`. Charts are plain tables with a token-coloured bar per row. No chart library is added.

### Routes

Level `admin` is `adminProcedure`, `super` is `superAdminProcedure`. Every route uses `limits.admin`. Shapes live in `packages/shared/contract/api/admin.ts`; fe-be-contract adds them to `routeContract`.

| Route                                                                | Kind     | Level | Input                                                               | Output                                                                               | Logic from            |
| -------------------------------------------------------------------- | -------- | ----- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | --------------------- |
| `admin.whoami`                                                       | query    | gate  | none                                                                | `{ step: "verify" }` or `{ step: "ready", role }`                                    | admin-access          |
| `admin.daily.schedule`                                               | query    | admin | `{ from, to }`                                                      | `ScheduleDay[]` (`date`, `themeIds[7]`, `source`, `played`, `override?: { by, at }`) | daily-dig             |
| `admin.daily.override`                                               | mutation | admin | `{ date, themeIds[7] }`                                             | `ScheduleDay`                                                                        | daily-dig rule        |
| `admin.daily.clearOverride`                                          | mutation | admin | `{ date }`                                                          | `ScheduleDay`                                                                        | daily-dig             |
| `admin.themeFailRates`                                               | query    | admin | `{ from, to }`                                                      | per theme `rounds`, `failRounds`, `timeoutShare`, `classes[{ label, confirmed }]`    | daily-dig             |
| `admin.requests.list`                                                | query    | admin | `{ status?, cursor? }`                                              | `Page<RequestRow>`                                                                   | ad-bounties           |
| `admin.requests.get`                                                 | query    | admin | `{ campaignId }`                                                    | `RequestDetail` with entries and ranks                                               | ad-bounties           |
| `admin.seedCampaign`                                                 | mutation | admin | existing `seedCampaignInputSchema`                                  | `{ campaignId }`                                                                     | ad-bounties           |
| `admin.requests.updateDraft`                                         | mutation | admin | `{ campaignId, ...seedCampaignInput }`                              | `{ campaignId }`; `CONFLICT` unless `draft`                                          | ad-bounties           |
| `admin.advanceCampaign`                                              | mutation | admin | existing                                                            | existing                                                                             | ad-bounties           |
| `admin.reviewReports`                                                | query    | admin | `{ cursor? }`                                                       | `Page<QueueItem>` (adds `campaignId`, `latestReportAt`)                              | ad-bounties           |
| `admin.approveAd`, `rejectAd`, `hideAd`                              | mutation | admin | `{ adId }`                                                          | `{ ok }`                                                                             | ad-bounties           |
| `admin.restoreAd`                                                    | mutation | admin | `{ adId }`                                                          | `{ ok }`; report-hidden to `approved`                                                | ad-bounties           |
| `admin.rooms.list`                                                   | query    | admin | none                                                                | `LobbyCard[]`                                                                        | Worker                |
| `admin.rooms.get`                                                    | query    | admin | `{ code }`                                                          | `AdminRoomView`                                                                      | Worker                |
| `admin.rooms.close`                                                  | mutation | admin | `{ code, reason }`                                                  | `{ ok }`                                                                             | Worker                |
| `admin.rooms.kick`                                                   | mutation | admin | `{ code, userId, reason }`                                          | `{ ok }`                                                                             | Worker                |
| `admin.catalog.list`                                                 | query    | admin | `{ kind?, rarity?, state?, q?, cursor? }`                           | `Page<AdminItem>`                                                                    | sponsor-and-cosmetics |
| `admin.catalog.create`                                               | mutation | admin | `ItemInput`                                                         | `AdminItem`; `CONFLICT` on an existing id                                            | sponsor-and-cosmetics |
| `admin.catalog.update`                                               | mutation | admin | `{ id, ...ItemInput }`                                              | `AdminItem`                                                                          | sponsor-and-cosmetics |
| `admin.catalog.retire`                                               | mutation | admin | `{ id, reason }`                                                    | `AdminItem`                                                                          | sponsor-and-cosmetics |
| `admin.catalog.uploadArt`                                            | mutation | admin | `{ base64, alt }`                                                   | `{ artId, url, width, height }`                                                      | admin                 |
| `admin.powerups.list`                                                | query    | admin | `{ from, to }`                                                      | `AdminPowerUp[]` (id, name, effect, price, enabled, bought, used)                    | power-ups             |
| `admin.powerups.update`                                              | mutation | admin | `{ id, pricePoints, enabled }`                                      | `AdminPowerUp`                                                                       | power-ups             |
| `admin.users.lookup`                                                 | query    | admin | `{ q, cursor? }`                                                    | `Page<UserRow>`                                                                      | admin                 |
| `admin.users.get`                                                    | query    | admin | `{ userId }`                                                        | `UserSummary` and first page of each section                                         | admin                 |
| `admin.users.section`                                                | query    | admin | `{ userId, section, cursor }`                                       | `Page<SectionRow>`                                                                   | admin                 |
| `admin.users.adjustPoints`                                           | mutation | admin | `{ userId, delta, reason, idempotencyKey }`                         | `{ balance, ledgerId, auditId }`                                                     | points                |
| `admin.users.ban`, `admin.users.unban`                               | mutation | admin | `{ userId, reason }`                                                | `{ banned }`                                                                         | admin                 |
| `admin.feedback.list`                                                | query    | admin | `{ from, to, kind?, page?, handled?, q?, cursor? }`                 | `Page<FeedbackRow>`                                                                  | feedback              |
| `admin.feedback.counts`                                              | query    | admin | `{ from, to }`                                                      | per day and per page counts                                                          | feedback              |
| `admin.feedback.mark`                                                | mutation | admin | `{ id, handled }`                                                   | `FeedbackRow`                                                                        | feedback              |
| `admin.analytics.overview`                                           | query    | admin | `{ from, to }`                                                      | per day series of 11.1                                                               | admin                 |
| `admin.analytics.topLabels`                                          | query    | admin | `{ date, round }`                                                   | `{ label, count }[]` up to 20                                                        | daily-dig             |
| `admin.analytics.ads`                                                | query    | admin | `{ from, to }`                                                      | per slot and day impressions, house cards, rate                                      | admin                 |
| `admin.analytics.revenue`                                            | query    | admin | `{ from, to }`                                                      | per month and tier: paid, refunded, disputed, net                                    | payments              |
| `admin.staff.list`                                                   | query    | super | none                                                                | `{ superAdmins[], staff[] }`                                                         | admin-access          |
| `admin.staff.grant`, `admin.staff.revoke`, `admin.staff.resetFactor` | mutation | super | `{ userId }`                                                        | `StaffRow` or `{ ok }`                                                               | admin-access          |
| `admin.audit.list`                                                   | query    | super | `{ from, to, actorId?, action?, targetId?, result?, id?, cursor? }` | `Page<AuditRow>`                                                                     | admin-access          |
| `admin.payments.issues`                                              | query    | super | `{ cursor? }`                                                       | `Page<OrderIssue>`                                                                   | payments              |
| `admin.payments.reconcile`                                           | mutation | super | `{ orderId }`                                                       | `{ before, after }`                                                                  | payments              |
| `admin.flags.list`                                                   | query    | super | none                                                                | `{ name, value, safeDefault, source }[]`                                             | feature-flags         |

`ItemInput` takes the catalogue fields of sponsor-and-cosmetics, plus `sponsorTier`. `admin.catalog.create` and `admin.catalog.update` reject a `sponsorTier` change from a Staff with `BAD_REQUEST` (7.11). App code `banned` joins the error table in fe-be-contract (`FORBIDDEN`, 403).

### Audit actions

`ADMIN_ACTIONS` in `packages/shared/contract/api/admin.ts`:

`access.denied`, `staff.grant`, `staff.revoke`, `staff.reset_factor`, `daily.override`, `daily.clear_override`, `request.create`, `request.update`, `request.advance`, `entry.approve`, `entry.reject`, `entry.hide`, `entry.restore`, `room.close`, `room.kick`, `item.create`, `item.update`, `item.retire`, `item.art_upload`, `power_up.update`, `user.view`, `user.adjust_points`, `user.ban`, `user.unban`, `feedback.mark`, `payment.reconcile`.

Updates store `{ before, after }` of the changed fields in `detail`. Reasons go in `detail.reason`.

### Data

Weishen adds these in one migration with `make db-generate`. The date override table is defined by daily-dig; the catalogue and power-up tables by sponsor-and-cosmetics and power-ups.

| Table or column                              | Shape                                                                                          | Rule                                                                                                              |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `player_bans`                                | `id`, `player_id`, `reason`, `banned_by`, `banned_at`, `lifted_by`, `lifted_at`, `lift_reason` | one open ban per player (partial unique index where `lifted_at is null`)                                          |
| `feedback.handled_at`, `feedback.handled_by` | nullable timestamp and uuid                                                                    | set and cleared by `admin.feedback.mark`                                                                          |
| `product_events`                             | `id`, `name`, `player_id` (nullable), `slot` (nullable), `created_at`                          | index on `(name, created_at)`; partial unique on `player_id` where `name = 'activated'` (13.3); 400-day retention |
| `item_art`                                   | `id`, `bytes`, `mime`, `width`, `height`, `sha256` (unique), `uploaded_by`, `created_at`       | served by `src/app/api/item-art/[id]/route.ts` with a one-year immutable cache                                    |

All new tables have row-level security on with no policy (TRACKER T6).

### Rules in code

- `admin.users.adjustPoints`: one transaction locks the player's ledger with `pg_advisory_xact_lock`, sums the balance, rejects a negative result, inserts the ledger row with reason `admin_adjust` and `ref_key` set to the idempotency key, then the audit row. A repeated key hits the existing unique index and returns the stored result (9.5 to 9.7).
- `admin.users.ban`: inserts the ban and the audit row in one transaction, then calls `auth.admin.updateUserById(id, { ban_duration: "876000h" })` and writes a second audit row with the call's result. `admin.users.unban` mirrors it with `ban_duration: "none"` (9.8, 9.10).
- `notBanned` middleware on `protectedProcedure` mutations reads one open ban by primary key and throws app code `banned` (9.9).
- Item rules are a pure `checkItemChange(before, after, unitsSold, now, role)` in `src/features/admin/lib/item-rules.ts` (planned), so the unit tests need no database (7.5, 7.6, 7.11).
- The override rule is daily-dig's pure function. The console calls it and maps its failures to the 2.7 message.
- Analytics queries are read-only SQL in `src/features/admin/server/analytics.ts`, each bounded by the Date_Range and using existing indexes.

### Worker calls

The room routes call the Room Worker through the one Worker client, `src/server/worker-client.ts` (fe-be-contract task 26), with the Worker_Secret header and a 5-second timeout (6.6). They use the admin endpoints of room-realtime-do Requirement 9:

| Endpoint                   | Answer                                                                                                                            | Status              |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| `GET /lobby/cards`         | the Lobby's public room cards                                                                                                     | in room-realtime-do |
| `POST /rooms/<CODE>/close` | ends the room, records no result, closes every socket with `room_closed`                                                          | in room-realtime-do |
| `POST /rooms/<CODE>/kick`  | body `{ userId }`; closes that player's sockets and refuses them for the room's life                                              | in room-realtime-do |
| `GET /rooms/<CODE>/view`   | `adminRoomViewSchema`: host, settings, phase, Room_Name and players with handle, hearts and linked state; 404 for an unknown code | in room-realtime-do |

### Stored product events

`src/app/api/analytics/route.ts` already parses client events. After the parse it inserts a `product_events` row for `activated`, `share_copied`, `impression` and `house_card_shown`, then forwards to PostHog when it is configured (13.2, 13.5). The daily-dig share card, the app-shell `AdSlot` and the adblock house card send these names.

### Frontend data and tests

- Screens call tRPC directly. Stories and component tests render the presentational parts with the route fixtures in `packages/shared/contract/fixtures/routes.ts`.
- `e2e/helpers/admin-session.ts` (planned) creates a non-anonymous user on local Supabase with the service role key, adds a Staff row or a super-admin env id, enrols TOTP and verifies it. `e2e/helpers/totp.ts` (planned) computes RFC 6238 codes with `node:crypto`, so no package is added.
- Each screen has one Playwright file under `e2e/admin/` that runs at 375 px and 1440 px in Light and Dark and runs axe.

| Test                                                    | Kind | Proves                                                                 |
| ------------------------------------------------------- | ---- | ---------------------------------------------------------------------- |
| `src/features/admin/lib/item-rules.test.ts`             | unit | 7.5, 7.6, 7.11                                                         |
| `src/features/admin/server/users.db.test.ts`            | db   | 9.4 to 9.11, 14.2, 14.3                                                |
| every `*.db.test.ts` under `src/features/admin/server/` | db   | each write stores its change and audit row together, or neither (14.1) |
| `src/features/admin/server/daily.db.test.ts`            | db   | 2.6 to 2.9                                                             |
| `src/features/admin/server/analytics.db.test.ts`        | db   | 11.2 to 11.4, 11.9                                                     |
| `src/features/admin/server/product-events.db.test.ts`   | db   | 13.2, 13.3                                                             |
| `e2e/admin/*.spec.ts`                                   | e2e  | 14.5                                                                   |

### Changes other specs carry

- platform: the `admin` router path in its route table becomes `src/features/admin/server/router.ts`, and the env matrix lists `ADMIN_SESSION_SECRET`.
- ad-bounties: `restoreAd`, `updateDraft` and the queue's extra fields; its admin UI moves here.
- daily-dig: the date override table and the pure override rule.
- fe-be-contract: the routes above in `routeContract`, the `superAdmin` level, the `admin` limit class and app code `banned`.

## From admin-owner-gate

### Approaches

1. Route groups `(owner)` / `(console)`, loading screen only in `(console)` (built in e3d40a1). Works, but two folder names to keep straight and owner pages get no loading screen.
2. Proxy check with the role in the signed cookie (picked by the owner). One loading screen for all admin pages and a real 404 on owner pages; costs one HMAC check on four routes, no database read.
3. Accept status 200 with the not-found body and loosen the e2e test. Least work, but reveals that owner pages exist. Rejected.

### Why Proxy

`loading.tsx` wraps the pages below it in a Suspense boundary; showing its fallback starts streaming with status 200, so a later `notFound()` cannot change the status. The admin layout's `requireAdmin` still returns a real 404 to non-admins, because a loading screen does not wrap the layout of its own folder. The owner check is per page, inside the boundary, so it cannot. Proxy runs before rendering and can answer 404 (Next.js 16 docs, loading.js, "Status codes").

### Cookie

- New file `src/server/auth/admin-cookie-token.ts`: `ADMIN_COOKIE`, type `AdminCookie` (`userId`, `totpAtMs`, `expiresAtMs`, `role: AdminRole`), `signAdminCookie`, `readAdminCookie`. Imports only `node:crypto`, the `AdminRole` type / `ADMIN_ROLES` from `@repo/shared/contract`, and env. No database import.
- Payload: `base64url(userId.totpAtMs.expiresAtMs.role).hmac`. Read checks the HMAC first (timing-safe), then exactly 4 fields, safe integers, role in `ADMIN_ROLES`, not expired.
- `src/server/auth/admin-cookie.ts` re-exports these and keeps `adminCookieHeader`, `clearAdminCookieHeader`, `requireAdmin`, `requireSuperAdmin`, unchanged in behaviour.
- `src/app/api/admin/session/route.ts` adds `role: access.role` (`resolveAdminAccess` returns it).

### Proxy

- `isOwnerRoute(pathname: string): boolean`, pure, exported.
- For an Owner_Route: `readAdminCookie(request.cookies)`. Missing or role not `super_admin` returns `NextResponse.rewrite(new URL("/__admin_not_found", request.url), { status: 404 })`; that path matches no route, so the app's own not-found page renders, the same as any unknown URL.
- Every response, the rewrite included, carries `x-request-id`. Matcher unchanged.

### Files

Undo the route groups with `git mv` back to `src/app/admin/<name>`. Single `src/app/admin/loading.tsx`; its comment says the owner-only 404 comes from Proxy.

### Left to the builder

Test helper shapes, exact import order, how `request.cookies` is adapted to the reader interface.

### Calls made by the conductor

- A Staff promoted to Super_Admin reaches owner pages after their next admin sign-in.
- Proxy's 404 is the app's ordinary not-found page.

### Correctness properties

- P1: For any userId, totpAtMs, expiresAtMs > now and role in ADMIN_ROLES, `readAdminCookie(sign(c))` equals c. Validates: 1.1
- P2: For any signed cookie and any single-character change to it, any extra or missing field, any role outside ADMIN_ROLES, or any expiresAtMs <= now, `readAdminCookie` returns null. Validates: 1.2
- P3: For any path string, `isOwnerRoute` is true exactly when the path equals one of the four roots or starts with a root followed by `/`. Validates: 2.1
- P4: For any Owner_Route and any cookie that is missing, invalid or role `staff`, Proxy answers 404 and sets `x-request-id`. Validates: 2.1, 2.4
