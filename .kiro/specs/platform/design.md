# Design: Platform

Requirements are in `.kiro/specs/platform/requirements.md`; numbers like 3.2 cite it.

## Approaches

The choices below follow Assumptions A1 to A3 in the requirements.

### Auth transport

| Option                                                                                                          | Trade-off                                                                                                                                        |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Bearer token from `@supabase/supabase-js` in browser storage, verified on the server with `auth.getClaims()` | No new dependency. Server components get no identity. Verification can run without a network call when the project uses asymmetric signing keys. |
| 2. Cookies via `@supabase/ssr`                                                                                  | Server components see the user. New dependency and a cookie-refresh middleware.                                                                  |
| 3. Keep the header placeholder behind a flag                                                                    | Fails T3b ("replace").                                                                                                                           |

Picked 1. Every interactive call is made from the browser, and the one thing option 2 buys (server-rendered identity) nothing in `experience.md` needs. Revisit if a page must render per-player HTML on the server.

### Migration ownership

| Option                                                                                               | Trade-off                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Drizzle owns tables, triggers and `.enableRLS()`; `supabase/migrations/` holds no table statement | One ordering. `make db-check` catches a table with RLS forgotten only through the test in 7.4.                                                                          |
| 2. Drizzle owns tables; `supabase/migrations/` owns RLS enables                                      | `supabase start` applies its migrations on an empty database before Drizzle has made the tables, so it fails on a fresh machine. Drift is invisible to `make db-check`. |

Picked 1.

### Spend atomicity

| Option                                                                                             | Trade-off                                                                         |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 1. Transaction with `select ... for update` on the player's `players` row, then conditional insert | Plain SQL, works on compose Postgres, serialises only one player's spends.        |
| 2. Constraint trigger rejecting any insert that makes the sum negative                             | Strongest, but custom SQL that duplicates the rule and needs its own lock anyway. |
| 3. Serializable isolation with retry                                                               | Needs retry plumbing.                                                             |

Picked 1. Option 2 can be added later without changing callers.

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>supabase-js session] -- Bearer token --> T[tRPC /api/trpc]
  T --> A[getServerSession<br/>getClaims]
  A --> P[procedure level<br/>public / protected / linked / admin]
  P --> L[rateLimit class]
  L --> H[route body<br/>pillar specs]
  H --> D[(Postgres via Drizzle<br/>RLS on, no policies)]
  C[GET /api/cron/retention<br/>GET /api/cron/class-status] --> D
```

## Auth

Files (all under `src/`):

| File                                | Role                                                                                               |
| ----------------------------------- | -------------------------------------------------------------------------------------------------- |
| `server/auth/index.ts` (modify)     | `getServerSession(headers)`, `sessionFromClaims`, `SessionUser`                                    |
| `server/auth/verify.ts` (planned)   | `verifyAccessToken(token): Promise<Claims \| null>`, the only file that calls Supabase             |
| `server/auth/players.ts` (planned)  | `ensurePlayer(db, session, provider)`, `generateHandle(random)`                                    |
| `features/auth/client.ts` (planned) | `getSupabaseBrowserClient()`, `ensureGuestSession()`, `linkProvider(provider)`, `getAccessToken()` |
| `trpc/react.tsx` (modify)           | `headers()` adds `Authorization: Bearer` when a token exists                                       |

Shapes:

```ts
export interface SessionUser {
  id: string;
  linked: boolean;
  provider: string | null; // last non-anonymous entry of app_metadata.providers when linked (1.7)
}
export interface Claims {
  sub: string;
  is_anonymous?: boolean;
  app_metadata?: { providers?: string[] };
}
export function sessionFromClaims(claims: Claims): SessionUser;
export type LinkProvider = "google" | "discord";
```

Behaviour:

- `getServerSession` reads `Authorization`, strips `Bearer `, calls `verifyAccessToken`, then `sessionFromClaims`. Every failure path returns null.
- `verifyAccessToken` builds one server client with `createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })` and calls `auth.getClaims(token)`. The server client uses the anon key, never the service role key. If either env var is missing it returns null.
- `sessionFromClaims`: `linked = claims.is_anonymous === false`. The session carries no role: `adminProcedure` reads the `admin_allowlist` table on each call (3.3; [admin-access](../admin-access/requirements.md)).
- Players row (1.6, 1.7): the shared procedure base runs `ensurePlayer` after a session resolves, guarded by a bounded in-process `Set` of ids already seen (cleared when it reaches 10 000 ids), so the common request does no write. The statement is `insert ... on conflict (id) do nothing`; the provider update runs only when the session is linked and the row's provider is null. Linked provider is the last entry of `app_metadata.providers` that is not `anonymous` (A1; confirm in S3).
- Browser: `ensureGuestSession()` calls `auth.getSession()`; if none, `auth.signInAnonymously()`. `linkProvider` calls `auth.linkIdentity({ provider, options: { redirectTo } })`. Both return `{ ok: true } | { ok: false, message }`; neither retries. `supabase/config.toml` already has `enable_anonymous_sign_ins = true` and `enable_manual_linking = true`; the Google and Discord blocks stay `enabled = false` until real OAuth apps exist, so linking cannot be exercised end to end locally. Only the claim mapping is unit-tested; linking itself is a manual check for spike S3.
- Env guard (1.5) goes in the existing server-only block at the bottom of `src/shared/config/env.js`, replacing the `TRUST_IDENTITY_HEADER` guard.

### Procedure levels

In `src/server/api/trpc.ts`:

```ts
export const publicProcedure;     // unchanged
export const protectedProcedure;  // + ensurePlayer; UNAUTHORIZED without session
export const linkedProcedure;     // protected + FORBIDDEN "Link your account to do this" unless session.linked
export const adminProcedure;      // NOT_FOUND unless the caller is on admin_allowlist (admin-access)
```

`adminProcedure` is built by [admin-access](../admin-access/requirements.md) on top of `protectedProcedure`. A caller who is not an admin, including a guest, gets `NOT_FOUND`, so the route looks absent.

### Rate-limit classes

`src/server/api/rate-limit.ts` exports `limits`, built once at module load, so every route using a class shares one bucket per caller (5.2). To avoid an import cycle (`trpc.ts` imported `rate-limit.ts`, and `limits` needs the tRPC middleware builder), the `rateLimit(opts)` factory moves from `trpc.ts` into `rate-limit.ts`, and `trpc.ts` exports `middleware = t.middleware` and stops importing `rate-limit.ts`. `rate-limit.ts` then imports `middleware` from `trpc.ts`, so its unit test now loads `trpc.ts` (and `~/server/db`, which only builds a lazy `postgres` client); `make test-unit` already sets a dummy `DATABASE_URL`. This is the one set for all specs; pillars use `.use(limits.x)` only (5.7).

```ts
export const limits = {
  dailySubmit: rateLimit({ limit: 10, windowMs: 60_000, keyPrefix: "daily.submit" }),
  vote: rateLimit({ limit: 30, windowMs: 60_000, keyPrefix: "vote" }),
  adSubmit: rateLimit({ limit: 5, windowMs: 3_600_000, keyPrefix: "ad.submit" }),
  roomCreate: rateLimit({ limit: 10, windowMs: 600_000, keyPrefix: "room.create" }),
  read: rateLimit({ limit: 120, windowMs: 60_000, keyPrefix: "read" }),
  write: rateLimit({ limit: 30, windowMs: 60_000, keyPrefix: "write" }),
} as const;
```

When `limiter.check` refuses, `rateLimit` throws `new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many requests", cause: new RateLimitError(retryAfterSeconds) })` with the limiter's own `retryAfterSeconds`, and the `errorFormatter` in `trpc.ts` copies it to `shape.data.retryAfterSeconds` when the cause is a `RateLimitError` (5.4). Clients read `error.data.retryAfterSeconds`.

A route declares `linkedProcedure.use(limits.vote).input(...)`. Order matters: the limit is `.use`d after the auth procedure so `ctx.ownerId` is the player id (5.5). shortcut: the limiter is in-memory per process; replace it with a shared-store `RateLimiter` when more than one server instance runs (A10).

## Router skeleton

Each router file exports its router built with `createTRPCRouter`, at the paths in requirement 4.1: `daily` in `src/features/daily-dig/server/router.ts`, `rooms` in `src/features/ghost-rooms/server/router.ts`, `ads`, `votes` and `admin` in `src/features/ad-bounties/server/{ads,votes,admin}-router.ts`, `points` in `src/features/points/server/router.ts`. `root.ts` imports and registers all six under the export names `dailyRouter`, `roomsRouter`, `adsRouter`, `votesRouter`, `adminRouter` and `pointsRouter` (4.1); pillars keep those names and never edit `root.ts`. A skeleton route is:

```ts
today: protectedProcedure.use(limits.read).query(() => notImplemented("daily-dig")),
```

`notImplemented(owner: string): never` (in `src/server/api/not-implemented.ts`, planned) throws `TRPCError({ code: "NOT_IMPLEMENTED", message: "Owned by the <owner> spec" })`. Pillar specs replace the body and add `.input()`. The table in requirements 4.2 is the contract (21 routes). `daily.labelRarity`'s stub is typed to return `number | null`. `points.balance` (protected) and `points.spend` (linked) are real (below). The template's `_example` and `feedback` routers stay registered.

## Schema and RLS

Tables live in `src/server/db/schema.ts` using the existing `pgTable((d) => ...)` style and are enabled for RLS with `.enableRLS()`, including the template tables `webhook_events`, `feedback` and `examples`. Types: `players.id` and every `player_id`, `voter_id`, `host_id` are `uuid`; `campaigns.id` and `ad_entries.id` are `uuid().defaultRandom().primaryKey()` (ad-bounties uses them as string pair keys and in routes, and checks `ad_low_id < ad_high_id` on them); other surrogate keys use `generatedByDefaultAsIdentity()` like the template; `points_ledger.id` is `bigint`. `daily_submissions.stratum` is `text not null` and holds the daily-dig band name, so daily-dig never rebuilds a band from `depth`. Checks use Drizzle's `check()` helper. `rooms.code` is `char(4)`. The tables and extra columns are exactly those of the table in requirement 6, including the columns the three pillar specs asked for: `daily_prompts.theme_id/prompt/challenge/classes`, `daily_submissions.valid` with two partial indexes, `match_results.match_id/ended_at/winner_id`, `campaigns.status/voting_ends_at`, `ad_entries.pin_rank` with unique `(campaign_id, player_id)`, and `ad_reports`. `class_outcomes_daily` has primary key `(label, day)` with three non-negative integer counters defaulting to 0, so the daily and rooms routers record an outcome with one `insert ... on conflict do update set <counter> = <counter> + 1`. `class_pool.status` is a Postgres enum (`active`, `promoted`, `demoted`, `retired`) because the set is fixed by [recognition-and-confirm](../recognition-and-confirm/requirements.md), with `pinned` default false and `status` default `active`. `campaigns.status` and `ad_entries.moderation_state` are `varchar` with a `check` listing the allowed values, not Postgres enums, so a later value is a one-line migration.

Custom SQL migration (generated with `drizzle-kit generate --custom`, file `drizzle/<n>_points_ledger_append_only.sql`): a `before update or delete` trigger on `points_ledger` raising an exception. A trigger cannot be expressed in `schema.ts`; `make db-check` keeps passing because the check compares the table snapshot only.

Why no policy: with RLS enabled and no policy, the `anon` and `authenticated` roles Supabase's API uses see zero rows and every write is refused (6.3). The Drizzle connection is the `postgres` role, which owns the tables and has `BYPASSRLS` on Supabase's database (7.3 checks this rather than assuming it). The compose database's `postgres` user is a superuser, so tests behave the same way.

### How it is verified (7.3, 7.4)

`supabase/smoke/rls-smoke.mjs`, run by `make smoke-rls`:

1. Open `postgres` (already a dependency) on `DATABASE_URL`; query `select rolbypassrls or rolsuper from pg_roles where rolname = current_user`; expect true.
2. Query `pg_tables`/`pg_class` for every `public` table; expect `relrowsecurity` true; query `pg_policies` where `schemaname = 'public'`; expect zero rows.
3. Insert one `players` row through the connection; read it back through the connection (visible).
4. `createClient(url, anonKey)`, `signInAnonymously()`, `from('players').select()`: expect `data` empty or an error, and never the row from step 3. `from('players').insert(...)`: expect an error.
5. Delete the row; print one line per check; exit 1 on any failure.

`src/server/db/rls.db.test.ts` repeats step 2 only, against compose Postgres.

## Database setup

One path from `schema.ts` to a database (requirement 12):

```text
edit src/server/db/schema.ts
  -> make db-generate    drizzle-kit generate -> drizzle/0001_*.sql + drizzle/meta/   (0000_init.sql exists)
  -> make db-migrate     drizzle-kit migrate  -> applies to DATABASE_DIRECT_URL ?? DATABASE_URL
  -> make db-check       scripts/check-migrations.mjs: fails if schema.ts differs from drizzle/ (no database needed)
```

| Command            | Targets                                 | Notes                                                                                                              |
| ------------------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `make db-generate` | files only                              | commit the SQL and `drizzle/meta/`                                                                                 |
| `make db-migrate`  | whichever database `DATABASE_URL` names | dev: local Supabase `127.0.0.1:54322`; tests: compose `localhost:5432/OddSketch`; re-run after `supabase db reset` |
| `make db-check`    | none                                    | part of `make verify`, `make check`, and the `lefthook.yml` pre-push hook                                          |
| `make db-push`     | never used on shared databases          | `no-drizzle-push-in-ci` forbids it in CI                                                                           |

Ownership: Drizzle owns tables, columns, indexes, checks, foreign keys and `.enableRLS()`. Triggers are custom SQL files made with `drizzle-kit generate --custom` (the append-only `points_ledger` trigger, `drizzle/0002_points_ledger_append_only.sql`). `supabase/migrations/` holds no statement that touches a `public` table.

CI: `.github/workflows/ci.yml` is a thin caller of the shared workflow `tanzhongyan-org/.github/.github/workflows/ci.yml@770874f...` with `db-setup-command: make db-migrate`; that workflow is outside this repository, so whether it runs `make db-check` cannot be read here. `.github/workflows/self-test.yml` runs `make check` (which includes `db-check`) but is the template's self-test. The plan adds a job `db-check` (checkout, `bun install --frozen-lockfile`, `make db-check`) to `ci.yml` and lists it in `ci-passed`'s `needs`.

## Retention

`src/server/retention.ts` (planned):

```ts
export interface RetentionReport {
  strokesCleared: number;
  roomsDeleted: number;
  matchResultsDeleted: number;
  adsDeleted: number;
  votesDeleted: number;
  classOutcomesDeleted: number;
  errors: Record<string, string>; // rule name -> message; empty on success (8.5)
}
export async function runRetention(db: Db, now: Date): Promise<RetentionReport>;
```

Six statements, each independent (each in its own `try/catch`, a failure goes into `errors` and the route answers 500) and each taking `now` as a parameter so tests control time. The same file exports `releaseExpiredRoomCode(tx: Tx | Db, code: string, now: Date): Promise<boolean>`, which deletes the `rooms` row with that code only when `last_activity_at < now - 24 h` and returns whether it deleted (6.9); ghost-rooms calls it before inserting a room. Cut-offs are strict: a row exactly 30 days old stays. `votes` uses a join on `campaigns.voting_ends_at < now - 30 days`; `match_results` uses `ended_at`; `class_outcomes_daily` uses `day < (now - 90 days)::date`. Deleting an `ad_entries` row cascades to the `votes` and `ad_reports` that reference it (foreign keys `on delete cascade`). The route `src/app/api/cron/retention/route.ts` (planned) is `GET`, checks `cronAuthorized(request)`, calls `runRetention(db, new Date())`, and returns the report as JSON. `Db` is `typeof db` from `src/server/db`.

## Class pool job

`src/server/class-pool.ts` (planned):

```ts
export async function recomputeClassStatuses(db: Db, now: Date): Promise<{ changed: number }>;
```

One query sums `confirmed`, `timed_out` and `rejected` per label over `day >= (now - 30 days)::date`. For each `class_pool` row with `pinned = false`, the function calls the pure `nextClassStatus({ attempts, confirmed, current, isFallback })` from `packages/shared/contract` and updates the row only when the status differs. The thresholds (`CLASS_MIN_SAMPLE`, `CLASS_DEMOTE_BELOW`, `CLASS_RETIRE_BELOW`, `CLASS_PROMOTE_ABOVE`) and `FALLBACK_CLASSES` live in that package, so the job holds no rule of its own. The route `src/app/api/cron/class-status/route.ts` (planned) is `GET`, checks `cronAuthorized(request)`, calls the function and returns `{ changed }`. `vercel.json` lists both cron routes once a day (8.6).

## Points

`src/features/points/server/ledger.ts` (planned):

```ts
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export async function balanceOf(tx: Tx | Db, playerId: string): Promise<number>;
export async function earnPoints(
  tx: Tx,
  a: { playerId: string; amount: number; reason: string; refKey?: string },
): Promise<{ inserted: boolean }>;
export async function spendPoints(
  tx: Tx,
  a: { playerId: string; cost: number; reason: string; refKey?: string },
): Promise<{ ok: true; balance: number } | { ok: false; balance: number }>;
```

- `earnPoints` throws on a non-positive or non-integer `amount`. With a `refKey` it uses `on conflict do nothing` on the unique index, so a retry is a no-op (9.4).
- `spendPoints` runs `select id from players where id = $1 for update`, then `balanceOf`, then inserts `delta = -cost` only if `balance >= cost`. Callers pass the same `tx` so inventory and ledger commit together (9.8). Throws on a non-positive or non-integer `cost`.
- `points.balance` (protected, so guests can read it) returns `{ balance }`. `points.spend` takes `{ item: z.string() }`, looks up `catalog[item]` (unknown: `BAD_REQUEST`), runs one transaction calling `spendPoints` then inserting `inventory`; unique violation maps to `CONFLICT` (9.8, 9.9); insufficient balance maps to `BAD_REQUEST` with message `Not enough points`.
- `LEDGER_REASONS` is a `const` tuple exported from `ledger.ts` and is exactly `daily`, `daily_streak`, `ad_pinned`, `ad_approved`, `room_answer`, `room_win`, `shop_purchase` (9.11); `points.spend` uses `shop_purchase`. `earnPoints` and `spendPoints` throw on a reason outside it.
- `pointsEarnedOn(tx: Tx | Db, playerId, reasons: readonly LedgerReason[], utcDate: string): Promise<number>` is exported beside `earnPoints`: `select coalesce(sum(delta), 0)` from `points_ledger` where `player_id` matches, `reason` is in `reasons` and `created_at >= utcDate 00:00Z and < next day 00:00Z`. Read-only, no lock (9.12). Ghost-rooms caps room points at 3000 per player per UTC day with it.
- `catalog.ts` is `Record<string, { price: number }>` with two placeholder entries (Q4): `ghost-hat-classic` at 100 and `pen-neon` at 150.
- `src/features/points/index.ts` (planned) is the feature barrel: it re-exports `earnPoints`, `spendPoints`, `balanceOf`, `pointsEarnedOn`, `LEDGER_REASONS`, `type Tx` and `type LedgerReason` from `server/ledger.ts` (9.13). Pillar code under `src/features/**` imports `~/features/points`; `src/server/**` and `scripts/` may import the ledger module directly.

## Seed-player marker (13)

| Item        | Detail                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Column      | `players.is_seed boolean not null default false` and `campaigns.is_seed boolean not null default false`                                                                                                                                                                                                                                                                                      |
| Migration   | own file `drizzle/0003_seed_markers.sql`, generated with `drizzle-kit generate --name seed_markers`, after the core schema migration and the ledger trigger; it adds both columns                                                                                                                                                                                                            |
| Writers     | seed scripts only (daily-dig seed, `scripts/seed-campaign.ts`), setting `true`                                                                                                                                                                                                                                                                                                               |
| Reader      | `scripts/unseed.ts` only: deletes `is_seed = true` players and their dependent rows, then the remaining ads of `is_seed = true` campaigns and those campaigns; for the ledger it disables the `points_ledger_append_only` trigger inside one transaction and re-enables it before commit, and it refuses to run when `NODE_ENV` is `production` or `VERCEL_ENV` is `production` or `preview` |
| Not read by | any router, procedure, leaderboard or query (13.3)                                                                                                                                                                                                                                                                                                                                           |

**Removing `is_seed`:** (1) drop both `isSeed` columns from `schema.ts` and add a drop-column migration (or delete the unapplied `seed_markers` file); (2) delete `scripts/unseed.ts`; (3) remove the flag from the seed scripts.

## Environment and local development

Env: no new variables. The three Supabase variables already exist with correct client and server placement; the new test (10.3) asserts the service role key is not in the `client` block.

Local ports and databases:

| What                    | Where                                                     | Used for                        |
| ----------------------- | --------------------------------------------------------- | ------------------------------- |
| Local Supabase Postgres | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` | dev server and `make smoke-rls` |
| Local Supabase API      | `http://127.0.0.1:54321`                                  | browser client, smoke tests     |
| Compose Postgres        | `postgresql://postgres:password@localhost:5432/OddSketch` | `make test`, `*.db.test.ts`     |

Make targets that exist and are used by this spec: `setup`, `dev`, `test`, `test-unit`, `lint`, `typecheck`, `db-generate`, `db-migrate`, `db-check`, `policy`, `anti-slop`, `knip`, `verify`, `check`. New: `smoke-rls`, added to `.PHONY`. The `supabase/smoke/*.mjs` globs in the knip config of `package.json` already cover `rls-smoke.mjs`.

## What is left to the builder

- Exact Drizzle column helper syntax and index names (follow the `<table>_<cols>_idx` and `_uniq` style in `schema.ts`).
- Handle word lists in `generateHandle`.
- The tRPC client's token getter (a module-level function reading the Supabase session is enough).
- Whether `ensurePlayer` runs in a middleware or inside `protectedProcedure` composition, as long as 1.6 holds.

## Correctness properties

Each becomes a property-based test with `fast-check`, run through `make test-unit` unless marked db.

- **P1. Balance never negative (T10).** For any sequence of `earn(amount)` and `spend(cost)` operations with positive integer amounts and costs, applied in order to one player, the balance after every step is at least 0, and a spend is refused exactly when its cost exceeds the balance before it. _Validates: 9.2, 9.5, 9.6, 9.7._ (db project; compose Postgres.)
- **P2. Concurrent spends never overdraw.** For any starting balance and any set of spends started at the same time, the final balance is at least 0 and equals the starting balance minus the costs of the spends that returned `ok: true`. _Validates: 9.5, 9.7._ (db project; `Promise.all` on separate connections.)
- **P3. Earn is idempotent per ref key.** For any amount, reason and ref key, calling `earnPoints` n times (n at least 1) adds exactly one row and the balance rises by `amount` once. _Validates: 9.4._ (db project.)
- **P4. Claims map to the linked flag.** For any claims object (random `sub`, `is_anonymous` of true, false or missing), `sessionFromClaims` returns `linked === (is_anonymous === false)` and no role. _Validates: 3.2, 3.3._
- **P5. Bad tokens never produce a session.** For any string used as the `Authorization` header (random text, wrong scheme, empty, very long), `getServerSession` resolves null or a session whose id equals a `sub` returned by the mocked verifier, and never throws. _Validates: 1.2, 1.3._
- **P6. Retention touches exactly the expired rows.** For any set of rows with random ages (including exactly at the cut-off) and random `pinned` flags, `runRetention(db, now)` removes or clears exactly those the rules in 8.1 name, leaves all other rows and tables unchanged, and a second run changes nothing. _Validates: 8.1, 8.2, 8.3._ (db project; small `numRuns`.)
- **P7. Handles are valid.** For any random source, `generateHandle` returns a string of 3 to 40 characters with no leading or trailing space and no control characters. _Validates: 1.6._
- **P8. Rate limit classes count exactly.** For any limit class and any number n of calls inside one window by one caller, exactly `min(n, limit)` calls succeed and the rest are `TOO_MANY_REQUESTS`; a second caller is unaffected; two routes of class `read` share the same count. _Validates: 5.1, 5.2, 5.4._
