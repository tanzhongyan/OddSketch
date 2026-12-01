# Requirements: Platform

## Intent

Every pillar (daily-dig, ghost-rooms, ad-bounties, which builds Doodle Requests) needs the same backend floor: who the caller is, which tRPC routes exist and who may call them, how often, which tables hold the data and how long, how points are kept honest, how a developer runs and tests all of it locally, and how it reaches Vercel, hosted Supabase and Cloudflare. This spec builds that floor once so the pillar specs only write route bodies and game rules.

Source rows: T3, T3b, T3c, T4, T5, T6, T10, T11 in `.kiro/specs/TRACKER.md`. Product sources: `docs/product/decisions.md` (S16, S17, S27, S33, A3, A4, A12), `docs/product/experience.md` (data map), `docs/product/tech-stack.md`.

## Goals

- A caller's identity is proven by a Supabase token, never claimed by a header.
- A guest becomes a linked player without losing id, progress or points.
- Every tRPC route named in T3c exists as a stub with the right auth level and rate limit, so the pillar specs fill bodies without touching auth.
- Every table in T6 exists, has row-level security on and no public policies, and has its retention enforced by a cron route.
- Daily rounds are stored one row per player, date and round, so rarity needs no counter tables.
- Points can never go negative, even with two spends at the same instant.
- A developer can run everything locally and prove the security claims with one command each.
- Every environment variable has one row per environment, and every launch step maps to a command.

## Non-goals

- Stroke format and its limits (T2; canvas-engine). The platform stores strokes as opaque `jsonb` and does not validate them. Validation at the tRPC boundary is the pillar routes' job, using canvas-engine's schema.
- Route bodies, game rules, tier data, vote rating maths, moderation calls.
- Room message formats and turn rules ([room-realtime-do](../room-realtime-do/requirements.md)).
- Prompt data, tiers and the outcome rules ([recognition-and-confirm](../recognition-and-confirm/requirements.md) Requirement 5, [daily-dig](../daily-dig/requirements.md)). The platform owns only the tables.
- Admin allowlist, TOTP and the admin screens ([admin-access](../admin-access/requirements.md), [admin-console](../admin-console/requirements.md)).
- Email and password login (`experience.md`: Out).
- Any UI. The "Save your bones" modal belongs to the UI work; this spec provides the functions it calls.

## Anti-goals

- Any path where a client-supplied identity (header, body field, query string) is trusted in production or preview.
- A table readable or writable through Supabase's public API with the anon or authenticated key.
- A points balance stored as a mutable number.
- New dependencies for a few lines of code. Allowed new direct dependency: `fast-check` (property tests, once, rationale in the pull request description and ADR 0003).

## Constraints

- Supabase CLI 3.4.0 or newer locally (T5). Supabase provides Auth and Postgres only; room traffic runs on Cloudflare ([room-realtime-do](../room-realtime-do/requirements.md)).
- Drizzle ORM 0.45.4 and drizzle-kit 0.31.11 (installed). `drizzle/` holds generated migrations and `make db-check` fails on drift.
- `@supabase/supabase-js` 2.119.2 is installed; `@supabase/ssr` is not and stays out (design.md, Approaches).
- Test database: compose Postgres named `OddSketch` (T5). It has no `auth` schema and no `anon` or `authenticated` roles. Anything that needs those runs against local Supabase (`supabase start`, database port 54322).
- Repo rules in `AGENTS.md`: dependency rationale in the pull request description and ADR 0003, `make policy`, `make anti-slop`, TDD.
- Existing exports keep working: `publicProcedure`, `protectedProcedure`, `adminProcedure`, `cronAuthorized`. The `rateLimit` middleware factory moves from `src/server/api/trpc.ts` to `src/server/api/rate-limit.ts` (design.md, Rate-limit classes) so that file can export `limits`.
- Cross-spec contract: only Backend_Owner tickets edit `src/server/db/schema.ts` and `drizzle/`. The platform builds the core tables of 6.1; the other storage arrives through the schema tickets that 6.11 names. No spec adds a limiter or a second router.

## Requirements

### 1. Identity comes from a verified Supabase token

_As a player, I want my identity to be proven by my Supabase session, so that nobody can act as me by sending a header._

1.1 WHEN a request carries `Authorization: Bearer <access token>` and the token verifies against the Supabase project THE SYSTEM SHALL resolve a session `{ id, linked, provider }` where `id` is the token's `sub`.
1.2 IF the token is missing, malformed, expired, signed by another project or fails verification THEN THE SYSTEM SHALL resolve no session (null) and SHALL NOT throw.
1.3 THE SYSTEM SHALL NOT read `x-user-id`, `x-user-role` or any other request header as identity.
1.4 WHEN `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` is unset in development or test THE SYSTEM SHALL resolve no session for every request.
1.5 IF `NODE_ENV` is `production` (outside `next build`) or `VERCEL_ENV` is `production` or `preview` and either variable in 1.4 is unset THEN THE SYSTEM SHALL fail at boot with a message naming the variable.
1.6 WHEN a session is resolved for a player with no `players` row THE SYSTEM SHALL create the row once, with a generated handle (A12, for example "Moody Teapot 4821") and no linked provider, and SHALL leave an existing row untouched.
1.7 WHEN a verified token shows the player is linked and the `players` row has no linked provider THE SYSTEM SHALL store the provider name on the row. The resolved session carries it as `provider: string | null` (the last entry of `app_metadata.providers` that is not `anonymous` when linked, else null).

### 2. Guest on first load, linking keeps the id

_As a first-time visitor, I want to play without pressing anything, and later save my progress, so that signing in never resets me._

2.1 WHEN the app loads in the browser and no Supabase session exists THE SYSTEM SHALL sign in anonymously without any user action and without showing a screen.
2.2 WHEN a session already exists in the browser THE SYSTEM SHALL reuse it and SHALL NOT create a second anonymous user.
2.3 WHEN the player links Google or Discord THE SYSTEM SHALL use identity linking on the current anonymous user so that `sub` is unchanged afterwards (A3).
2.4 WHILE a browser session exists THE SYSTEM SHALL attach its current access token as `Authorization: Bearer` on every tRPC request, including after a token refresh.
2.5 IF anonymous sign-in fails THEN THE SYSTEM SHALL leave the app usable for public pages and SHALL expose the failure to the caller of the bootstrap function instead of retrying in a loop.
2.6 THE SYSTEM SHALL expose the sign-in, link and bootstrap behaviour as plain functions in `src/features/auth/` (planned) and SHALL NOT include any component. The call that runs the bootstrap on first load lives in the tRPC provider, `src/trpc/react.tsx`.

### 3. Four user states and procedure levels

_As a pillar builder, I want one procedure per access level, so that a route's rule is visible in its declaration._

3.1 THE SYSTEM SHALL provide `publicProcedure` (no identity needed), `protectedProcedure` (guest or better), `linkedProcedure` (linked or admin), `adminProcedure` (Staff or Super_Admin at AAL2) and `superAdminProcedure` (Super_Admin at AAL2), as admin-access Requirement 8 defines the last two.
3.2 A session SHALL be `linked` exactly when the verified token's `is_anonymous` claim is `false`. A token without the claim SHALL count as not linked.
3.3 THE SYSTEM SHALL NOT take an admin role from token claims. `adminProcedure` resolves the role from `SUPER_ADMIN_USER_IDS` and the `admin_allowlist` table on each request ([admin-access](../admin-access/requirements.md), Requirement 1).
3.4 IF a caller has no session on a `protectedProcedure` or `linkedProcedure` THEN THE SYSTEM SHALL reject with `UNAUTHORIZED`.
3.5 IF a guest calls a `linkedProcedure` THEN THE SYSTEM SHALL reject with `FORBIDDEN` and the message `Link your account to do this`.
3.6 IF a caller who is not an admin calls an `adminProcedure` THEN THE SYSTEM SHALL reject with `NOT_FOUND` ([admin-access](../admin-access/requirements.md), Requirement 6).
3.7 THE SYSTEM SHALL NOT define `TRUST_IDENTITY_HEADER` in `src/shared/config/env.js`, `.env.example`, `README.md` or the boot guard, and tests SHALL inject a session into the tRPC context through a helper.

### 4. tRPC router skeleton (T3c)

_As a pillar builder, I want every route named and guarded before I write its body, so that I only write behaviour._

4.1 THE SYSTEM SHALL register each router once in `src/server/api/root.ts`, from one file in its feature folder. The task that creates a router registers it; no later task adds a second router under the same name.
4.2 THE SYSTEM SHALL declare every procedure, auth level and limit class in `routeContract` (`packages/shared/contract/api/routes.ts`). Its reading copy, the Route table of [fe-be-contract design](../fe-be-contract/design.md), is the single source for the other specs.
4.3 WHILE a route's owning spec has not been built THE SYSTEM SHALL answer that route with `NOT_IMPLEMENTED`, and SHALL still apply auth and rate limit first, so the guards are testable now.
4.4 Room play (strokes, guesses, chat) SHALL NOT go over tRPC (T3c, T7).
4.5 THE SYSTEM SHALL NOT offer `daily.rarity`, `daily.labelRarity`, `rooms.recordResult`, `rooms.recordMatch` or `points.spend`. Match results arrive at `MATCH_RESULT_PATH` from the Room Durable Object (decision A23), purchases go through `cosmetics.buy`, `powerups.buy`, `powerups.use` and `sponsor.checkout` (A24), and daily rarity is a fixed tier in the contract package.

4.6 `daily.distribution` ("what others drew" for a date and round) and `daily.summary` (the end-of-day summary) have bodies that belong to daily-dig; the platform stubs keep their return types.
4.7 `points.balance` is protected, so guests can read their balance. Every route that spends points is linked (decision A4).

4.8 `ads.report` is linked-only (a linked, non-guest account). Why: three reports auto-hide an ad, so three free guest accounts could hide any ad.

`points.balance` is the only route whose body the platform writes. Every route that moves points calls the ledger functions of Requirement 9.

### 5. Rate limits (T4)

_As the operator, I want per-player limits on every route, so that one client cannot flood the database._

5.1 THE SYSTEM SHALL export one set of limits as `limits.<class>` middleware from `src/server/api/rate-limit.ts`, limiting per caller id (client IP when there is no session), as follows: dailySubmit 10 per minute; vote 30 per minute; adSubmit 5 per hour; roomCreate 10 per 10 minutes; read 120 per minute; shop 20 per hour; admin 60 per minute (admin-access Requirement 8).
5.2 All routes of class `read` SHALL share one bucket per caller, not one bucket per route.
5.3 Routes of class `write` (unlisted in T4) SHALL be limited to 30 per minute per caller. (Assumption A4.) The full set is: read 120/min, dailySubmit 10/min, vote 30/min, adSubmit 5/hour, roomCreate 10 per 10 min, shop 20/hour, write 30/min, admin 60/min.
5.7 Pillar specs SHALL use `.use(limits.<class>)` only and SHALL NOT build their own limiter.
5.4 IF a caller exceeds a limit THEN THE SYSTEM SHALL reject with `TOO_MANY_REQUESTS` before running the route body, and the error SHALL carry `data.retryAfterSeconds` (a whole number of seconds, at least 1) so the client can say when to retry.
5.5 THE SYSTEM SHALL apply the limit after authentication so the key is the player id, not the shared IP.
5.6 Chat and stroke traffic is outside tRPC. Its message limits belong to [room-realtime-do](../room-realtime-do/requirements.md).

### 6. Schema and row-level security (T6)

_As a pillar builder, I want the tables to exist with their constraints, so that I never design storage._

6.1 THE SYSTEM SHALL define the tables below in `src/server/db/schema.ts`, keeping the template tables `webhook_events` and `feedback`.
6.2 THE SYSTEM SHALL enable row-level security on every table in the `public` schema and SHALL create no policy on any of them.
6.3 IF a client uses the Supabase public API with the anon key, or with a signed-in anonymous or linked user's token, THEN THE SYSTEM SHALL return no rows from, and refuse writes to, every `public` table.
6.4 THE SYSTEM SHALL reach the database only through Drizzle on the server connection (`DATABASE_URL`), which uses a role that skips RLS.
6.5 THE SYSTEM SHALL enforce uniqueness in the database, not in application code, for: one `daily_submissions` row per player, date and round; one `rooms` row per code; one `votes` row per voter and pair; one `inventory` row per player and item; one `daily_prompts` row per date; one `ad_entries` row per campaign and player; one `campaign_images` row per campaign; one `ad_reports` row per ad and reporter; one `match_results` row per match id.
6.6 THE SYSTEM SHALL index `daily_submissions` on `(date, round, label)` where `valid` and on `(date, round)`, so "what others drew" and the per-theme fail rates are count queries. No tally table exists.
6.8 THE SYSTEM SHALL add every table, column and index the pillar specs list under their "requirements on the platform schema" sections, through the platform tasks for daily-dig and ghost-rooms and through the schema tickets of 6.11 for the rest.
6.9 A `rooms` code SHALL count as free again once its row is expired (more than 24 hours after `last_activity_at`); creating a room with that code SHALL first delete the expired row in the same transaction. The platform owns this as `releaseExpiredRoomCode(tx, code, now)` in `src/server/retention.ts`, which deletes the row only when expired and returns whether it did; ghost-rooms calls it inside its create transaction.
6.7 THE SYSTEM SHALL NOT store chat messages (data map: "Not stored; broadcast only").
6.10 THE SYSTEM SHALL hold no class-pool table and no per-class counter table; tiers are fixed data in the contract package (decisions S50).
6.11 THE SYSTEM SHALL add the storage below through the named spec's schema ticket, built by the Backend_Owner with `make db-generate`, and with row-level security on and no policy.

| Storage                                                                                                                       | Spec and source                        |
| ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `admin_allowlist` and the append-only `admin_audit`                                                                           | admin-access design, "Tables"          |
| `campaigns` with `entry_points`, `campaign_places`, `campaign_images`; `ad_entries.mu`, `sigma`, `place`; `votes.winner_side` | ad-bounties Requirement 15             |
| `cosmetics`, `player_equipped` and the `inventory` columns `cosmetic_id`, `source`, `order_id`, `revoked_at`, `suspended_at`  | sponsor-and-cosmetics design, "Tables" |
| `power_ups`, the append-only `power_up_ledger` and `power_up_uses`; a ranked use marks the run (`assisted`)                   | power-ups design, "Tables"             |
| a date override rewrites that date's `daily_prompts` row; no extra table                                                      | daily-dig Requirement 18               |
| `player_bans`, `feedback.handled_at` and `handled_by`, `product_events`, `item_art`                                           | admin-console design, "Data"           |
| Orders for sponsor purchases                                                                                                  | payments-provider-port                 |

| Table               | Key fields                                                                                                                                                                                                                                                                                                                                                                                                           | Constraints                                                                                                                                                             | Retention                                             |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `players`           | `id` uuid = Supabase user id; `handle`; `character`; `linked_provider` (null for guests); `merged_into` and `merged_at` (null until a guest merge, app-shell-and-comfort Requirement 16); `created_at`                                                                                                                                                                                                               | primary key `id`                                                                                                                                                        | until account deletion                                |
| `daily_prompts`     | `date` (UTC day); `theme_ids` (7 theme ids in round order); `challenge` boolean                                                                                                                                                                                                                                                                                                                                      | primary key `date`                                                                                                                                                      | forever                                               |
| `daily_submissions` | `id`; `player_id`; `date`; `round` (smallint, 1 to 7); `label` (nullable); `confidence`; `valid` boolean; `tier` (nullable, 1 to 6); `depth` (whole metres, 0 for a fail round); `strokes` (nullable `jsonb`); `created_at`                                                                                                                                                                                          | unique `(player_id, date, round)`; check `round` between 1 and 7; indexes `(date, round, label)` where `valid` and `(date, round)`; foreign key to `players`            | `strokes` set null after 30 days; row kept forever    |
| `rooms`             | `code` (4 letters A-Z); `host_id`; `settings` `jsonb`; `visibility` (`public` or `private`); `last_activity_at`; `created_at`                                                                                                                                                                                                                                                                                        | unique `code`; check `code ~ '^[A-Z]{4}$'`; expired-code reuse per 6.9                                                                                                  | deleted 24 hours after `last_activity_at`             |
| `match_results`     | `id`; `match_id` (unique); `room_code` (no foreign key); `ended_at`; `winner_id` (not null); `standings` `jsonb` (player id, handle, points, answers, placement); `created_at`                                                                                                                                                                                                                                       | unique `match_id`                                                                                                                                                       | deleted 30 days after `ended_at`                      |
| `campaigns`         | `id` uuid (`defaultRandom()`); `description` (text, not null, at most 140 characters, `REQUEST_DESCRIPTION_MAX_CHARS`); `requester_name` (nullable); `link` (nullable, null when `requester_name` is null); `entry_points` (places in `campaign_places`, 6.11); `starts_at` (draw start); `ends_at` (draw end); `voting_ends_at`; `status` (`draft`, `live`, `voting`, `closed`, `pinned`; default `draft`); `slots` | check `ends_at > starts_at` and `voting_ends_at > ends_at`; check `char_length(description)` between 1 and 140                                                          | forever                                               |
| `campaign_images`   | `campaign_id` (primary key); `content_type` (`image/png`, `image/jpeg` or `image/webp`); `bytes` `bytea`; `alt_text` (not null); `created_at`                                                                                                                                                                                                                                                                        | foreign key `campaign_id` to `campaigns` on delete cascade; check `octet_length(bytes)` at most 262144 (`REFERENCE_IMAGE_MAX_BYTES`); list queries never select `bytes` | forever, with its Request                             |
| `ad_entries`        | `id` uuid (`defaultRandom()`); `campaign_id`; `player_id`; `strokes` `jsonb`; `moderation_state` (`pending`, `approved`, `rejected`, `hidden`; default `pending`); `mu`, `sigma` and `place` (6.11); `pinned` (default false); `pin_rank` (nullable integer); `created_at`                                                                                                                                           | foreign keys to `campaigns` and `players`; unique `(campaign_id, player_id)`                                                                                            | deleted after 90 days unless `pinned`                 |
| `ad_reports`        | `id`; `ad_id`; `reporter_id`; `created_at`                                                                                                                                                                                                                                                                                                                                                                           | foreign key `ad_id` to `ad_entries` on delete cascade; unique `(ad_id, reporter_id)`                                                                                    | deleted with its ad                                   |
| `votes`             | `id`; `campaign_id`; `voter_id`; `ad_low_id`; `ad_high_id`; `winner_id`; `winner_side` (`left` or `right`); `created_at`                                                                                                                                                                                                                                                                                             | unique `(voter_id, ad_low_id, ad_high_id)`; check `ad_low_id < ad_high_id` and `winner_id` is one of the two; ad foreign keys on delete cascade                         | deleted 30 days after the campaign's `voting_ends_at` |
| `points_ledger`     | `id` (identity); `player_id`; `delta` (integer, not 0); `reason`; `ref_key` (nullable); `created_at`                                                                                                                                                                                                                                                                                                                 | append-only; unique `(player_id, reason, ref_key)` where `ref_key` is not null                                                                                          | forever                                               |
| `inventory`         | `id`; `player_id`; `item`; `created_at`                                                                                                                                                                                                                                                                                                                                                                              | unique `(player_id, item)`                                                                                                                                              | forever                                               |

### 7. Migration ownership and the RLS check

_As the backend owner, I want one place per kind of change, so that a fresh machine reproduces the database._

7.1 Drizzle SHALL own every table, column, index, constraint, trigger (as custom SQL in `drizzle/`) and the RLS enable (`.enableRLS()`), so `make db-check` detects drift.
7.2 `supabase/migrations/` SHALL hold only statements that need Supabase-only schemas or roles, and nothing that references a `public` table. Room traffic does not use Supabase Realtime, so no channel policy exists.
7.3 THE SYSTEM SHALL provide `supabase/smoke/rls-smoke.mjs` (planned) which, against local Supabase, proves: (a) the connection role in `DATABASE_URL` has `rolbypassrls` or `rolsuper`; (b) a row inserted through that connection is readable through it; (c) the same row is not returned by the public API as an anonymous guest; (d) an insert through the public API as that guest fails; (e) every `public` table has `relrowsecurity` true and `pg_policies` has no `public` rows.
7.4 THE SYSTEM SHALL provide a database test `src/server/db/rls.db.test.ts` (planned) that asserts (e) against the compose Postgres, so the check also runs in `make test`.
7.5 IF a table is added to `schema.ts` without `.enableRLS()` THEN the test in 7.4 SHALL fail.

### 8. Retention cleanup (T6)

_As the operator, I want expired data removed on a schedule, so that the data map is true without manual work._

8.1 THE SYSTEM SHALL provide `runRetention(db, now)` in `src/server/retention.ts` (planned) that applies, in one call: set `daily_submissions.strokes` to null where older than 30 days; delete `rooms` whose `last_activity_at` is older than 24 hours; delete `match_results` whose `ended_at` is older than 30 days; delete unpinned `ad_entries` older than 90 days (their `ad_reports` go with them); delete `votes` whose campaign's `voting_ends_at` is more than 30 days ago.
8.2 `runRetention` SHALL return how many rows each rule changed, and SHALL be safe to run twice in a row (the second run changes nothing).
8.3 `runRetention` SHALL NOT touch `daily_submissions` rows (only the `strokes` column), `players`, `points_ledger`, `inventory`, `campaigns`, `daily_prompts` or pinned ads.
8.4 THE SYSTEM SHALL expose it at `GET /api/cron/retention` (planned) guarded by `cronAuthorized` from `src/server/cron.ts`, answering 401 with `unauthorized()` otherwise.
8.5 IF one rule fails THEN THE SYSTEM SHALL still run the other rules, report the failure in the response body (the report's `errors` map, rule name to message; empty on success), and answer 500.
8.6 THE SYSTEM SHALL register `GET /api/cron/retention` in the `crons` list of `vercel.json`, once a day, so the nightly job runs on Vercel. `DEVELOPMENT.md` SHALL also say how to call the route by hand.

### 9. Points ledger

_As a player, I want my points to be correct, so that I can trust what I can buy._

9.1 THE SYSTEM SHALL treat `points_ledger` as append-only: the database SHALL reject `update` and `delete` on it, including from the server role.
9.2 A player's balance SHALL be the sum of their `delta` values, computed on read. No balance column exists.
9.3 THE SYSTEM SHALL provide `earnPoints(tx, { playerId, amount, reason, refKey? })` for pillars to award points; guests can earn (T3). Pillars pass `refKey` such as `match:<matchId>:<playerId>` to make a retry a no-op. `amount` SHALL be a positive integer.
9.4 WHEN `earnPoints` is called twice with the same `playerId`, `reason` and non-null `refKey` THE SYSTEM SHALL record one row and return the same result both times.
9.5 THE SYSTEM SHALL provide `spendPoints(tx, { playerId, cost, reason, refKey? })` that, in one transaction, locks the player's `players` row, reads the balance, and inserts a negative-delta row only when balance is at least `cost`.
9.6 IF the balance is lower than `cost` THEN `spendPoints` SHALL insert nothing and return `{ ok: false, balance }`.
9.7 For any sequence of earns and spends, including spends running at the same time, THE SYSTEM SHALL keep every player's balance at or above 0 (T10, property P1).
9.8 WHEN a purchase route succeeds THE SYSTEM SHALL record the ledger row and the item grant in the same transaction, and a repeat with the same idempotency key SHALL charge once. The purchase routes are `cosmetics.buy` ([sponsor-and-cosmetics](../sponsor-and-cosmetics/requirements.md)), and `powerups.buy` and `powerups.use` ([power-ups](../power-ups/requirements.md)).
9.9 A purchase route SHALL charge the price stored on the server for the item and SHALL ignore any client-supplied price.
9.10 Points SHALL NOT be convertible into money or goods anywhere in the platform; they buy power-ups and cosmetics only (S17).
9.11 THE SYSTEM SHALL export a `LEDGER_REASONS` constant from `src/features/points/server/ledger.ts` that lists these reasons: `daily` and `daily_streak` (daily-dig), `ad_approved` and `ad_place` (ad-bounties), `room_answer` and `room_win` (ghost-rooms), `shop_purchase` (`cosmetics.buy`), `powerup_purchase` and `powerup_refund` (power-ups), `sponsor_bonus` and `sponsor_bonus_revoke` (sponsor-and-cosmetics), `ad_vote` (ad-bounties), `guest_merge` (app-shell-and-comfort), and `admin_adjust` (admin-console). `earnPoints` and `spendPoints` SHALL reject a `reason` not in it.
9.13 THE SYSTEM SHALL export `earnPoints`, `spendPoints`, `balanceOf`, `pointsEarnedOn`, `LEDGER_REASONS` and the types `Tx` and `LedgerReason` from the feature barrel `src/features/points/index.ts` (planned). Code under `src/features/**` SHALL import them only as `~/features/points` (the `feature-no-deep-imports` rule); `src/server/**` and `scripts/` may import `~/features/points/server/ledger` directly.
9.12 THE SYSTEM SHALL export `pointsEarnedOn(tx, playerId, reasons, utcDate)` next to `earnPoints`. It SHALL return the sum of the player's ledger `delta` values whose `reason` is in `reasons` and whose `created_at` falls on that UTC calendar day (0 when there are none). It is read-only. `earnPlayPoints` of sponsor-and-cosmetics calls it to cap Play_Points per Cap_Group and per day, which caps room points at `ROOM_POINTS_DAILY_MAX` (300) per player per UTC day (ghost-rooms Requirement 15.5 to 15.7).

### 10. Environment and documentation

_As a new teammate, I want every variable listed once, so that setup is copy and paste._

10.1 THE SYSTEM SHALL read every variable of the Requirement 14 matrix through `src/shared/config/env.js`, with server-only variables under `server` and only `NEXT_PUBLIC_*` variables under `client`.
10.2 `CRON_SECRET` guards the cron routes. `SUPER_ADMIN_USER_IDS` is the only variable that lists user ids (S33). `ADMIN_SESSION_SECRET` signs the `__Host-os_admin` cookie set after TOTP (admin-access Requirement 5). No variable named `ADMIN_USER_IDS` SHALL exist.
10.3 IF any variable whose name starts with `NEXT_PUBLIC_` contains the service role key THEN `make policy` or a unit test SHALL fail. (Test: the env module never lists `SUPABASE_SERVICE_ROLE_KEY` under `client`.)
10.4 `.env.example` and the `DEVELOPMENT.md` env table SHALL match `env.js` exactly; a change to a variable updates all three in one task.
10.5 New direct dependencies SHALL have their rationale in the pull request description, as `AGENTS.md` and ADR 0003 require.

### 11. Local development and verification

_As a developer, I want one documented way to run and test the backend, so that nobody guesses._

11.1 THE SYSTEM SHALL document in `DEVELOPMENT.md`, in order: `supabase start` (CLI 3.4.0 or newer), copy the URL and anon key from `supabase status`, `docker-compose up -d postgres` for the test database, `make db-migrate`, then the test commands.
11.2 THE SYSTEM SHALL keep `make test-unit` free of any database or Supabase need.
11.3 `*.db.test.ts` files SHALL run against compose Postgres only and SHALL NOT need `supabase start`.
11.4 THE SYSTEM SHALL add `make smoke-rls` (runs `supabase/smoke/rls-smoke.mjs`), reading `.env`, exiting non-zero on failure and printing the one-line fix when Supabase is not running.
11.5 Local Drizzle migrations SHALL run against both databases with the same command (`make db-migrate` with a different `DATABASE_URL`). After `supabase db reset` the developer re-runs it.

### 12. Database setup: Drizzle, migrations, drift gate

_As a developer, I want one documented path from `schema.ts` to a migrated database, so that nobody hand-edits a database and CI catches a forgotten migration._

12.1 THE SYSTEM SHALL define every table in `src/server/db/schema.ts` with Drizzle ORM and nowhere else. Only Backend_Owner tickets edit that file and `drizzle/` (requirements 6.8 and 6.11).
12.2 WHEN a developer runs `make db-generate` (runs `drizzle-kit generate`, config `drizzle.config.ts`) THE SYSTEM SHALL write a numbered SQL file and snapshot into `drizzle/` (`drizzle/0000_init.sql` exists; the next is `0001_*.sql`). Generated files are committed and never edited after they have been applied anywhere.
12.3 WHEN a developer runs `make db-migrate` (runs `drizzle-kit migrate`) THE SYSTEM SHALL apply the unapplied files in order to the database named by `DATABASE_DIRECT_URL`, else `DATABASE_URL`.
12.4 WHEN `schema.ts` has a change with no matching file in `drizzle/` THE SYSTEM SHALL fail `make db-check` (`scripts/check-migrations.mjs`, tested by `src/server/db/migrations.test.ts`). `make db-check` SHALL need no database.
12.5 THE SYSTEM SHALL run `make db-check` in the local `make verify` and `make check` gates (already so, and in the `lefthook.yml` pre-push hook) and in pull-request CI. `.github/workflows/ci.yml` calls the shared reusable workflow `tanzhongyan-org/.github/.github/workflows/ci.yml` with only `db-setup-command: make db-migrate`, and that workflow's steps are not in this repository, so CI running `make db-check` is not proven; a `db-check` job SHALL be added to `.github/workflows/ci.yml` and made a `needs` of `ci-passed`.
12.6 THE SYSTEM SHALL enable RLS on every table with `.enableRLS()` in `schema.ts` and SHALL define zero policies on `public` tables (requirement 6.2).
12.7 THE SYSTEM SHALL create the append-only trigger on `points_ledger` as a custom Drizzle migration (`drizzle-kit generate --custom`) in `drizzle/`, since a trigger cannot be written in `schema.ts`.
12.8 THE SYSTEM SHALL NOT put any statement that touches a `public` table in `supabase/migrations/`.
12.9 THE SYSTEM SHALL target databases as follows, with the same commands and a different `DATABASE_URL`: development and `make smoke-rls` use local Supabase Postgres (`postgresql://postgres:postgres@127.0.0.1:54322/postgres`, port from `supabase/config.toml` `[db]`); `make test` and `*.db.test.ts` use compose Postgres (`postgresql://postgres:password@localhost:5432/OddSketch`, from `compose.yaml`). `make test-unit` uses no database.
12.10 THE SYSTEM SHALL NOT use `make db-push` for any shared or CI database (the `no-drizzle-push-in-ci` anti-slop rule already forbids it in CI).
12.11 AFTER `supabase db reset` the developer SHALL re-run `make db-migrate`, because the reset drops Drizzle's tables; `DEVELOPMENT.md` says so.

### 13. Seed-player marker (removable)

_As the owner, I want fake demo players to be identifiable and deletable, and I want the marker itself to be easy to throw away._

13.1 THE SYSTEM SHALL add `players.is_seed boolean not null default false` and `campaigns.is_seed boolean not null default false`. They mark fake demo players created by seed scripts (the daily-dig seed and ad-bounties `scripts/seed-campaign.ts`) and the demo campaign `scripts/seed-campaign.ts` creates.
13.2 THE SYSTEM SHALL deliver both columns in their own Drizzle migration (`0003_seed_markers`), separate from the core schema migration, so removing them is dropping one migration and two columns.
13.3 THE SYSTEM SHALL NOT read `is_seed` from any request path, router, leaderboard or query. Only seed scripts write it (`true`), and only the cleanup script reads it.
13.4 THE SYSTEM SHALL provide `scripts/unseed.ts` (planned), which deletes players with `is_seed = true` together with their dependent rows (`daily_submissions`, `ad_entries` and their `votes` and `ad_reports`, `ad_reports` and `votes` they made, `points_ledger`, `inventory`), then deletes the remaining `ad_entries` of campaigns with `is_seed = true` (their `votes` and `ad_reports` cascade) and those campaigns. `points_ledger` is append-only (9.1), so the script SHALL, inside one transaction, disable the `points_ledger_append_only` trigger, delete, and re-enable the trigger before commit, and SHALL say so in its header comment. Only `scripts/unseed.ts` does this, and the script SHALL refuse to run (exit 1, nothing deleted) when `NODE_ENV` is `production` or `VERCEL_ENV` is `production` or `preview`.
13.5 WHEN `scripts/unseed.ts` runs twice THE SYSTEM SHALL delete nothing the second time and exit 0.

**Removing `is_seed`:** (1) delete both `isSeed` columns (`players`, `campaigns`) from `schema.ts` and drop them with a new migration (or delete the `seed_markers` migration file if it has not been applied to any shared database); (2) delete `scripts/unseed.ts`; (3) remove the `is_seed: true` write from the seed scripts. Nothing else references it (13.3).

### 14. Environments and deploy

_As the owner, I want one matrix of variables and one way to deploy each piece, so that preview and production never drift and nothing runs in Docker._

14.1 THE SYSTEM SHALL keep the environment matrix of design "Environments" in `DEVELOPMENT.md`, one row per variable with its value source in local, preview and production, and `scripts/env-matrix.test.ts` SHALL fail when `env.js`, `.env.example` and that table list different variables.
14.2 IF `VERCEL_ENV` is `production` or `preview` and a variable marked required for that environment is unset THEN THE SYSTEM SHALL fail at boot with a message naming the variable.
14.3 THE `WORKER_SECRET`, `POWERUP_PROOF_SECRET` and `ADMIN_SESSION_SECRET` values SHALL be 32 random bytes or more, differ from each other, differ between preview and production, and `WORKER_SECRET` and `POWERUP_PROOF_SECRET` SHALL hold the same value in the app and the Worker of one environment.
14.4 THE Vercel project SHALL build every pull request as a preview through its Git integration and SHALL deploy `main` to production only from the CI deploy workflow, in region `sin1` from `vercel.json`, with variables set per environment and deployment protection on preview URLs.
14.5 THE hosted Supabase project for each environment SHALL enable anonymous sign-in, manual identity linking, Google and Discord providers, TOTP enrolment and verification, and asymmetric JWT signing keys, with Realtime unused.
14.6 THE Supabase Auth settings of each hosted project SHALL be kept in `supabase/config.toml` under `[remotes.<name>]` and applied with `supabase config push`, so a second push reports no change.
14.7 WHEN a commit lands on `main`, THE CI deploy workflow SHALL run `make db-migrate` against the production `DATABASE_DIRECT_URL`, then deploy the Worker, then run `vercel deploy --prod`, and SHALL stop at the first failing step. WHEN a pull request runs preview checks, THE workflow SHALL first migrate the preview database.
14.8 THE Worker SHALL deploy with `wrangler deploy --env preview` and `wrangler deploy --env production` from a CI workflow that uses a Cloudflare API token scoped to Workers scripts, with the `ROOM` and `LOBBY` Durable Object bindings and SQLite migrations from `workers/wrangler.jsonc`.
14.9 THE Cloudflare account SHALL hold a Durable Objects spending limit, a Workers spending limit and one email alert per product before judging, created with `cf billing spend-policies create`.
14.10 THE repository SHALL contain no `Dockerfile`, `.dockerignore` or `docker-compose.prod.yml`, and SHALL keep `compose.yaml` for local Postgres only.

### 15. Launch checklist

_As the owner, I want a launch checklist I can run line by line, so that "ready" means every check passed._

15.1 THE `RUNBOOK.md` "Launch checklist" SHALL hold the checks of design "Launch checklist", in that order, each with one command and the output that counts as a pass.
15.2 THE checklist SHALL hold no line without a command.
15.3 WHEN a checklist command fails, THE owner SHALL not launch until it passes.

## Assumptions

- **A1.** Linked means `is_anonymous === false` in the verified JWT claims. Why: Supabase sets the claim to true for anonymous users and false once any identity is linked; T3 defines Linked as "Google/Discord linked to the same id". Check it in spike S3 (`tech-stack.md`).
- **A2.** The browser keeps the session in Supabase's default browser storage and sends the access token as a bearer header. Server components calling tRPC have no token and therefore act as no login. Why: avoids `@supabase/ssr` (a new dependency) and every interactive call is made from the browser anyway.
- **A3.** `players.id` has no database foreign key to `auth.users`, because the compose test database has no `auth` schema. The `players` row is created lazily (1.6), not by a trigger on `auth.users`.
- **A4.** Unlisted mutations (`ads.report`, `cosmetics.equip`, `admin.*` writes) get 30 per minute. T4 does not give a number.
- **A5.** `ads.report` exists as a `linkedProcedure` route (route table 4.2; linked-only per 4.8). Why: `tech-stack.md` says "Any player can report" and T3c's `admin` has "review reports", but T3c lists no report route.
- **A6.** `admin.seedCampaign` exists, with `advanceCampaign`, `approveAd` and `rejectAd`. Why: `experience.md` lists "campaign seeding" as an admin job and T6 says campaigns are seeded; T3c lists no route for it.
- **A7.** `players.character` defaults to the string `ghost` until the UI work defines the set.
- **A8.** `daily_submissions.depth` is an integer number of metres; `confidence` is a real in 0 to 1. Rarity maths belongs to daily-dig, which may ask the platform to change the column type. Only Backend_Owner tickets write migrations (6.11).
- **A9.** A date column such as `daily_prompts.date` and `daily_submissions.date` is the UTC calendar day (A1 in `decisions.md`: reset at 00:00 UTC).
- **A10.** The in-memory rate limiter is enough while there is one server instance (its own doc comment says so). A shared store is added when more than one server instance serves traffic.

## Open questions

Each has a recommended default that the tasks already follow. The owner can overrule any of them without changing the other requirements.

- **Q3. Which Supabase database do `make dev` and the app use?** Default: the local Supabase Postgres (port 54322) for dev and `smoke-rls`, the compose Postgres for tests.
- **Q8. Who creates tomorrow's `daily_prompts` row, and when?** Default: daily-dig creates the day's row on first read (no cron job).
- **Q10. Which routes are public?** Default: `ads.list`, `sponsor.tiers` and `flags.get`; the home hub reads `daily.today` as a guest.
- **Q11. One hosted Supabase project for preview and another for production, or Supabase branching?** Default: two projects on the free tier; branching costs extra and adds a setup step.
- **Q12. What spending limits on Cloudflare?** Default: a Durable Objects limit of USD 20 and a Workers limit of USD 10 for the billing period, each with an email alert at USD 10 and USD 5. A limit blocks rooms when reached, so the alert comes first.
