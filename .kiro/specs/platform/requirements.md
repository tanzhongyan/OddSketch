# Requirements: Platform

Drafted in Kiro Crew with the Superpowers-derived `brainstorming` and `writing-plans` skills (TRACKER row T15), not in Kiro IDE spec mode.

## Intent

Every pillar (daily-dig, ghost-rooms, ad-bounties) needs the same backend floor: who the caller is, which tRPC routes exist and who may call them, how often, which tables hold the data and how long, how points are kept honest, and how a developer runs and tests all of it locally. This spec builds that floor once so the pillar specs only write route bodies and game rules.

Source rows: T3, T3b, T3c, T4, T5, T6, T10, T11 in `.kiro/specs/TRACKER.md`. Product sources: `docs/product/decisions.md` (S16, S17, A3, A4, A5, A6, A12), `docs/product/experience.md` (data map), `docs/product/tech-stack.md`.

## How the brainstorming questions were answered

The brainstorming skill asks the owner questions. This draft could not ask, so each question was answered from the repo and the answer is quoted.

| Question the skill would ask           | Answer and source                                                                                                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| What is it, and why now?               | The shared backend. T11: "Build order: canvas-engine and platform first, because the others depend on the stroke format and the schema."                                                               |
| Who is it for?                         | The three pillar builders, plus the backend-connector person. T3b: "Owner: the backend-connector person (the user, WeiShenL)."                                                                         |
| What does success look like?           | `docs/product/experience.md` Ship items 1, 3 and 4: a new visitor plays as a guest, a linked player submits an ad, points accrue and one cosmetic is bought. Nothing in the platform may block these.  |
| Who can do what?                       | T3: four states. `decisions.md` A4: "Ad submission, voting, spending points and prize claims require a linked account".                                                                                |
| Where does data live and for how long? | T6 and the data map in `experience.md`. Reproduced in requirement 6.                                                                                                                                   |
| What is out of scope?                  | Deployment (T12, Parked), the stroke format (T2, owned by canvas-engine), moderation policy (T14, On hold), room game rules (T7, T8, ghost-rooms), CNN (T1).                                           |
| Which approach?                        | Design.md "Approaches" lays out three for auth and two for migration ownership, and picks one of each with the reason. These are drafter picks, not owner decisions, and are listed under Assumptions. |

## Goals

- A caller's identity is proven by a Supabase token, never claimed by a header.
- A guest becomes a linked player without losing id, progress or points.
- Every tRPC route named in T3c exists as a stub with the right auth level and rate limit, so the pillar specs fill bodies without touching auth.
- Every table in T6 exists, has row-level security on and no public policies, and has its retention enforced by a cron route.
- Points can never go negative, even with two spends at the same instant.
- A developer can run everything locally and prove the security claims with one command each.

## Non-goals

- Deployment, hosting, the cron scheduler that calls the retention route (T12).
- Stroke format and its limits (T2; canvas-engine). The platform stores strokes as opaque `jsonb` and does not validate them. Validation at the tRPC boundary is the pillar routes' job, using canvas-engine's schema.
- Route bodies, game rules, rarity maths, Elo maths, moderation calls, prize claims.
- Realtime message formats (T7; ghost-rooms).
- Email and password login (`experience.md`: Out).
- Any UI. The "Save your bones" modal belongs to the UI work; this spec provides the functions it calls.

## Anti-goals

- Any path where a client-supplied identity (header, body field, query string) is trusted in production or preview.
- A table readable or writable through Supabase's public API with the anon or authenticated key.
- A points balance stored as a mutable number.
- New dependencies for a few lines of code. Allowed new direct dependency: `fast-check` (property tests, once, ledger row in `docs/dependencies.md`).

## Constraints

- Supabase CLI 3.4.0 or newer locally (T5). Realtime channels `lobby` and `room:<CODE>` already have RLS policies in `supabase/migrations/20261126094711_ghost_room_realtime_channels.sql`; this spec does not change them.
- Drizzle ORM 0.45.4 and drizzle-kit 0.31.11 (installed). `drizzle/` holds generated migrations and `make db-check` fails on drift.
- `@supabase/supabase-js` 2.119.2 is installed; `@supabase/ssr` is not and stays out (design.md, Approaches).
- Test database: compose Postgres named `OddSketch` (T5). It has no `auth` schema and no `anon` or `authenticated` roles. Anything that needs those runs against local Supabase (`supabase start`, database port 54322).
- Repo rules in `AGENTS.md`: dependency ledger, `make policy`, `make anti-slop`, TDD.
- Existing exports keep working: `publicProcedure`, `protectedProcedure`, `adminProcedure`, `cronAuthorized`. The `rateLimit` middleware factory moves from `src/server/api/trpc.ts` to `src/server/api/rate-limit.ts` (design.md, Rate-limit classes) so that file can export `limits`.
- Cross-spec contract (owner-approved review 2026-11-26): the platform alone edits `src/server/db/schema.ts` and `drizzle/`; pillar specs never add a migration, a limiter or a second router.

## Requirements

### 1. Identity comes from a verified Supabase token

_As a player, I want my identity to be proven by my Supabase session, so that nobody can act as me by sending a header._

1.1 WHEN a request carries `Authorization: Bearer <access token>` and the token verifies against the Supabase project THE SYSTEM SHALL resolve a session `{ id, role, linked }` where `id` is the token's `sub`.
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

3.1 THE SYSTEM SHALL provide `publicProcedure` (no identity needed), `protectedProcedure` (guest or better), `linkedProcedure` (linked or admin) and `adminProcedure` (admin only).
3.2 A session SHALL be `linked` exactly when the verified token's `is_anonymous` claim is `false`. A token without the claim SHALL count as not linked.
3.3 A session SHALL have role `admin` exactly when it is linked and its `id` is in the comma-separated `ADMIN_USER_IDS`. Ids are trimmed, empty entries ignored.
3.4 IF a caller has no session on a `protectedProcedure`, `linkedProcedure` or `adminProcedure` THEN THE SYSTEM SHALL reject with `UNAUTHORIZED`.
3.5 IF a guest calls a `linkedProcedure` THEN THE SYSTEM SHALL reject with `FORBIDDEN` and the message `Link your account to do this`.
3.6 IF a linked non-admin calls an `adminProcedure` THEN THE SYSTEM SHALL reject with `FORBIDDEN`.
3.7 THE SYSTEM SHALL remove `TRUST_IDENTITY_HEADER` from `src/shared/config/env.js`, `.env.example`, `README.md` and the boot guard, and SHALL move every existing test that used the header to a helper that injects a session into the tRPC context. (Open question Q1.)

### 4. tRPC router skeleton (T3c)

_As a pillar builder, I want every route named and guarded before I write its body, so that I only write behaviour._

4.1 THE SYSTEM SHALL create one router stub per file below, answering `NOT_IMPLEMENTED`, and register them in `src/server/api/root.ts` as `daily`, `rooms`, `ads`, `votes`, `points` and `admin`. Each file exports its router under the name in the Export column. Pillar specs replace the stub bodies in these same files, keep that export name, SHALL NOT create a second router and SHALL NOT edit `root.ts`.

| Router   | File                                              | Export         | Owner       |
| -------- | ------------------------------------------------- | -------------- | ----------- |
| `daily`  | `src/features/daily-dig/server/router.ts`         | `dailyRouter`  | daily-dig   |
| `rooms`  | `src/features/ghost-rooms/server/router.ts`       | `roomsRouter`  | ghost-rooms |
| `ads`    | `src/features/ad-bounties/server/ads-router.ts`   | `adsRouter`    | ad-bounties |
| `votes`  | `src/features/ad-bounties/server/votes-router.ts` | `votesRouter`  | ad-bounties |
| `admin`  | `src/features/ad-bounties/server/admin-router.ts` | `adminRouter`  | ad-bounties |
| `points` | `src/features/points/server/router.ts`            | `pointsRouter` | platform    |

4.2 THE SYSTEM SHALL declare the procedures, auth levels and limit classes in the table below. This table is the single source for the other specs.
4.3 WHILE a route's owning spec has not been built THE SYSTEM SHALL answer that route with `NOT_IMPLEMENTED`, and SHALL still apply auth and rate limit first, so the guards are testable now.
4.4 Room play (strokes, guesses, chat) SHALL NOT go over tRPC (T3c, T7).
4.5 THE SYSTEM SHALL NOT offer `daily.rarity` or `rooms.recordResult`; the names are `daily.labelRarity` and `rooms.recordMatch`.

| Route                   | Kind     | Level     | Limit class | Body owned by     |
| ----------------------- | -------- | --------- | ----------- | ----------------- |
| `daily.today`           | query    | protected | read        | daily-dig         |
| `daily.submit`          | mutation | protected | dailySubmit | daily-dig         |
| `daily.distribution`    | query    | protected | read        | daily-dig         |
| `daily.history`         | query    | protected | read        | daily-dig         |
| `daily.labelRarity`     | query    | protected | read        | daily-dig         |
| `rooms.create`          | mutation | protected | roomCreate  | ghost-rooms       |
| `rooms.lookup`          | query    | protected | read        | ghost-rooms       |
| `rooms.recordMatch`     | mutation | protected | write       | ghost-rooms       |
| `ads.list`              | query    | public    | read        | ad-bounties       |
| `ads.submit`            | mutation | linked    | adSubmit    | ad-bounties       |
| `ads.report`            | mutation | linked    | write       | ad-bounties       |
| `votes.duel`            | query    | linked    | read        | ad-bounties       |
| `votes.cast`            | mutation | linked    | vote        | ad-bounties       |
| `points.balance`        | query    | protected | read        | platform (req. 9) |
| `points.spend`          | mutation | linked    | write       | platform (req. 9) |
| `admin.hideAd`          | mutation | admin     | write       | ad-bounties       |
| `admin.reviewReports`   | query    | admin     | read        | ad-bounties       |
| `admin.seedCampaign`    | mutation | admin     | write       | ad-bounties       |
| `admin.advanceCampaign` | mutation | admin     | write       | ad-bounties       |
| `admin.approveAd`       | mutation | admin     | write       | ad-bounties       |
| `admin.rejectAd`        | mutation | admin     | write       | ad-bounties       |

4.6 `daily.labelRarity` SHALL return `null`, not 0, for a label with no stored submissions (contract E). Its body belongs to daily-dig; the platform stub keeps that return type.
4.7 `points.balance` is protected, so guests can read their balance; this overrides the T3c wording "linked" (owner decision 2026-11-26). `points.spend` stays linked.

4.8 `ads.report` is linked-only (a linked, non-guest account). Why: three reports auto-hide an ad, so three free guest accounts could hide any ad.

`points.balance` and `points.spend` are the only routes whose bodies the platform writes, because they sit on the ledger.

### 5. Rate limits (T4)

_As the operator, I want per-player limits on every route, so that one client cannot flood the database._

5.1 THE SYSTEM SHALL export one set of limits as `limits.<class>` middleware from `src/server/api/rate-limit.ts`, limiting per caller id (client IP when there is no session), as follows: dailySubmit 10 per minute; vote 30 per minute; adSubmit 5 per hour; roomCreate 10 per 10 minutes; read 120 per minute.
5.2 All routes of class `read` SHALL share one bucket per caller, not one bucket per route.
5.3 Routes of class `write` (unlisted in T4) SHALL be limited to 30 per minute per caller. (Assumption A4.) The full set is: read 120/min, dailySubmit 10/min, vote 30/min, adSubmit 5/hour, roomCreate 10 per 10 min, write 30/min.
5.7 Pillar specs SHALL use `.use(limits.<class>)` only and SHALL NOT build their own limiter.
5.4 IF a caller exceeds a limit THEN THE SYSTEM SHALL reject with `TOO_MANY_REQUESTS` before running the route body, and the error SHALL carry `data.retryAfterSeconds` (a whole number of seconds, at least 1) so the client can say when to retry.
5.5 THE SYSTEM SHALL apply the limit after authentication so the key is the player id, not the shared IP.
5.6 Chat and stroke traffic is outside tRPC. This spec records the Supabase Realtime limit check as a manual verification step in `README.md` and SHALL NOT claim it is covered (T4: "still to verify"; Open question Q6).

### 6. Schema and row-level security (T6)

_As a pillar builder, I want the tables to exist with their constraints, so that I never design storage._

6.1 THE SYSTEM SHALL define the tables below in `src/server/db/schema.ts`, keeping the template tables `webhook_events` and `feedback`.
6.2 THE SYSTEM SHALL enable row-level security on every table in the `public` schema and SHALL create no policy on any of them.
6.3 IF a client uses the Supabase public API with the anon key, or with a signed-in anonymous or linked user's token, THEN THE SYSTEM SHALL return no rows from, and refuse writes to, every `public` table.
6.4 THE SYSTEM SHALL reach the database only through Drizzle on the server connection (`DATABASE_URL`), which uses a role that skips RLS.
6.5 THE SYSTEM SHALL enforce uniqueness in the database, not in application code, for: one `daily_submissions` row per player and date; one `rooms` row per code; one `votes` row per voter and pair; one `inventory` row per player and item; one `daily_prompts` row per date; one `ad_entries` row per campaign and player; one `ad_reports` row per ad and reporter; one `match_results` row per match id.
6.6 THE SYSTEM SHALL index `daily_submissions` on `(date, label)` where `valid` and on `(label)` where `valid`, so a label tally and an all-time label share are count queries. No tally table exists.
6.8 THE SYSTEM SHALL add every table, column and index the pillar specs list under their "requirements on the platform schema" sections (daily-dig, ghost-rooms, ad-bounties), so no pillar adds a migration.
6.9 A `rooms` code SHALL count as free again once its row is expired (more than 24 hours after `last_activity_at`); creating a room with that code SHALL first delete the expired row in the same transaction. The platform owns this as `releaseExpiredRoomCode(tx, code, now)` in `src/server/retention.ts`, which deletes the row only when expired and returns whether it did; ghost-rooms calls it inside its create transaction.
6.7 THE SYSTEM SHALL NOT store chat messages (data map: "Not stored; realtime broadcast only").

| Table               | Key fields                                                                                                                                                                                                                                                     | Constraints                                                                                                                                     | Retention                                             |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `players`           | `id` uuid = Supabase user id; `handle`; `character`; `linked_provider` (null for guests); `created_at`                                                                                                                                                         | primary key `id`                                                                                                                                | until account deletion                                |
| `daily_prompts`     | `date` (UTC day); `theme_id`; `prompt` text; `challenge` boolean; `classes` (list of QuickDraw class names)                                                                                                                                                    | primary key `date`                                                                                                                              | forever                                               |
| `daily_submissions` | `id`; `player_id`; `date`; `label` (nullable); `confidence`; `valid` boolean; `depth` (whole metres); `stratum` (text, the daily-dig depth band name, stored so a result never has to be rebuilt from `depth`); `strokes` (nullable `jsonb`); `created_at`     | unique `(player_id, date)`; indexes `(date, label)` and `(label)`, both where `valid`; foreign key to `players`                                 | `strokes` set null after 30 days; row kept forever    |
| `rooms`             | `code` (4 letters A-Z); `host_id`; `settings` `jsonb`; `visibility` (`public` or `private`); `last_activity_at`; `created_at`                                                                                                                                  | unique `code`; check `code ~ '^[A-Z]{4}$'`; expired-code reuse per 6.9                                                                          | deleted 24 hours after `last_activity_at`             |
| `match_results`     | `id`; `match_id` (unique); `room_code` (no foreign key); `ended_at`; `winner_id` (not null); `standings` `jsonb` (player id, handle, points, answers, placement); `created_at`                                                                                 | unique `match_id`                                                                                                                               | deleted 30 days after `ended_at`                      |
| `campaigns`         | `id` uuid (`defaultRandom()`); `brand`; `brief`; `link`; `prize`; `starts_at` (draw start); `ends_at` (draw end); `voting_ends_at`; `status` (`draft`, `live`, `voting`, `closed`, `pinned`; default `draft`); `slots`                                         | check `ends_at > starts_at` and `voting_ends_at > ends_at`                                                                                      | forever                                               |
| `ad_entries`        | `id` uuid (`defaultRandom()`); `campaign_id`; `player_id`; `strokes` `jsonb`; `moderation_state` (`pending`, `approved`, `rejected`, `hidden`; default `pending`); `elo` (default 1000); `pinned` (default false); `pin_rank` (nullable integer); `created_at` | foreign keys to `campaigns` and `players`; unique `(campaign_id, player_id)`                                                                    | deleted after 90 days unless `pinned`                 |
| `ad_reports`        | `id`; `ad_id`; `reporter_id`; `created_at`                                                                                                                                                                                                                     | foreign key `ad_id` to `ad_entries` on delete cascade; unique `(ad_id, reporter_id)`                                                            | deleted with its ad                                   |
| `votes`             | `id`; `campaign_id`; `voter_id`; `ad_low_id`; `ad_high_id`; `winner_id`; `created_at`                                                                                                                                                                          | unique `(voter_id, ad_low_id, ad_high_id)`; check `ad_low_id < ad_high_id` and `winner_id` is one of the two; ad foreign keys on delete cascade | deleted 30 days after the campaign's `voting_ends_at` |
| `points_ledger`     | `id` (identity); `player_id`; `delta` (integer, not 0); `reason`; `ref_key` (nullable); `created_at`                                                                                                                                                           | append-only; unique `(player_id, reason, ref_key)` where `ref_key` is not null                                                                  | forever                                               |
| `inventory`         | `id`; `player_id`; `item`; `created_at`                                                                                                                                                                                                                        | unique `(player_id, item)`                                                                                                                      | forever                                               |

### 7. Migration ownership and the RLS check

_As the backend owner, I want one place per kind of change, so that a fresh machine reproduces the database._

7.1 Drizzle SHALL own every table, column, index, constraint, trigger (as custom SQL in `drizzle/`) and the RLS enable (`.enableRLS()`), so `make db-check` detects drift.
7.2 `supabase/migrations/` SHALL hold only statements that need Supabase-only schemas or roles: Realtime policies today, and nothing that references a `public` table. (Deviates from the proposal in the work request; Open question Q2.)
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
8.6 THE SYSTEM SHALL NOT register a scheduler (no `vercel.json` cron entry): hosting is parked (T12). `README.md` SHALL say how to call the route by hand.

### 9. Points ledger

_As a player, I want my points to be correct, so that I can trust what I can buy._

9.1 THE SYSTEM SHALL treat `points_ledger` as append-only: the database SHALL reject `update` and `delete` on it, including from the server role.
9.2 A player's balance SHALL be the sum of their `delta` values, computed on read. No balance column exists.
9.3 THE SYSTEM SHALL provide `earnPoints(tx, { playerId, amount, reason, refKey? })` for pillars to award points; guests can earn (T3). Pillars pass `refKey` such as `match:<matchId>:<playerId>` to make a retry a no-op. `amount` SHALL be a positive integer.
9.4 WHEN `earnPoints` is called twice with the same `playerId`, `reason` and non-null `refKey` THE SYSTEM SHALL record one row and return the same result both times.
9.5 THE SYSTEM SHALL provide `spendPoints(tx, { playerId, cost, reason, refKey? })` that, in one transaction, locks the player's `players` row, reads the balance, and inserts a negative-delta row only when balance is at least `cost`.
9.6 IF the balance is lower than `cost` THEN `spendPoints` SHALL insert nothing and return `{ ok: false, balance }`.
9.7 For any sequence of earns and spends, including spends running at the same time, THE SYSTEM SHALL keep every player's balance at or above 0 (T10, property P1).
9.8 WHEN `points.spend` succeeds THE SYSTEM SHALL record the ledger row and the `inventory` row in the same transaction. IF the player already owns the item THEN THE SYSTEM SHALL reject with `CONFLICT` and spend nothing.
9.9 `points.spend` SHALL accept only an `item` that exists in the catalog constant at `src/features/points/server/catalog.ts` (planned) and SHALL charge that item's price, never a client-supplied price. (Open question Q4 on catalog contents.)
9.10 Points SHALL NOT be convertible into real-world prizes anywhere in the platform (A6).
9.11 THE SYSTEM SHALL export a `LEDGER_REASONS` constant from `src/features/points/server/ledger.ts` that lists exactly these seven reasons: `daily` and `daily_streak` (daily-dig), `ad_pinned` and `ad_approved` (ad-bounties), `room_answer` and `room_win` (ghost-rooms), and `shop_purchase` (the `points.spend` charge). `earnPoints` and `spendPoints` SHALL reject a `reason` not in it.
9.13 THE SYSTEM SHALL export `earnPoints`, `spendPoints`, `balanceOf`, `pointsEarnedOn`, `LEDGER_REASONS` and the types `Tx` and `LedgerReason` from the feature barrel `src/features/points/index.ts` (planned). Code under `src/features/**` SHALL import them only as `~/features/points` (the `feature-no-deep-imports` rule); `src/server/**` and `scripts/` may import `~/features/points/server/ledger` directly.
9.12 THE SYSTEM SHALL export `pointsEarnedOn(tx, playerId, reasons, utcDate)` next to `earnPoints`. It SHALL return the sum of the player's ledger `delta` values whose `reason` is in `reasons` and whose `created_at` falls on that UTC calendar day (0 when there are none). It is read-only. Ghost-rooms calls it with `room_answer` and `room_win` to cap room points at 3000 per player per UTC day (ghost-rooms R15.8-15.9).

### 10. Environment and documentation

_As a new teammate, I want every variable listed once, so that setup is copy and paste._

10.1 THE SYSTEM SHALL keep the three Supabase variables already in `src/shared/config/env.js`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (browser and server, publishable) and `SUPABASE_SERVICE_ROLE_KEY` (server only, optional, unused by this spec).
10.2 `ADMIN_USER_IDS` and `CRON_SECRET` SHALL stay as they are and SHALL be described in `README.md` with their new meaning (admin ids need a linked account; the secret guards the retention route).
10.3 IF any variable whose name starts with `NEXT_PUBLIC_` contains the service role key THEN `make policy` or a unit test SHALL fail. (Test: the env module never lists `SUPABASE_SERVICE_ROLE_KEY` under `client`.)
10.4 `.env.example` and the README env table SHALL match `env.js` exactly; removing `TRUST_IDENTITY_HEADER` (3.7) updates all three in one task.
10.5 New direct dependencies SHALL have a row in `docs/dependencies.md` in the same commit.

### 11. Local development and verification

_As a developer, I want one documented way to run and test the backend, so that nobody guesses._

11.1 THE SYSTEM SHALL document in `README.md`, in order: `supabase start` (CLI 3.4.0 or newer), copy the URL and anon key from `supabase status`, `docker-compose up -d postgres` for the test database, `make db-migrate`, then the test commands.
11.2 THE SYSTEM SHALL keep `make test-unit` free of any database or Supabase need.
11.3 `*.db.test.ts` files SHALL run against compose Postgres only and SHALL NOT need `supabase start`.
11.4 THE SYSTEM SHALL add `make smoke-realtime` (runs `supabase/smoke/realtime-smoke.mjs`) and `make smoke-rls` (runs `supabase/smoke/rls-smoke.mjs`), each reading `.env`, each exiting non-zero on failure, and each printing the one-line fix when Supabase is not running.
11.5 Local Drizzle migrations SHALL run against both databases with the same command (`make db-migrate` with a different `DATABASE_URL`). After `supabase db reset` the developer re-runs it.
11.6 THE SYSTEM SHALL keep the existing realtime smoke result as the T5 baseline and SHALL NOT change its pass bars.

### 12. Database setup: Drizzle, migrations, drift gate

_As a developer, I want one documented path from `schema.ts` to a migrated database, so that nobody hand-edits a database and CI catches a forgotten migration._

12.1 THE SYSTEM SHALL define every table in `src/server/db/schema.ts` with Drizzle ORM and nowhere else. Only the platform edits that file and `drizzle/` (requirement 6.8).
12.2 WHEN a developer runs `make db-generate` (runs `drizzle-kit generate`, config `drizzle.config.ts`) THE SYSTEM SHALL write a numbered SQL file and snapshot into `drizzle/` (`drizzle/0000_init.sql` exists; the next is `0001_*.sql`). Generated files are committed and never edited after they have been applied anywhere.
12.3 WHEN a developer runs `make db-migrate` (runs `drizzle-kit migrate`) THE SYSTEM SHALL apply the unapplied files in order to the database named by `DATABASE_DIRECT_URL`, else `DATABASE_URL`.
12.4 WHEN `schema.ts` has a change with no matching file in `drizzle/` THE SYSTEM SHALL fail `make db-check` (`scripts/check-migrations.mjs`, tested by `src/server/db/migrations.test.ts`). `make db-check` SHALL need no database.
12.5 THE SYSTEM SHALL run `make db-check` in the local `make verify` and `make check` gates (already so, and in the `lefthook.yml` pre-push hook) and in pull-request CI. `.github/workflows/ci.yml` calls the shared reusable workflow `tanzhongyan-org/.github/.github/workflows/ci.yml` with only `db-setup-command: make db-migrate`, and that workflow's steps are not in this repository, so CI running `make db-check` is not proven; a `db-check` job SHALL be added to `.github/workflows/ci.yml` and made a `needs` of `ci-passed`.
12.6 THE SYSTEM SHALL enable RLS on every table with `.enableRLS()` in `schema.ts` and SHALL define zero policies on `public` tables (requirement 6.2).
12.7 THE SYSTEM SHALL create the append-only trigger on `points_ledger` as a custom Drizzle migration (`drizzle-kit generate --custom`) in `drizzle/`, since a trigger cannot be written in `schema.ts`.
12.8 THE SYSTEM SHALL keep Supabase Realtime policies in `supabase/migrations/` (the existing `20261126094711_ghost_room_realtime_channels.sql`) and SHALL NOT put any statement that touches a `public` table there.
12.9 THE SYSTEM SHALL target databases as follows, with the same commands and a different `DATABASE_URL`: development and `make smoke-rls` use local Supabase Postgres (`postgresql://postgres:postgres@127.0.0.1:54322/postgres`, port from `supabase/config.toml` `[db]`); `make test` and `*.db.test.ts` use compose Postgres (`postgresql://postgres:password@localhost:5432/OddSketch`, from `compose.yaml`). `make test-unit` uses no database.
12.10 THE SYSTEM SHALL NOT use `make db-push` for any shared or CI database (the `no-drizzle-push-in-ci` anti-slop rule already forbids it in CI).
12.11 AFTER `supabase db reset` the developer SHALL re-run `make db-migrate`, because the reset drops Drizzle's tables; `README.md` says so.

### 13. Seed-player marker (removable)

_As the owner, I want fake demo players to be identifiable and deletable, and I want the marker itself to be easy to throw away._

13.1 THE SYSTEM SHALL add `players.is_seed boolean not null default false` and `campaigns.is_seed boolean not null default false`. They mark fake demo players created by seed scripts (the daily-dig seed and ad-bounties `scripts/seed-campaign.ts`) and the demo campaign `scripts/seed-campaign.ts` creates.
13.2 THE SYSTEM SHALL deliver both columns in their own Drizzle migration (`0003_seed_markers`), separate from the core schema migration, so removing them is dropping one migration and two columns.
13.3 THE SYSTEM SHALL NOT read `is_seed` from any request path, router, leaderboard or query. Only seed scripts write it (`true`), and only the cleanup script reads it.
13.4 THE SYSTEM SHALL provide `scripts/unseed.ts` (planned), which deletes players with `is_seed = true` together with their dependent rows (`daily_submissions`, `ad_entries` and their `votes` and `ad_reports`, `ad_reports` and `votes` they made, `points_ledger`, `inventory`), then deletes the remaining `ad_entries` of campaigns with `is_seed = true` (their `votes` and `ad_reports` cascade) and those campaigns. `points_ledger` is append-only (9.1), so the script SHALL, inside one transaction, disable the `points_ledger_append_only` trigger, delete, and re-enable the trigger before commit, and SHALL say so in its header comment. Only `scripts/unseed.ts` does this, and the script SHALL refuse to run (exit 1, nothing deleted) when `NODE_ENV` is `production` or `VERCEL_ENV` is `production` or `preview`.
13.5 WHEN `scripts/unseed.ts` runs twice THE SYSTEM SHALL delete nothing the second time and exit 0.

**Removing `is_seed`:** (1) delete both `isSeed` columns (`players`, `campaigns`) from `schema.ts` and drop them with a new migration (or delete the `seed_markers` migration file if it has not been applied to any shared database); (2) delete `scripts/unseed.ts`; (3) remove the `is_seed: true` write from the seed scripts. Nothing else references it (13.3).

## Assumptions

- **A1.** Linked means `is_anonymous === false` in the verified JWT claims. Why: Supabase sets the claim to true for anonymous users and false once any identity is linked; T3 defines Linked as "Google/Discord linked to the same id". Check it in spike S3 (`tech-stack.md`).
- **A2.** The browser keeps the session in Supabase's default browser storage and sends the access token as a bearer header. Server components calling tRPC have no token and therefore act as no login. Why: avoids `@supabase/ssr` (a new dependency) and every interactive call is made from the browser anyway.
- **A3.** `players.id` has no database foreign key to `auth.users`, because the compose test database has no `auth` schema. The `players` row is created lazily (1.6), not by a trigger on `auth.users`.
- **A4.** Unlisted mutations (`rooms.recordMatch`, `ads.report`, `points.spend`, `admin.*` writes) get 30 per minute. T4 does not give a number.
- **A5.** `ads.report` exists as a `linkedProcedure` route (route table 4.2; linked-only per 4.8). Why: `tech-stack.md` says "Any player can report" and T3c's `admin` has "review reports", but T3c lists no report route.
- **A6.** `admin.seedCampaign` exists, with `advanceCampaign`, `approveAd` and `rejectAd` (confirmed in the owner-approved route table, 2026-11-26). Why: `experience.md` lists "campaign seeding" as an admin job and T6 says campaigns are seeded; T3c lists no route for it.
- **A7.** `players.character` defaults to the string `ghost` until the UI work defines the set.
- **A8.** `daily_submissions.depth` is an integer number of metres; `confidence` is a real in 0 to 1. Rarity maths belongs to daily-dig, which may ask the platform to change the column type. Only the platform writes migrations (7.1); pillar specs do not add their own.
- **A9.** A date column such as `daily_prompts.date` and `daily_submissions.date` is the UTC calendar day (A1 in `decisions.md`: reset at 00:00 UTC).
- **A10.** The in-memory rate limiter is enough while there is one server instance (its own doc comment says so). Deployment is parked, so no shared store is added.

## Open questions

Each has a recommended default that the tasks already follow. The owner can overrule any of them without changing the other requirements.

- **Q1. Drop `TRUST_IDENTITY_HEADER` entirely?** Default: yes, remove it (3.7) and inject sessions in tests. Alternative: keep it for local development only. It touches `src/features/_example`, `src/features/feedback`, `src/app/api/analytics/route.test.ts` and four test files. Not decided in TRACKER.
- **Q2. Who owns the RLS enable: Drizzle or `supabase/migrations/`?** The request proposed `supabase/migrations/`. Default here: Drizzle (`.enableRLS()`), because a Supabase migration runs on `supabase start` before any Drizzle table exists, so it would fail on a fresh machine, and `make db-check` cannot see it. Realtime policies stay in `supabase/migrations/`. T6 only says RLS is on.
- **Q3. Which Supabase database do `make dev` and the app use?** Default: the local Supabase Postgres (port 54322) for dev and `smoke-rls`, the compose Postgres for tests. T5 says compose Postgres is "for tests" only.
- **Q4. Shop catalog contents and prices.** Default: a constant with two placeholder cosmetics (one character, one pen) so Ship item 4 is testable. Real items belong to the UI and economy work; T6 has `inventory` but no catalog.
- **Q5. Who awards points and how many?** Default: pillars call `earnPoints` from their own routes; amounts are theirs. Not in TRACKER.
- **Q6. Supabase Realtime limits for chat and strokes (T4).** Default: not built here. Verify the local and hosted per-channel and per-second limits, and record the result in `README.md`. Client throttles belong to ghost-rooms.
- **Q8. Who creates tomorrow's `daily_prompts` row, and when?** Default: daily-dig creates the day's row on first read (no cron job). T13 (prompt themes) is Agreed.
- **Q10. Is any page other than `ads.list` public?** T3 says "public pages only" without naming them. Default: `ads.list` is the only public route; the home hub reads `daily.today` as a guest.

## Decided by owner 2026-11-26

These were open in the first draft and are closed by the cross-spec review.

- **Reports storage (was Q7).** The platform adds `ad_reports (ad_id, reporter_id)` with a unique pair (requirement 6). Ad-bounties does not add it.
- **`fast-check` (was Q9).** Approved. Platform task 1 adds it (dev dependency plus a `docs/dependencies.md` row). Other specs only list "needs platform task 1".
- **`points.balance` level.** Protected, so guests can read their balance (requirement 4.7).
- **Route names and folders, one limits set, schema ownership.** Requirements 4, 5 and 6.8.
- **Deadline.** Kiroween submission is 2026-12-04 14:00 PT.
