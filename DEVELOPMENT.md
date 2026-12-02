# Development

Setup, commands, configuration and the database workflow for developers. Repo rules and gates are in [AGENTS.md](AGENTS.md); the code map is in [ARCHITECTURE.md](ARCHITECTURE.md); operations are in [RUNBOOK.md](RUNBOOK.md).

## Local setup

Install prerequisites first:

- [Bun](https://bun.sh) and Node.js 26.0 or later.
- [Docker](https://docs.docker.com/get-docker/) for local PostgreSQL.
- [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) 3.4.0 or later for the local Supabase stack. Older CLIs ship a Realtime server that cannot decode the default supabase-js protocol (2.54.11 pins Realtime v2.57.3; 3.4.0 pins v2.177.1).
- GNU make. On Windows run `winget install ezwinports.make`; on macOS run `xcode-select --install`. Restart your terminal afterwards.

Follow these setup steps in order:

1. **Install dependencies and git hooks**:

   ```bash
   make setup
   ```

   `make setup` installs dependencies and git hooks.

2. **Initialize local environment and database**:

   ```bash
   bun run dev:setup
   ```

   `bun run dev:setup` copies `.env.example` to `.env`, starts PostgreSQL, and runs migrations.

3. **Start Supabase**:

   ```bash
   supabase start
   ```

   Requires Supabase CLI 3.4.0 or newer.

4. **Copy Supabase credentials**:
   Run `supabase status`, then copy the API URL (e.g. `http://127.0.0.1:54321`) and anon key into `.env` as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Copy `.env.example` to `.env` if you have not already.

5. **Start test PostgreSQL**:

   ```bash
   docker-compose up -d postgres
   ```

   Starts the local PostgreSQL container defined in `compose.yaml`.

6. **Run migrations**:

   ```bash
   make db-migrate
   ```

7. **Verify environment**:

   ```bash
   make doctor
   ```

   `make doctor` checks your environment, database reachability, and migration state.

8. **Run test suites**:

   ```bash
   make test-unit
   make test
   make smoke-rls
   ```

9. **Start the development server**:

   ```bash
   make dev
   ```

   `make dev` serves <http://localhost:3000>.

> [!NOTE]
> `make test-unit` needs no database and no Supabase running; every unit test mocks the database and Supabase.
> `*.db.test.ts` suites (run by `make test`) require compose Postgres only (`postgresql://postgres:password@localhost:5432/OddSketch`) and do not need `supabase start`.
> Smoke checks run RLS verification against local Supabase Postgres (via `smoke-rls`).

Identity comes from Supabase access tokens sent as `Authorization: Bearer <token>`. Request headers never set identity. Production and preview boot fail unless `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set (see [auth recipes](docs/recipes/auth-providers.md)).

## Local game

`make dev-all` runs the full playable game on one machine without cloud services:

| Process        | Command inside `make dev-all`                   | Address                                                                     |
| -------------- | ----------------------------------------------- | --------------------------------------------------------------------------- |
| Local Supabase | `supabase start`                                | API `127.0.0.1:54321`, Postgres `127.0.0.1:54322`, Studio `127.0.0.1:54323` |
| Migrations     | `DATABASE_URL=<local Supabase> make db-migrate` | Applied once before the app and Worker start                                |
| Worker         | `make workers-dev` (`wrangler dev`)             | `http://127.0.0.1:8787`                                                     |
| App            | `make dev`                                      | `http://localhost:3000`                                                     |

One `Ctrl-C` stops the app, the Worker, and local Supabase together.

### First-time setup

1. Copy `.env.example` to `.env`, set `NEXT_PUBLIC_ROOMS_URL="ws://127.0.0.1:8787"` and `WORKER_URL="http://127.0.0.1:8787"`, and fill `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` from `supabase status`.
2. Copy `workers/.dev.vars.example` to `workers/.dev.vars`. Set `WORKER_SECRET` and `POWERUP_PROOF_SECRET` to the same 32+ character strings in both `.env` and `workers/.dev.vars`. Leave `SUPABASE_JWT_SECRET` set from `supabase status` when running local Supabase.
3. Run `make dev-all`. Note that `make mock-rooms` listens on `8788`, so it can run beside `make workers-dev` (`8787`); point `NEXT_PUBLIC_ROOMS_URL` at the one you want.

### OAuth provider secrets

`supabase/config.toml` enables anonymous sign-ins, manual linking, and the Google and Discord providers with secrets read via `env()`:

- `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`
- `SUPABASE_AUTH_EXTERNAL_DISCORD_CLIENT_ID` and `SUPABASE_AUTH_EXTERNAL_DISCORD_SECRET`

Set the callback URL to `http://127.0.0.1:54321/auth/v1/callback` in each OAuth app. Without provider keys, anonymous Daily play and rooms still work; account linking, Request voting, and admin sign-in need at least one provider.

### Local admin TOTP enrolment

1. Create or link a user in local Supabase and copy its UUID into `SUPER_ADMIN_USER_IDS` in `.env`, along with a 32+ character `ADMIN_SESSION_SECRET`.
2. Sign in as that user and visit `/admin`. Because `[auth.mfa.totp]` has `enroll_enabled = true` and `verify_enabled = true` in `supabase/config.toml`, the admin gate prompts for TOTP enrolment and verification before opening the console.

### Which database tests use

- `make test-unit` and `make db-check` need no database.
- `make test` (`*.db.test.ts`) always targets compose Postgres from `compose.yaml` (`postgresql://postgres:password@127.0.0.1:5432/OddSketch`), never local Supabase.
  It only uses that server: the `db` project migrates a template database (`oddsketch_tmpl_<hash of drizzle/>`, reused until migrations change) and clones a fresh database for every test file, so DB test files run in parallel and in any order and never touch the `OddSketch` database itself. Each file's database is dropped when it ends.
- `make dev-all` and `make smoke-rls` target local Supabase Postgres (`127.0.0.1:54322`).

## Environments

"Req" marks a variable the boot guard in `src/shared/config/env.js` requires in that environment. Secrets are never committed; `.env.example` holds names and local placeholders only.

| Variable                                                                                                                                                               | Read by                                | Local                                                             | Preview                                       | Production                                       |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------ |
| `DATABASE_URL`                                                                                                                                                         | app server                             | local Supabase Postgres; tests use compose Postgres               | Req: preview project, transaction pooler      | Req: production project, transaction pooler      |
| `DATABASE_DIRECT_URL`                                                                                                                                                  | app server, CI migrate                 | unset (falls back to `DATABASE_URL`)                              | CI secret: preview direct URL                 | CI secret: production direct URL                 |
| `DB_PREPARE_STATEMENTS`                                                                                                                                                | app server                             | unset (auto-disabled on poolers)                                  | unset (auto-disabled on poolers)              | unset (auto-disabled on poolers)                 |
| `DB_MAX_CONNECTIONS`                                                                                                                                                   | app server                             | optional (`5` default in dev)                                     | optional (`10` default in prod)               | optional (`10` default in prod)                  |
| `NEXT_PUBLIC_SUPABASE_URL`                                                                                                                                             | browser, app server                    | `http://127.0.0.1:54321`                                          | Req: preview project URL                      | Req: production project URL                      |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`                                                                                                                                        | browser, app server                    | from `supabase status`                                            | Req: preview publishable key                  | Req: production publishable key                  |
| `SUPABASE_SERVICE_ROLE_KEY`                                                                                                                                            | app server                             | from `supabase status`, optional                                  | preview service role key, for the guest merge | production service role key, for the guest merge |
| `SUPER_ADMIN_USER_IDS`                                                                                                                                                 | app server                             | your local user id                                                | Req: comma list of Supabase user ids          | Req: comma list of Supabase user ids             |
| `ADMIN_SESSION_SECRET`                                                                                                                                                 | app server                             | random, at least 32 characters                                    | Req: random, preview only                     | Req: random, production only                     |
| `WORKER_URL`                                                                                                                                                           | app server                             | `http://127.0.0.1:8787`                                           | Req: preview Worker URL                       | Req: production Worker URL                       |
| `WORKER_SECRET`                                                                                                                                                        | app server, Worker                     | random, same as `workers/.dev.vars`                               | Req: random, preview only                     | Req: random, production only                     |
| `POWERUP_PROOF_SECRET`                                                                                                                                                 | app server, Worker                     | random, same as `workers/.dev.vars`                               | Req: random, preview only                     | Req: random, production only                     |
| `NEXT_PUBLIC_ROOMS_URL`                                                                                                                                                | browser                                | `ws://127.0.0.1:8787`                                             | Req: `wss://` preview Worker host             | Req: `wss://` production Worker host             |
| `OPENAI_API_KEY`                                                                                                                                                       | app server                             | optional; without it Request submits go to staff review           | Req                                           | Req                                              |
| `FEATURE_FLAGS_OVERRIDE`                                                                                                                                               | app server                             | JSON override, e.g. `{"cosmetics_shop":true,"sponsor_page":true}` | unset                                         | unset                                            |
| `EDGE_CONFIG`                                                                                                                                                          | app server                             | Optional Edge Config connection string for the flag store         | unset                                         | unset                                            |
| `PAYMENT_PROVIDER`                                                                                                                                                     | app server                             | `stripe`                                                          | `stripe`                                      | `stripe`                                         |
| `ADYEN_API_KEY`, `ADYEN_MERCHANT_ACCOUNT`, `ADYEN_HMAC_KEY`                                                                                                            | app server                             | unset                                                             | optional, with `PAYMENT_PROVIDER=adyen`       | optional, with `PAYMENT_PROVIDER=adyen`          |
| `ADYEN_ENVIRONMENT`, `ADYEN_LIVE_URL_PREFIX`                                                                                                                           | app server                             | `test`                                                            | `test`                                        | Req `live` when an Adyen key is set              |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`                                                                                                                           | app server                             | test key; secret from `stripe listen`                             | Req: test-mode key and endpoint secret        | Req: live key and endpoint secret                |
| `NEXT_PUBLIC_SITE_URL`                                                                                                                                                 | browser, app server                    | unset; `http://localhost:3000` is used                            | unset; the Vercel host is used                | Req: canonical `https://` URL                    |
| `NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL`                                                                                                                            | browser, app server                    | unset                                                             | set by Vercel                                 | set by Vercel                                    |
| `NEXT_PUBLIC_CONTACT_EMAIL`                                                                                                                                            | browser, app server                    | optional; defaults to `privacy@`/`support@` on the site host      | optional                                      | optional                                         |
| `VERCEL_ENV`                                                                                                                                                           | app server                             | unset                                                             | set by Vercel                                 | set by Vercel                                    |
| `CRON_SECRET`                                                                                                                                                          | app server                             | any value                                                         | Req: random                                   | Req: random                                      |
| `RESEND_API_KEY`, `EMAIL_FROM`                                                                                                                                         | app server                             | optional; console mail in dev                                     | optional (`EMAIL_FROM` required if key set)   | optional (`EMAIL_FROM` required if key set)      |
| `POSTHOG_API_KEY`, `POSTHOG_HOST`                                                                                                                                      | app server                             | optional (dormant when unset)                                     | optional                                      | optional                                         |
| `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, `NEXT_PUBLIC_POSTHOG_REPLAY`, `NEXT_PUBLIC_POSTHOG_HEATMAPS`                                                    | browser                                | optional (dormant when unset)                                     | optional                                      | optional                                         |
| `NEXT_PUBLIC_FIXTURE_PORTS`                                                                                                                                            | browser                                | `false`                                                           | `false`                                       | forced `false`                                   |
| `SENTRY_DSN`                                                                                                                                                           | app server                             | optional (dormant when unset)                                     | optional                                      | optional                                         |
| `POSTGRES_PORT`                                                                                                                                                        | compose only                           | `5432`                                                            | unset                                         | unset                                            |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`, `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`, `SUPABASE_AUTH_EXTERNAL_DISCORD_CLIENT_ID`, `SUPABASE_AUTH_EXTERNAL_DISCORD_SECRET` | local Supabase, `supabase config push` | test OAuth apps                                                   | preview OAuth apps                            | production OAuth apps                            |
| `SUPABASE_URL`, `APP_URL`                                                                                                                                              | Worker vars                            | `http://127.0.0.1:54321`, `http://localhost:3000`                 | preview project URL, preview app URL          | production project URL, production app URL       |
| `SUPABASE_JWT_SECRET`                                                                                                                                                  | Worker secret                          | local JWT secret from `supabase status`                           | unset (JWKS)                                  | unset (JWKS)                                     |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`                                                                  | CI only                                | unset                                                             | GitHub environment `preview`                  | GitHub environment `production`                  |

## Mock room server

`make mock-rooms` starts a local stand-in for the realtime Worker, so the room screens run with no Worker and no Supabase.

1. Run `make mock-rooms`. It listens on port 8788, or on `MOCK_ROOMS_PORT`.
2. Set `NEXT_PUBLIC_ROOMS_URL="ws://localhost:8788"` in `.env`, then run `make dev`.
3. Open `/rooms`. Public room `ABCD` exists on start. Create more from the page.

Each room runs the same room machine as the Worker (`packages/shared/contract/match/room-machine.ts`), so the messages, errors and close codes match.

- It serves the Worker's paths: the `/lobby` and `/rooms/<CODE>` sockets, `GET /rooms/<CODE>` (404 for an unknown code), `POST /rooms/<CODE>/init`, the admin `view`, `close` and `kick` endpoints and `GET /lobby/cards`, behind `WORKER_SECRET` (default `mock-worker-secret`).
- `POST /rooms` creates a room from the settings JSON for the browser's room directory. More than 20 creates a minute answer 429 with `Retry-After`.
- A bot named Bix joins every new room, is always ready and buries the first unused class of its turn. Match results are credited by the mock itself.
- It reads the user id from the token's `sub` without verifying it, or makes a fresh id. Power-up proofs are checked with `POWERUP_PROOF_SECRET` (default: the contract fixture secret).
- Two static cards (`WXYZ`, `QRST`) show a full room and a busy one. Never deploy it.

## Spike S1 procedure

Spike S1 checks that the pretrained DoodleNet model reads doodles from our palette canvas.

1. Export about 200 doodles of one class (for example `cat`) as PNGs from the 320x240 canvas. Draw them on the real canvas, ideally from several people.
2. Run `make dev` and open `/dev/s1`. The page returns 404 in production builds.
3. Type the target label, which must be one of the model labels, then pick the PNGs. Each file is drawn on a white 320x240 canvas and sent to the real recogniser.
4. Read the JSON: top-1 and top-3 hits, `modelBytes`, median and p95 inference milliseconds and a `verdict`. Use "Download JSON" to keep it.
5. Repeat for a few classes. Run it once on a mid-range phone on the LAN, since the speed bar is for that device.

Pass bars (`docs/product/tech-stack.md`): top-3 rate of at least 80% over 200 doodles, model under 10 MB, inference under 50 ms. The tally logic is `src/features/doodle-recognition/benchmark.ts`.

## Database setup

Drizzle owns tables, columns, indexes, checks, foreign keys, and `.enableRLS()`. Supabase stays for Auth and Postgres only; Ghost Rooms run on Cloudflare Workers and Durable Objects.

### Migration workflow

1. **Schema edits**: Modify tables in `src/server/db/schema.ts`.
2. **Generate migration**: Run `make db-generate` to create a new SQL migration in `drizzle/` and update `drizzle/meta/`. Always commit both.
3. **Apply migration**: Run `make db-migrate` against your target database.
4. **Drift verification**: Run `make db-check` to verify zero drift between `src/server/db/schema.ts` and `drizzle/`. `make db-check` requires no database and runs in `make verify`, `make check`, and git hooks.

### Production deploy order and backward-compatible migrations

`.github/workflows/deploy.yml` runs only after the CI workflow succeeds on `main`, for the commit CI checked. A `gate` job first checks that the CI run was a `push` (not a pull request) from this repository on `main`, and that its commit is still the latest commit on `main`; otherwise nothing is deployed. It then migrates the production database, deploys the Worker, and deploys the app, in that order. A manual `workflow_dispatch` run skips the CI wait, so use it only to redeploy a commit that already passed CI.

`SKIP_ENV_VALIDATION=1` is ignored on a production server (`VERCEL_ENV=production`, or `NODE_ENV=production` outside the browser). The one exception is `next build` (`NEXT_BUILDING=1`), so `SKIP_ENV_VALIDATION=1 bun run build` works without a `DATABASE_URL`, except when `VERCEL_ENV=production`.

Because the migration runs before the new app is live, the old app keeps serving traffic against the new schema for a while. **Every migration must be backward compatible with the app that is running when it applies.** Expand first, contract later:

- Expand (safe in one deploy): add tables, add nullable or defaulted columns, add indexes.
- Contract (a later deploy, after no running code reads the old shape): drop or rename columns or tables, add `NOT NULL` without a default, tighten constraints.

Never expand and contract in the same deploy. If a change needs both, split it into two pull requests merged in separate deploys.

Preview migrations on the shared preview database are serialised by the `preview-database` concurrency group in `.github/workflows/preview-checks.yml`.

### Database targets

Different commands target different databases using the same migration commands with different `DATABASE_URL` values:

- **Local Supabase Postgres** (`postgresql://postgres:postgres@127.0.0.1:54322/postgres`, port from `supabase/config.toml` `[db]`): used by the local development server and smoke tests.
- **Compose Postgres** (`postgresql://postgres:password@localhost:5432/OddSketch`, from `compose.yaml`): used by `make test` and all `*.db.test.ts` integration test suites.
- **No database**: `make test-unit` and `make db-check` run completely without a database.

> [!IMPORTANT]
> `make db-push` directly syncs schema changes without creating a migration file. It is permitted only for local scratch experimentation and MUST NEVER be used on shared or CI databases (enforced by the `no-drizzle-push-in-ci` rule).
>
> After `supabase db reset`, always re-run `make db-migrate`, because `supabase db reset` drops Drizzle's tables.

## Retention cleanup

Data retention rules are implemented in `runRetention(db, now)` (`src/server/retention.ts`) and exposed at `GET /api/cron/retention`:

- Clears `daily_submissions.strokes` to null for submissions older than 30 days.
- Deletes `rooms` whose `last_activity_at` is older than 24 hours (freeing expired room codes).
- Deletes `match_results` whose `ended_at` is older than 30 days.
- Deletes unpinned `ad_entries` older than 90 days (cascading to their votes and reports).
- Deletes `votes` whose campaign `voting_ends_at` is older than 30 days.
- Cut-offs are strict: rows exactly on the boundary stay.
- Safe to run repeatedly: a second consecutive run changes nothing.

No scheduler is registered (no `vercel.json` cron entry) because hosting is parked.

To invoke the retention route manually:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/retention
```

To advance campaign lifecycles manually, call `GET /api/cron/campaigns` with `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/campaigns` (no scheduler is registered).

`GET /api/cron/payments-reconcile` runs daily at `30 18 * * *` (UTC) in `vercel.json`, because Vercel Hobby allows only daily crons.

## Configuration

Copy `.env.example` to `.env`. **The environment schema lives at [`src/shared/config/env.js`](src/shared/config/env.js)** right alongside `site.ts` and `security-headers.js`. The table below describes each variable; the Environments table above shows what each environment needs.

| Variable                                    | Required | Default  | Description                                                                                                              |
| ------------------------------------------- | -------- | -------- | ------------------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`                              | Yes      | none     | PostgreSQL connection string (supports pooled port `6543` / `pgbouncer=true`)                                            |
| `DATABASE_DIRECT_URL`                       | No       | none     | Direct (non-pooled) URL for Drizzle migrations; falls back to `DATABASE_URL`                                             |
| `DB_PREPARE_STATEMENTS`                     | No       | auto     | Override prepared statements (defaults to `false` for transaction poolers)                                               |
| `SUPER_ADMIN_USER_IDS`                      | No       | none     | Comma-separated Supabase user UUIDs of the super-admins; a bad entry fails boot                                          |
| `ADMIN_SESSION_SECRET`                      | Prod     | none     | Signs the admin console cookie, at least 32 characters. Boot fails in prod/preview when unset                            |
| `POWERUP_PROOF_SECRET`                      | Prod     | none     | Signs power-up purchase proofs, at least 32 characters; the Worker holds the same value                                  |
| `WORKER_SECRET`                             | No       | none     | Shared secret of app and rooms Worker calls, at least 32 characters                                                      |
| `OPENAI_API_KEY`                            | No       | none     | OpenAI key for omni-moderation of Request drawings and pictures; unset sends drawings to staff review                    |
| `DB_MAX_CONNECTIONS`                        | No       | `10`/`5` | Max PostgreSQL pool connections (`10` in prod, `5` in dev)                                                               |
| `NEXT_PUBLIC_SUPABASE_URL`                  | Prod     | none     | Supabase API URL (`http://127.0.0.1:54321` locally). Boot fails in prod/preview when unset                               |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`             | Prod     | none     | Supabase anon key for browser auth; shown by `supabase status`. Boot fails in prod/preview when unset                    |
| `NEXT_PUBLIC_ROOMS_URL`                     | No       | none     | Realtime Worker address (`ws://localhost:8788` for `make mock-rooms`). Rooms show an unavailable notice when unset       |
| `POSTGRES_PORT`                             | No       | `5432`   | Host port for the local PostgreSQL Docker container                                                                      |
| `RESEND_API_KEY`                            | No       | none     | Resend API key for email. Unset prints to console in local dev only                                                      |
| `EMAIL_FROM`                                | No       | none     | Sender address. Required when `RESEND_API_KEY` is set                                                                    |
| `POSTHOG_API_KEY`                           | No       | none     | Server PostHog key for tamper-proof `trackServer` & `getFeatureFlag`                                                     |
| `POSTHOG_HOST`                              | No       | US cloud | PostHog API host (`https://us.i.posthog.com` or `https://eu.i.posthog.com`)                                              |
| `NEXT_PUBLIC_POSTHOG_KEY`                   | No       | none     | Client PostHog key enabling `<AnalyticsProvider />` (dormant when unset)                                                 |
| `NEXT_PUBLIC_POSTHOG_HOST`                  | No       | US cloud | Client PostHog host                                                                                                      |
| `NEXT_PUBLIC_POSTHOG_REPLAY`                | No       | `false`  | Enable privacy-masked PostHog session replay when `NEXT_PUBLIC_POSTHOG_KEY` is set                                       |
| `NEXT_PUBLIC_POSTHOG_HEATMAPS`              | No       | `false`  | Enable PostHog click heatmaps when `NEXT_PUBLIC_POSTHOG_KEY` is set                                                      |
| `SENTRY_DSN`                                | No       | none     | Optional Sentry DSN for server error reporting in `src/instrumentation.ts` and tRPC                                      |
| `CRON_SECRET`                               | No       | none     | Bearer secret for `cronAuthorized` in `src/server/cron.ts` (guards `/api/cron/retention`)                                |
| `PAYMENT_PROVIDER`                          | No       | `stripe` | Active order provider key; the providers are built in `src/server/payments/port/registry.ts`                             |
| `ADYEN_API_KEY`                             | No       | none     | Adyen API key (server-only). Used only when `PAYMENT_PROVIDER=adyen` and the merchant account and HMAC key are set       |
| `ADYEN_MERCHANT_ACCOUNT`                    | No       | none     | Adyen merchant account code (server-only)                                                                                |
| `ADYEN_HMAC_KEY`                            | No       | none     | Adyen webhook HMAC key, hex (server-only)                                                                                |
| `ADYEN_ENVIRONMENT`                         | No       | `test`   | `test` or `live`. Boot fails in production when an Adyen key is set and this is not `live`                               |
| `ADYEN_LIVE_URL_PREFIX`                     | No       | none     | The `<prefix>` of the live checkout host. Required when `ADYEN_ENVIRONMENT=live`                                         |
| `NEXT_PUBLIC_FIXTURE_PORTS`                 | No       | `false`  | In-memory fixture ports for e2e on fakes. **Forced off when `NODE_ENV=production`**, so e2e on `next start` gets none    |
| `STRIPE_WEBHOOK_SECRET`                     | No       | none     | Stripe webhook signing secret. Unset returns `503` on webhook routes                                                     |
| `STRIPE_SECRET_KEY`                         | No       | none     | Stripe secret or restricted key (`sk_` or `rk_`) for checkout and billing portal sessions                                |
| `SUPABASE_SERVICE_ROLE_KEY`                 | No       | none     | Supabase service role key. Bypasses RLS, so server-only; shown by `supabase status`                                      |
| `WORKER_URL`                                | Prod     | none     | Realtime Worker HTTP base for server calls (`http://127.0.0.1:8787` with `make workers-dev`). Boot fails in prod/preview |
| `NEXT_PUBLIC_SITE_URL`                      | Prod     | none     | Canonical `https://` site URL; required in production, falls back to Vercel host or `http://localhost:3000` elsewhere    |
| `NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL` | No       | none     | Set automatically by Vercel; used as fallback site host when `NEXT_PUBLIC_SITE_URL` is unset                             |
| `NEXT_PUBLIC_CONTACT_EMAIL`                 | No       | none     | Optional contact email for legal and refund pages; defaults to `privacy@`/`support@` on the site host                    |
| `VERCEL_ENV`                                | No       | none     | Set automatically by Vercel (`production`, `preview`, `development`)                                                     |
| `FEATURE_FLAGS_OVERRIDE`                    | No       | none     | JSON override for feature flags; a flag with no value is off everywhere (unset in preview and production)                |
| `EDGE_CONFIG`                               | No       | none     | Optional Vercel Edge Config connection string for the flag store; the override wins; unset reads no store                |

Set `AGENT_HOOK_SKIP=1` to skip the agent stop hook (`make verify` when an agent finishes).

## Realtime

Chat and stroke traffic goes over WebSockets to the Cloudflare Worker and Room Durable Objects, not through tRPC. Limits and costs are in [docs/product/tech-stack.md](docs/product/tech-stack.md).

## Seed data cleanup

The test and demo data scripts mark generated players and campaigns with `is_seed = true` (delivered in migration `0003_seed_markers.sql`).

Seed and unseed scripts refuse to run unless `DATABASE_URL` points at a local host (`localhost`, `127.0.0.1`, `::1`, `postgres`, `host.docker.internal`). Pass `--allow-remote` to target another host; it is refused when `VERCEL_ENV=production`.

### Running unseed

Run the cleanup script to delete all seed players and seed campaigns along with their dependent records:

```bash
bun scripts/unseed.ts
```

- Deletes seed players and their dependent rows (`daily_submissions`, `ad_entries`, `votes`, `ad_reports`, `inventory`, `points_ledger`).
- Deletes seed campaigns and their remaining ad entries.
- Safely disables the `points_ledger_append_only` trigger in a single transaction and re-enables it before committing.
- Fails closed: refuses to run if `NODE_ENV` is `production` or `VERCEL_ENV` is `production` or `preview`.
- Safe to run multiple times: a second run deletes nothing and exits 0.

### Removing is_seed

To permanently remove the `is_seed` marker:

1. Remove `isSeed` from `players` and `campaigns` in `src/server/db/schema.ts`, and generate a migration to drop the columns (or delete `drizzle/0003_seed_markers.sql` if unapplied to shared environments).
2. Delete `scripts/unseed.ts`.
3. Remove `is_seed: true` writes from seed scripts (such as campaign seed scripts in `scripts/`).

No runtime procedure, query, or leaderboard reads `is_seed`.

## What the repository gives you

- **Typed fullstack core:** Next.js 16 App Router, React 19, TypeScript strict mode, tRPC 11 with timing/error logging, and Zod input validation.
- **Database & Supabase readiness:** Drizzle ORM, SQL migrations in `drizzle/`, `DATABASE_DIRECT_URL` migration support, automatic transaction-pooler detection (`prepare: false` on port `6543`), and `make db-check` drift enforcement.
- **Security & RBAC boundary:** Isolated `src/server/auth/index.ts` (`getServerSession`, `protectedProcedure`, `linkedProcedure`, `adminProcedure`), sliding-window `src/server/api/rate-limit.ts`, fail-closed production env guards, `parseJsonBody`/`readRawBody` body-size caps, security headers, and constant-time cron auth in `src/server/cron.ts`.
- **Global payment interface:** Provider-agnostic `PaymentProvider` contract and webhook idempotency engine in `src/server/payments/` with hardened Stripe support (`5m` replay window, multi-`v1` secret rotation) and `/api/webhooks/payments/[provider]`.
- **Observability & growth (dormant until keys are set):**
  - `src/instrumentation.ts` (`onRequestError`), structured JSON logs with `x-request-id`, and optional zero-dep Sentry reporting via `SENTRY_DSN`.
  - Tamper-proof server analytics (`trackServer`, `getFeatureFlag`), client-safe `/api/analytics`, and opt-in `<AnalyticsProvider />` for privacy-masked PostHog Session Replay, Heatmaps, and A/B flags.
  - Built-in accessible `<FeedbackDialog />` in `src/features/feedback/` backed by tenant-isolated Postgres storage.
- **UI & component review:** Tailwind CSS 4, shadcn/ui primitives (`src/shared/components/ui/`), brand tokens in `packages/shared/tokens.ts` with WCAG 2.2 AA `make contrast`, and Storybook (`.storybook/`) + Playwright smoke/crawl/axe checks (`e2e/`).
- **Automated engineering gates:** `make verify` (fast hook gate with unit tests) and `make check` (full CI suite: typecheck, Biome, markdownlint, Vitest + coverage, production build, knip, fallow dupes, ast-grep boundaries, repo policy, tokens, contrast, brand check, migration drift).

## After creating your repo

1. Run `make doctor` to verify runtime tools, `.env`, DB reachability, and migration state.
2. Run `make template-debt` to view every `TEMPLATE-TODO` marker you need to resolve.
3. Run `make brand-check` to inspect `TEMPLATE-BRAND` slots (name, URLs, legal copy, colors).
4. Check `docs/recipes/` (including [mobile-tokens](docs/recipes/mobile-tokens.md)) to plug in Better Auth / Supabase Auth, additional global payment providers, AI metering/evals/crons, Uniwind tokens, or a pre-launch waitlist. Need to skip Storybook or payments on a project? Remove `.storybook/` + `src/**/*.stories.tsx` or `src/server/payments/` + `src/app/api/webhooks/` cleanly.

## Commands

| Command              | What it does                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------- |
| `make setup`         | Install dependencies and git hooks                                                          |
| `make doctor`        | Check Node, Bun, `.env`, Postgres reachability, and migration status                        |
| `make dev`           | Start the dev server                                                                        |
| `make verify`        | Fast gate (no DB, no build): typecheck, lint, unit tests, policy, db-check                  |
| `make check`         | Full CI gate suite; requires `DATABASE_URL` and migrated Postgres                           |
| `make test`          | Run all Vitest unit + `.db.test.ts` suites with coverage                                    |
| `make test-unit`     | Run fast unit tests only (no DB required)                                                   |
| `make lint`          | Biome and markdownlint                                                                      |
| `make fix`           | Apply Biome auto-fixes                                                                      |
| `make typecheck`     | Run `tsc --noEmit`                                                                          |
| `make build`         | Production Next.js build                                                                    |
| `make knip`          | Dead code check                                                                             |
| `make dupes`         | Duplicate code check                                                                        |
| `make anti-slop`     | ast-grep boundary rules and their tests                                                     |
| `make policy`        | Layout, docs, dependency ledger, and version drift checks                                   |
| `make audit`         | Dependency vulnerability audit                                                              |
| `make template-debt` | List `TEMPLATE-TODO` markers                                                                |
| `make tokens`        | Generate CSS variables from `packages/shared/tokens.ts`                                     |
| `make contrast`      | Fail token pairs below WCAG 2.2 AA                                                          |
| `make brand-check`   | Verify brand wiring and list `TEMPLATE-BRAND` slots                                         |
| `make licenses`      | License gate; generates `NOTICE`                                                            |
| `make security`      | Audit, pin hygiene, and 14-day new-dependency age check                                     |
| `make restore-drill` | Restore `BACKUP_FILE` into a scratch database                                               |
| `make seed`          | Seed deterministic demo data for two tenants                                                |
| `make stories`       | Start Storybook                                                                             |
| `make stories-build` | Build static Storybook bundle                                                               |
| `make e2e`           | Every Playwright spec: `PREVIEW_URL`, or `next dev` on 3100 with fakes + mock rooms on 8788 |
| `make crawl`         | Sitemap crawler checking for console/page errors                                            |
| `make a11y`          | Playwright axe accessibility checks at 375px and 1280px                                     |
| `make lighthouse`    | Lighthouse performance and a11y budgets                                                     |
| `make static-routes` | Verify public marketing/legal routes prerender                                              |
| `make db-generate`   | Generate a SQL migration from `src/server/db/schema.ts`                                     |
| `make db-migrate`    | Apply SQL migrations in `drizzle/`                                                          |
| `make db-check`      | Verify `drizzle/` matches `src/server/db/schema.ts` with zero drift                         |
| `make db-push`       | Sync schema directly without a migration file (local scratch only)                          |

## Project layout

| Path                     | Holds                                                       |
| ------------------------ | ----------------------------------------------------------- |
| `src/app/`               | Next.js App Router pages, layouts, and API route handlers   |
| `src/features/`          | Feature slices (`feedback` and your domains)                |
| `src/server/`            | Auth, tRPC, Drizzle DB, payments, rate limit, logs, metrics |
| `src/shared/`            | Env config, site brand, UI primitives, `AnalyticsProvider`  |
| `src/instrumentation.ts` | Next.js server boot & `onRequestError` observability hook   |
| `packages/shared/`       | Brand color tokens and client/server analytics taxonomy     |
| `drizzle/`               | Generated SQL migrations and snapshots                      |
| `e2e/`                   | Playwright smoke, crawler, and axe specs                    |
| `.storybook/`            | Storybook configuration and mock tRPC/theme providers       |
| `docs/`                  | ADRs, dependency ledger, and copy-paste integration recipes |

See [ARCHITECTURE.md](ARCHITECTURE.md) for the code map and [RUNBOOK.md](RUNBOOK.md) for operations.
