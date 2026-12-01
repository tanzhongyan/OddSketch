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
  C[GET /api/cron/retention] --> D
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
  shop: rateLimit({ limit: 20, windowMs: 3_600_000, keyPrefix: "shop" }),
  write: rateLimit({ limit: 30, windowMs: 60_000, keyPrefix: "write" }),
  admin: rateLimit({ limit: 60, windowMs: 60_000, keyPrefix: "admin" }),
} as const;
```

When `limiter.check` refuses, `rateLimit` throws `new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many requests", cause: new RateLimitError(retryAfterSeconds) })` with the limiter's own `retryAfterSeconds`, and the `errorFormatter` in `trpc.ts` copies it to `shape.data.retryAfterSeconds` when the cause is a `RateLimitError` (5.4). Clients read `error.data.retryAfterSeconds`.

A route declares `linkedProcedure.use(limits.vote).input(...)`. Order matters: the limit is `.use`d after the auth procedure so `ctx.ownerId` is the player id (5.5). shortcut: the limiter is in-memory per process; replace it with a shared-store `RateLimiter` when more than one server instance runs (A10).

## Router skeleton

Each router file exports its router built with `createTRPCRouter`, at the paths in requirement 4.1: `daily` in `src/features/daily-dig/server/router.ts`, `rooms` in `src/features/ghost-rooms/server/router.ts`, `ads` and `votes` in `src/features/ad-bounties/server/{ads,votes}-router.ts`, `admin` in `src/features/admin/server/router.ts` (admin-console design), `points` in `src/features/points/server/router.ts`. `root.ts` imports and registers all six under the export names `dailyRouter`, `roomsRouter`, `adsRouter`, `votesRouter`, `adminRouter` and `pointsRouter` (4.1); pillars keep those names and never edit `root.ts`. A skeleton route is:

```ts
today: protectedProcedure.use(limits.read).query(() => notImplemented("daily-dig")),
```

`notImplemented(owner: string): never` (in `src/server/api/not-implemented.ts`, planned) throws `TRPCError({ code: "NOT_IMPLEMENTED", message: "Owned by the <owner> spec" })`. Pillar specs replace the body and add `.input()`. `routeContract` is the route list (4.2). The stubs of `daily.distribution` and `daily.summary` keep the return types daily-dig fixes (4.6); `admin.themeFailRates` is a stub in `adminRouter` whose body belongs to admin-console. `points.balance` (protected) is real (below). The template's `_example` and `feedback` routers stay registered.

## Schema and RLS

Tables live in `src/server/db/schema.ts` using the existing `pgTable((d) => ...)` style and are enabled for RLS with `.enableRLS()`, including the template tables `webhook_events`, `feedback` and `examples`. Types: `players.id` and every `player_id`, `voter_id`, `host_id` are `uuid`; `campaigns.id` and `ad_entries.id` are `uuid().defaultRandom().primaryKey()` (ad-bounties uses them as string pair keys and in routes, and checks `ad_low_id < ad_high_id` on them); other surrogate keys use `generatedByDefaultAsIdentity()` like the template; `points_ledger.id` is `bigint`. `daily_submissions` holds one row per player, date and round: `round` is a `smallint` with a check between 1 and 7, `tier` is a nullable `smallint` with a check between 1 and 6, and `depth` is whole metres (0 for a fail round). There is no `stratum` column: the layer is a function of the day's total depth, computed by daily-dig. `daily_prompts.theme_ids` is a `text[]` of 7 theme ids in round order, with a check that its length is 7. Checks use Drizzle's `check()` helper. `rooms.code` is `char(4)`. The tables and extra columns are exactly those of the table in requirement 6, including the columns the three pillar specs asked for: `daily_prompts.theme_ids/challenge`, `daily_submissions.round/tier/valid` with unique `(player_id, date, round)` and the indexes `(date, round, label)` where `valid` and `(date, round)`, `match_results.match_id/ended_at/winner_id`, `campaigns.status/voting_ends_at`, `ad_entries.pin_rank` with unique `(campaign_id, player_id)`, and `ad_reports`. `campaigns.status` and `ad_entries.moderation_state` are `varchar` with a `check` listing the allowed values, not Postgres enums, so a later value is a one-line migration. The Doodle Requests columns `campaigns.description`, `campaigns.requester_name` and the table `campaign_images` follow ad-bounties requirements 11.1, 11.6 and 12; `bytes` is a `bytea` column that list queries never select.

The daily tables are reshaped by one migration, `drizzle/0004_daily_rounds.sql` (generated with `drizzle-kit generate --name daily_rounds`): it alters the existing `daily_prompts` and `daily_submissions` tables to the shape above. It drops `daily_prompts.theme_id`, `prompt` and `classes`, adds `theme_ids`; it drops `daily_submissions.stratum` and the unique `(player_id, date)`, adds `round`, `tier`, unique `(player_id, date, round)`, the round and tier checks and the two indexes.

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
  errors: Record<string, string>; // rule name -> message; empty on success (8.5)
}
export async function runRetention(db: Db, now: Date): Promise<RetentionReport>;
```

Five statements, each independent (each in its own `try/catch`, a failure goes into `errors` and the route answers 500) and each taking `now` as a parameter so tests control time. The same file exports `releaseExpiredRoomCode(tx: Tx | Db, code: string, now: Date): Promise<boolean>`, which deletes the `rooms` row with that code only when `last_activity_at < now - 24 h` and returns whether it deleted (6.9); ghost-rooms calls it before inserting a room. Cut-offs are strict: a row exactly 30 days old stays. `votes` uses a join on `campaigns.voting_ends_at < now - 30 days`; `match_results` uses `ended_at`. Deleting an `ad_entries` row cascades to the `votes` and `ad_reports` that reference it (foreign keys `on delete cascade`). The route `src/app/api/cron/retention/route.ts` (planned) is `GET`, checks `cronAuthorized(request)`, calls `runRetention(db, new Date())`, and returns the report as JSON. `Db` is `typeof db` from `src/server/db`. `vercel.json` lists the route once a day (8.6).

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
- `points.balance` (protected, so guests can read it) returns `{ balance }`. Purchase routes (`cosmetics.buy`, `powerups.buy`) call `spendPoints` and write their grant in the same `tx`, reading the price from the server-side catalogue (9.8, 9.9).
- `LEDGER_REASONS` is a `const` tuple exported from `ledger.ts`: the reasons of 9.11 (`daily`, `daily_streak`, `ad_approved`, `ad_place`, `room_answer`, `room_win`, `shop_purchase`, `powerup_purchase`, `powerup_refund`, `sponsor_bonus`, `sponsor_bonus_revoke`, `admin_adjust`, `ad_vote`, `guest_merge`). Each owning spec's ticket adds its own reasons to the tuple; `cosmetics.buy` uses `shop_purchase`. `earnPoints` and `spendPoints` throw on a reason outside it.
- `pointsEarnedOn(tx: Tx | Db, playerId, reasons: readonly LedgerReason[], utcDate: string): Promise<number>` is exported beside `earnPoints`: `select coalesce(sum(delta), 0)` from `points_ledger` where `player_id` matches, `reason` is in `reasons` and `created_at >= utcDate 00:00Z and < next day 00:00Z`. Read-only, no lock (9.12). `earnPlayPoints` (sponsor-and-cosmetics) reads it to apply the Cap_Groups and `DAILY_POINTS_CAP`; the room credit cap of 300 comes from that.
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

Every variable is read through `src/shared/config/env.js` (10.1). The test of 10.3 asserts the service role key is not in the `client` block. The full local stack (`make dev-all`) is in the [fe-be-contract design](../fe-be-contract/design.md), "Local development".

Local ports and databases:

| What                    | Where                                                     | Used for                               |
| ----------------------- | --------------------------------------------------------- | -------------------------------------- |
| Local Supabase Postgres | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` | dev server and `make smoke-rls`        |
| Local Supabase API      | `http://127.0.0.1:54321`                                  | browser client, smoke tests            |
| Compose Postgres        | `postgresql://postgres:password@localhost:5432/OddSketch` | `make test`, `*.db.test.ts`            |
| Worker                  | `http://127.0.0.1:8787`                                   | `wrangler dev` or the mock room server |

Make targets that exist and are used by this spec: `setup`, `dev`, `test`, `test-unit`, `lint`, `typecheck`, `db-generate`, `db-migrate`, `db-check`, `policy`, `anti-slop`, `knip`, `verify`, `check`, `smoke-rls`.

## Environments

"Req" marks a variable the boot guard of 14.2 demands in that environment. Secrets are never committed; `.env.example` holds names and local placeholders only.

| Variable                                                                                                    | Read by                                | Local                                                              | Preview                                       | Production                                       |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------- | ------------------------------------------------ |
| `DATABASE_URL`                                                                                              | app server                             | local Supabase Postgres; tests use compose Postgres                | Req: preview project, transaction pooler      | Req: production project, transaction pooler      |
| `DATABASE_DIRECT_URL`                                                                                       | CI migrate only                        | unset                                                              | CI secret: preview direct URL                 | CI secret: production direct URL                 |
| `NEXT_PUBLIC_SUPABASE_URL`                                                                                  | browser, app server                    | `http://127.0.0.1:54321`                                           | Req: preview project URL                      | Req: production project URL                      |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`                                                                             | browser, app server                    | from `supabase status`                                             | Req: preview publishable key                  | Req: production publishable key                  |
| `SUPABASE_SERVICE_ROLE_KEY`                                                                                 | app server                             | from `supabase status`, optional                                   | preview service role key, for the guest merge | production service role key, for the guest merge |
| `SUPER_ADMIN_USER_IDS`                                                                                      | app server                             | your local user id                                                 | Req: comma list of Supabase user ids          | Req: comma list of Supabase user ids             |
| `ADMIN_SESSION_SECRET`                                                                                      | app server                             | random, at least 32 characters                                     | Req: random, preview only                     | Req: random, production only                     |
| `WORKER_URL`                                                                                                | app server                             | `http://127.0.0.1:8787`                                            | Req: preview Worker URL                       | Req: production Worker URL                       |
| `WORKER_SECRET`                                                                                             | app server, Worker                     | random, same as `workers/.dev.vars`                                | Req: random, preview only                     | Req: random, production only                     |
| `POWERUP_PROOF_SECRET`                                                                                      | app server, Worker                     | random, same as `workers/.dev.vars`                                | Req: random, preview only                     | Req: random, production only                     |
| `NEXT_PUBLIC_ROOMS_URL`                                                                                     | browser                                | `ws://127.0.0.1:8787`                                              | Req: `wss://` preview Worker host             | Req: `wss://` production Worker host             |
| `OPENAI_API_KEY`                                                                                            | app server                             | optional; without it Request submits fail `moderation_unavailable` | Req                                           | Req                                              |
| `EDGE_CONFIG`                                                                                               | app server                             | unset (flags read `FEATURE_FLAGS_OVERRIDE`)                        | Req: preview Edge Config                      | Req: production Edge Config                      |
| `FEATURE_FLAGS_OVERRIDE`                                                                                    | app server                             | for example `cosmetics_shop=true,sponsor_page=true`                | unset                                         | unset                                            |
| `PAYMENT_PROVIDER`                                                                                          | app server                             | `stripe`                                                           | `stripe`                                      | `stripe` (decision A22)                          |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`                                                                | app server                             | test key; secret from `stripe listen`                              | Req: test-mode key and endpoint secret        | Req: live key and endpoint secret                |
| `ADYEN_API_KEY`, `ADYEN_MERCHANT_ACCOUNT`, `ADYEN_HMAC_KEY`, `ADYEN_ENVIRONMENT`, `ADYEN_LIVE_URL_PREFIX`   | app server                             | unset unless testing Adyen                                         | test values, set when testing Adyen           | unset while `PAYMENT_PROVIDER` is `stripe`       |
| `NEXT_PUBLIC_SITE_URL`                                                                                      | browser, app server                    | unset; `http://localhost:3000` is used (S65)                       | unset; the production URL is used             | Req: canonical `https://` URL                    |
| `NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL`                                                                 | browser, app server                    | unset                                                              | set by Vercel                                 | set by Vercel                                    |
| `VERCEL_ENV`                                                                                                | app server                             | unset                                                              | set by Vercel                                 | set by Vercel                                    |
| `CRON_SECRET`                                                                                               | app server                             | any value                                                          | Req: random                                   | Req: random                                      |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`, `_SECRET`, `SUPABASE_AUTH_EXTERNAL_DISCORD_CLIENT_ID`, `_SECRET` | local Supabase, `supabase config push` | test OAuth apps                                                    | preview OAuth apps                            | production OAuth apps                            |
| `SUPABASE_URL`, `APP_URL`                                                                                   | Worker vars                            | `http://127.0.0.1:54321`, `http://localhost:3000`                  | preview project URL, preview app URL          | production project URL, production app URL       |
| `SUPABASE_JWT_SECRET`                                                                                       | Worker secret                          | local JWT secret from `supabase status`                            | unset (JWKS)                                  | unset (JWKS)                                     |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`       | CI only                                | unset                                                              | GitHub environment `preview`                  | GitHub environment `production`                  |

The template's optional observability variables (`POSTHOG_*`, `SENTRY_DSN`, `RESEND_API_KEY`, `EMAIL_FROM`) keep their current optional status in every environment. The moderation key name follows ad-bounties and the Adyen names follow payments-provider-port Requirement 1.8.

## Deploy

| Piece            | How it deploys                                                                                                                                      | Settings                                                                                                                                            |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| App              | Pull requests: Vercel Git integration builds a preview. `main`: `.github/workflows/deploy.yml` runs `vercel deploy --prod`                          | `vercel.json`: `regions: ["sin1"]`, `git.deploymentEnabled.main: false`, the retention cron. Deployment protection on previews. Vercel spend cap on |
| Database         | `deploy.yml` runs `make db-migrate` against the production `DATABASE_DIRECT_URL` first; `preview-checks.yml` migrates the preview project first     | Drizzle migrations only (7.1); no `supabase db push` of public tables                                                                               |
| Supabase Auth    | `supabase config push --project-ref <ref>` per project, from `[remotes.preview]` and `[remotes.production]` in `supabase/config.toml`               | anonymous sign-in, manual linking, Google, Discord, TOTP enrol and verify, site URL and redirect URLs per environment, asymmetric signing keys      |
| Worker           | `deploy.yml` runs `wrangler deploy --env production` after the migration; pull requests run `wrangler deploy --env preview` in `preview-checks.yml` | `ROOM` and `LOBBY` bindings, `new_sqlite_classes` migration, vars `SUPABASE_URL` and `APP_URL` per env, secrets by `wrangler secret put`            |
| Cloudflare spend | Once, by `cf billing spend-policies create` for `durable_objects` and `workers`                                                                     | One `usage_block` limit and one `notification` alert per product (Q12)                                                                              |

`deploy.yml` stops at the first failing step, so the app never runs against an unmigrated database (14.7). The Cloudflare token has the Workers Scripts edit permission only. Content about Cloudflare spend policies was rephrased from the [spend management CLI docs](https://developers.cloudflare.com/billing/manage/spend-management/cli/) for compliance with licensing restrictions.

## Launch checklist

`RUNBOOK.md` holds these lines in this order (15.1). `$SITE` is the production site URL, `$ROOMS` the production Worker host.

| Check                       | Command                                                                                                                                                                                                            | Pass when                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Gates                       | `make check`                                                                                                                                                                                                       | exit 0                                                                  |
| Licences and security       | `make licenses security`                                                                                                                                                                                           | exit 0                                                                  |
| Template debt               | `make template-debt brand-check`                                                                                                                                                                                   | exit 0                                                                  |
| Env matrix matches the code | `bun run test:unit scripts/env-matrix.test.ts`                                                                                                                                                                     | exit 0                                                                  |
| Production app variables    | `vercel env ls production`                                                                                                                                                                                         | every production "Req" variable of the matrix is listed                 |
| Worker secrets              | `cd workers && bunx wrangler secret list --env production`                                                                                                                                                         | `WORKER_SECRET` and `POWERUP_PROOF_SECRET` are listed                   |
| Supabase Auth config        | `supabase config push --project-ref <production ref>`                                                                                                                                                              | reports no change                                                       |
| Auth providers live         | `curl -fsS "$NEXT_PUBLIC_SUPABASE_URL/auth/v1/settings" -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY"`                                                                                                               | `google`, `discord` and `anonymous_users` are `true`                    |
| Migrations applied          | `gh run list --workflow deploy.yml --branch main --limit 1`                                                                                                                                                        | the latest run succeeded                                                |
| RLS on every table          | `psql "$DATABASE_DIRECT_URL" -Atc "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity"`                         | `0`                                                                     |
| No public policies          | `psql "$DATABASE_DIRECT_URL" -Atc "select count(*) from pg_policies where schemaname = 'public'"`                                                                                                                  | `0`                                                                     |
| App health                  | `curl -fsS "$SITE/api/health"`                                                                                                                                                                                     | `{"ok":true}`                                                           |
| Worker health               | `curl -fsS "https://$ROOMS/health"`                                                                                                                                                                                | `{"ok":true}`                                                           |
| Socket refuses a bad token  | `curl --http1.1 -s -o /dev/null -w '%{http_code}' -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' "https://$ROOMS/lobby?token=x"` | `401`                                                                   |
| Admin hidden                | `curl -s -o /dev/null -w '%{http_code}' "$SITE/admin"`                                                                                                                                                             | `404`                                                                   |
| No hard-coded domain        | `bun run test:unit src/shared/config`                                                                                                                                                                              | exit 0 (app-shell-and-comfort site URL test)                            |
| Cloudflare spend policies   | `cf billing spend-policies list`                                                                                                                                                                                   | one enabled limit and one alert for `workers` and for `durable_objects` |
| Spike S2 on production      | `bun workers/scripts/load.ts --url "wss://$ROOMS" --minutes 5`                                                                                                                                                     | exit 0 (median under 150 ms)                                            |
| Restore drill               | `BACKUP_FILE=./latest.dump make restore-drill`                                                                                                                                                                     | exit 0                                                                  |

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
