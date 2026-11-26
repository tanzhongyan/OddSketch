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
- Existing exports keep working: `publicProcedure`, `protectedProcedure`, `adminProcedure`, `rateLimit`, `cronAuthorized`.

## Requirements

### 1. Identity comes from a verified Supabase token

_As a player, I want my identity to be proven by my Supabase session, so that nobody can act as me by sending a header._

1.1 WHEN a request carries `Authorization: Bearer <access token>` and the token verifies against the Supabase project THE SYSTEM SHALL resolve a session `{ id, role, linked }` where `id` is the token's `sub`.
1.2 IF the token is missing, malformed, expired, signed by another project or fails verification THEN THE SYSTEM SHALL resolve no session (null) and SHALL NOT throw.
1.3 THE SYSTEM SHALL NOT read `x-user-id`, `x-user-role` or any other request header as identity.
1.4 WHEN `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` is unset in development or test THE SYSTEM SHALL resolve no session for every request.
1.5 IF `NODE_ENV` is `production` (outside `next build`) or `VERCEL_ENV` is `production` or `preview` and either variable in 1.4 is unset THEN THE SYSTEM SHALL fail at boot with a message naming the variable.
1.6 WHEN a session is resolved for a player with no `players` row THE SYSTEM SHALL create the row once, with a generated handle (A12, for example "Moody Teapot 4821") and no linked provider, and SHALL leave an existing row untouched.
1.7 WHEN a verified token shows the player is linked and the `players` row has no linked provider THE SYSTEM SHALL store the provider name on the row.

### 2. Guest on first load, linking keeps the id

_As a first-time visitor, I want to play without pressing anything, and later save my progress, so that signing in never resets me._

2.1 WHEN the app loads in the browser and no Supabase session exists THE SYSTEM SHALL sign in anonymously without any user action and without showing a screen.
2.2 WHEN a session already exists in the browser THE SYSTEM SHALL reuse it and SHALL NOT create a second anonymous user.
2.3 WHEN the player links Google or Discord THE SYSTEM SHALL use identity linking on the current anonymous user so that `sub` is unchanged afterwards (A3).
2.4 WHILE a browser session exists THE SYSTEM SHALL attach its current access token as `Authorization: Bearer` on every tRPC request, including after a token refresh.
2.5 IF anonymous sign-in fails THEN THE SYSTEM SHALL leave the app usable for public pages and SHALL expose the failure to the caller of the bootstrap function instead of retrying in a loop.
2.6 THE SYSTEM SHALL expose the sign-in, link and bootstrap behaviour as plain functions in `src/features/auth/` (planned) and SHALL NOT include any component.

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

4.1 THE SYSTEM SHALL register routers `daily`, `rooms`, `ads`, `votes`, `points` and `admin` in `src/server/api/root.ts`, each in `src/features/<name>/server/router.ts`.
4.2 THE SYSTEM SHALL declare the procedures and auth levels in the table below, each with a rate-limit class from requirement 5.
4.3 WHILE a route's owning spec has not been built THE SYSTEM SHALL answer that route with `NOT_IMPLEMENTED`, and SHALL still apply auth and rate limit first, so the guards are testable now.
4.4 Room play (strokes, guesses, chat) SHALL NOT go over tRPC (T3c, T7).

| Route                 | Kind     | Level     | Limit class | Body owned by               |
| --------------------- | -------- | --------- | ----------- | --------------------------- |
| `daily.today`         | query    | protected | read        | daily-dig                   |
| `daily.submit`        | mutation | protected | dailySubmit | daily-dig                   |
| `daily.rarity`        | query    | protected | read        | daily-dig                   |
| `rooms.create`        | mutation | protected | roomCreate  | ghost-rooms                 |
| `rooms.recordResult`  | mutation | protected | write       | ghost-rooms                 |
| `ads.list`            | query    | public    | read        | ad-bounties                 |
| `ads.submit`          | mutation | linked    | adSubmit    | ad-bounties                 |
| `ads.report`          | mutation | protected | write       | ad-bounties (Assumption A5) |
| `votes.duel`          | query    | linked    | read        | ad-bounties                 |
| `votes.cast`          | mutation | linked    | vote        | ad-bounties                 |
| `points.balance`      | query    | linked    | read        | platform (req. 9)           |
| `points.spend`        | mutation | linked    | write       | platform (req. 9)           |
| `admin.hideAd`        | mutation | admin     | write       | ad-bounties                 |
| `admin.reviewReports` | query    | admin     | read        | ad-bounties                 |
| `admin.seedCampaign`  | mutation | admin     | write       | ad-bounties (Assumption A6) |

`points.balance` and `points.spend` are the only routes whose bodies the platform writes, because they sit on the ledger.

### 5. Rate limits (T4)

_As the operator, I want per-player limits on every route, so that one client cannot flood the database._

5.1 THE SYSTEM SHALL limit per caller id (client IP when there is no session) with `src/server/api/rate-limit.ts` as follows: dailySubmit 10 per minute; vote 30 per minute; adSubmit 5 per hour; roomCreate 10 per 10 minutes; read 120 per minute.
5.2 All routes of class `read` SHALL share one bucket per caller, not one bucket per route.
5.3 Routes of class `write` (unlisted in T4) SHALL be limited to 30 per minute per caller. (Assumption A4.)
5.4 IF a caller exceeds a limit THEN THE SYSTEM SHALL reject with `TOO_MANY_REQUESTS` before running the route body.
5.5 THE SYSTEM SHALL apply the limit after authentication so the key is the player id, not the shared IP.
5.6 Chat and stroke traffic is outside tRPC. This spec records the Supabase Realtime limit check as a manual verification step in `README.md` and SHALL NOT claim it is covered (T4: "still to verify"; Open question Q6).

### 6. Schema and row-level security (T6)

_As a pillar builder, I want the tables to exist with their constraints, so that I never design storage._

6.1 THE SYSTEM SHALL define the tables below in `src/server/db/schema.ts`, keeping the template tables `webhook_events` and `feedback`.
6.2 THE SYSTEM SHALL enable row-level security on every table in the `public` schema and SHALL create no policy on any of them.
6.3 IF a client uses the Supabase public API with the anon key, or with a signed-in anonymous or linked user's token, THEN THE SYSTEM SHALL return no rows from, and refuse writes to, every `public` table.
6.4 THE SYSTEM SHALL reach the database only through Drizzle on the server connection (`DATABASE_URL`), which uses a role that skips RLS.
6.5 THE SYSTEM SHALL enforce uniqueness in the database, not in application code, for: one `daily_submissions` row per player and date; one `rooms` row per code; one `votes` row per voter and pair; one `inventory` row per player and item; one `daily_prompts` row per date.
6.6 THE SYSTEM SHALL index `daily_submissions` on `(date, label)` so a label tally is a count query. No tally table exists.
6.7 THE SYSTEM SHALL NOT store chat messages (data map: "Not stored; realtime broadcast only").

| Table               | Key fields                                                                                                                                                                          | Constraints                                                                                                  | Retention                                          |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| `players`           | `id` uuid = Supabase user id; `handle`; `character`; `linked_provider` (null for guests); `created_at`                                                                              | primary key `id`                                                                                             | until account deletion                             |
| `daily_prompts`     | `date` (UTC day); `category`; `classes` (list of QuickDraw class names)                                                                                                             | primary key `date`                                                                                           | forever                                            |
| `daily_submissions` | `id`; `player_id`; `date`; `label`; `confidence`; `depth`; `strokes` (nullable `jsonb`); `created_at`                                                                               | unique `(player_id, date)`; index `(date, label)`; foreign key to `players`                                  | `strokes` set null after 30 days; row kept forever |
| `rooms`             | `code` (4 letters A-Z); `host_id`; `settings` `jsonb`; `visibility` (`public` or `private`); `last_activity_at`; `created_at`                                                       | unique `code`; check `code ~ '^[A-Z]{4}$'`                                                                   | deleted 24 hours after `last_activity_at`          |
| `match_results`     | `id`; `room_code` (no foreign key); `standings` `jsonb` (player id, points, place); `created_at`                                                                                    | none beyond the key                                                                                          | deleted after 30 days                              |
| `campaigns`         | `id`; `brand`; `brief`; `link`; `prize`; `starts_at`; `ends_at`; `slots`                                                                                                            | check `ends_at > starts_at`                                                                                  | forever                                            |
| `ad_entries`        | `id`; `campaign_id`; `player_id`; `strokes` `jsonb`; `moderation_state` (`pending`, `approved`, `rejected`, `hidden`); `elo` (default 1000); `pinned` (default false); `created_at` | foreign keys to `campaigns` and `players`                                                                    | deleted after 90 days unless `pinned`              |
| `votes`             | `id`; `campaign_id`; `voter_id`; `ad_low_id`; `ad_high_id`; `winner_id`; `created_at`                                                                                               | unique `(voter_id, ad_low_id, ad_high_id)`; check `ad_low_id < ad_high_id` and `winner_id` is one of the two | deleted 30 days after the campaign's `ends_at`     |
| `points_ledger`     | `id` (identity); `player_id`; `delta` (integer, not 0); `reason`; `ref_key` (nullable); `created_at`                                                                                | append-only; unique `(player_id, reason, ref_key)` where `ref_key` is not null                               | forever                                            |
| `inventory`         | `id`; `player_id`; `item`; `created_at`                                                                                                                                             | unique `(player_id, item)`                                                                                   | forever                                            |

### 7. Migration ownership and the RLS check

_As the backend owner, I want one place per kind of change, so that a fresh machine reproduces the database._

7.1 Drizzle SHALL own every table, column, index, constraint, trigger (as custom SQL in `drizzle/`) and the RLS enable (`.enableRLS()`), so `make db-check` detects drift.
7.2 `supabase/migrations/` SHALL hold only statements that need Supabase-only schemas or roles: Realtime policies today, and nothing that references a `public` table. (Deviates from the proposal in the work request; Open question Q2.)
7.3 THE SYSTEM SHALL provide `supabase/smoke/rls-smoke.mjs` (planned) which, against local Supabase, proves: (a) the connection role in `DATABASE_URL` has `rolbypassrls` or `rolsuper`; (b) a row inserted through that connection is readable through it; (c) the same row is not returned by the public API as an anonymous guest; (d) an insert through the public API as that guest fails; (e) every `public` table has `relrowsecurity` true and `pg_policies` has no `public` rows.
7.4 THE SYSTEM SHALL provide a database test `src/server/db/rls.db.test.ts` (planned) that asserts (e) against the compose Postgres, so the check also runs in `make test`.
7.5 IF a table is added to `schema.ts` without `.enableRLS()` THEN the test in 7.4 SHALL fail.

### 8. Retention cleanup (T6)

_As the operator, I want expired data removed on a schedule, so that the data map is true without manual work._

8.1 THE SYSTEM SHALL provide `runRetention(db, now)` in `src/server/retention.ts` (planned) that applies, in one call: set `daily_submissions.strokes` to null where older than 30 days; delete `rooms` whose `last_activity_at` is older than 24 hours; delete `match_results` older than 30 days; delete unpinned `ad_entries` older than 90 days; delete `votes` whose campaign ended more than 30 days ago.
8.2 `runRetention` SHALL return how many rows each rule changed, and SHALL be safe to run twice in a row (the second run changes nothing).
8.3 `runRetention` SHALL NOT touch `daily_submissions` rows (only the `strokes` column), `players`, `points_ledger`, `inventory`, `campaigns`, `daily_prompts` or pinned ads.
8.4 THE SYSTEM SHALL expose it at `GET /api/cron/retention` (planned) guarded by `cronAuthorized` from `src/server/cron.ts`, answering 401 with `unauthorized()` otherwise.
8.5 IF one rule fails THEN THE SYSTEM SHALL still run the other rules, report the failure in the response body, and answer 500.
8.6 THE SYSTEM SHALL NOT register a scheduler (no `vercel.json` cron entry): hosting is parked (T12). `README.md` SHALL say how to call the route by hand.

### 9. Points ledger

_As a player, I want my points to be correct, so that I can trust what I can buy._

9.1 THE SYSTEM SHALL treat `points_ledger` as append-only: the database SHALL reject `update` and `delete` on it, including from the server role.
9.2 A player's balance SHALL be the sum of their `delta` values, computed on read. No balance column exists.
9.3 THE SYSTEM SHALL provide `earnPoints(tx, { playerId, amount, reason, refKey? })` for pillars to award points. `amount` SHALL be a positive integer.
9.4 WHEN `earnPoints` is called twice with the same `playerId`, `reason` and non-null `refKey` THE SYSTEM SHALL record one row and return the same result both times.
9.5 THE SYSTEM SHALL provide `spendPoints(tx, { playerId, cost, reason, refKey? })` that, in one transaction, locks the player's `players` row, reads the balance, and inserts a negative-delta row only when balance is at least `cost`.
9.6 IF the balance is lower than `cost` THEN `spendPoints` SHALL insert nothing and return `{ ok: false, balance }`.
9.7 For any sequence of earns and spends, including spends running at the same time, THE SYSTEM SHALL keep every player's balance at or above 0 (T10, property P1).
9.8 WHEN `points.spend` succeeds THE SYSTEM SHALL record the ledger row and the `inventory` row in the same transaction. IF the player already owns the item THEN THE SYSTEM SHALL reject with `CONFLICT` and spend nothing.
9.9 `points.spend` SHALL accept only an `item` that exists in the catalog constant at `src/features/points/server/catalog.ts` (planned) and SHALL charge that item's price, never a client-supplied price. (Open question Q4 on catalog contents.)
9.10 Points SHALL NOT be convertible into real-world prizes anywhere in the platform (A6).

### 10. Environment and documentation

_As a new teammate, I want every variable listed once, so that setup is copy and paste._

10.1 THE SYSTEM SHALL keep the three Supabase variables already in `src/shared/config/env.js`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (browser and server, publishable) and `SUPABASE_SERVICE_ROLE_KEY` (server only, optional, unused by this spec).
10.2 `ADMIN_USER_IDS` and `CRON_SECRET` SHALL stay as they are and SHALL be described in `README.md` with their new meaning (admin ids need a linked account; the secret guards the retention route).
10.3 IF any variable whose name starts with `NEXT_PUBLIC_` contains the service role key THEN `make policy` or a unit test SHALL fail. (Test: the env module never lists `SUPABASE_SERVICE_ROLE_KEY` under `client`.)
10.4 `.env.example` and the README env table SHALL match `env.js` exactly; removing `TRUST_IDENTITY_HEADER` (3.7) updates all three in one task.
10.5 New direct dependencies SHALL have a row in `docs/dependencies.md` in the same commit.

### 11. Local development and verification

_As a developer, I want one documented way to run and test the backend, so that nobody guesses._

11.1 THE SYSTEM SHALL document in `README.md`, in order: `supabase start` (CLI 3.4.0 or newer), copy the URL and anon key from `supabase status`, `docker compose up -d postgres` for the test database, `make db-migrate`, then the test commands.
11.2 THE SYSTEM SHALL keep `make test-unit` free of any database or Supabase need.
11.3 `*.db.test.ts` files SHALL run against compose Postgres only and SHALL NOT need `supabase start`.
11.4 THE SYSTEM SHALL add `make smoke-realtime` (runs `supabase/smoke/realtime-smoke.mjs`) and `make smoke-rls` (runs `supabase/smoke/rls-smoke.mjs`), each reading `.env`, each exiting non-zero on failure, and each printing the one-line fix when Supabase is not running.
11.5 Local Drizzle migrations SHALL run against both databases with the same command (`make db-migrate` with a different `DATABASE_URL`). After `supabase db reset` the developer re-runs it.
11.6 THE SYSTEM SHALL keep the existing realtime smoke result as the T5 baseline and SHALL NOT change its pass bars.

## Assumptions

- **A1.** Linked means `is_anonymous === false` in the verified JWT claims. Why: Supabase sets the claim to true for anonymous users and false once any identity is linked; T3 defines Linked as "Google/Discord linked to the same id". Check it in spike S3 (`tech-stack.md`).
- **A2.** The browser keeps the session in Supabase's default browser storage and sends the access token as a bearer header. Server components calling tRPC have no token and therefore act as no login. Why: avoids `@supabase/ssr` (a new dependency) and every interactive call is made from the browser anyway.
- **A3.** `players.id` has no database foreign key to `auth.users`, because the compose test database has no `auth` schema. The `players` row is created lazily (1.6), not by a trigger on `auth.users`.
- **A4.** Unlisted mutations (`rooms.recordResult`, `ads.report`, `points.spend`, `admin.*`) get 30 per minute. T4 does not give a number.
- **A5.** `ads.report` exists as a `protectedProcedure` route. Why: `tech-stack.md` says "Any player can report" and T3c's `admin` has "review reports", but T3c lists no report route.
- **A6.** `admin.seedCampaign` exists. Why: `experience.md` lists "campaign seeding" as an admin job and T6 says campaigns are seeded; T3c lists no route for it.
- **A7.** `players.character` defaults to the string `ghost` until the UI work defines the set.
- **A8.** `daily_submissions.depth` is an integer number of metres; `confidence` is a real in 0 to 1. Rarity maths belongs to daily-dig, which may change the column type through its own migration.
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
- **Q7. Reports storage.** T6 has no reports table, but "3 reports auto-hide" (A5 in `decisions.md`) needs one. Default: ad-bounties adds `ad_reports (ad_id, reporter_id)` with a unique pair in its own spec; this spec leaves `ads.report` as a stub.
- **Q8. Who creates tomorrow's `daily_prompts` row, and when?** Default: daily-dig, as its own cron route using the same guard. T13 (prompt themes) is Open.
- **Q9. Who adds `fast-check`?** Canvas-engine also needs it (T10). Default: whichever spec is built first; task 1 here checks `package.json` and adds it only if missing.
- **Q10. Is any page other than `ads.list` public?** T3 says "public pages only" without naming them. Default: `ads.list` is the only public route; the home hub reads `daily.today` as a guest.
