# Development

Setup, commands and gates are in [README.md](README.md) and [AGENTS.md](AGENTS.md). This file holds local-only tooling notes.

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
3. Run `make dev-all`. Note that `make mock-rooms` listens on the same port (`8787`) as `make workers-dev`, so run only one of the two at a time.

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
| `PAYMENT_PROVIDER`                                                                                                                                                     | app server                             | `stripe`                                                          | `stripe`                                      | `stripe`                                         |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`                                                                                                                           | app server                             | test key; secret from `stripe listen`                             | Req: test-mode key and endpoint secret        | Req: live key and endpoint secret                |
| `NEXT_PUBLIC_SITE_URL`                                                                                                                                                 | browser, app server                    | unset; `http://localhost:3000` is used                            | unset; the Vercel host is used                | Req: canonical `https://` URL                    |
| `NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL`                                                                                                                            | browser, app server                    | unset                                                             | set by Vercel                                 | set by Vercel                                    |
| `NEXT_PUBLIC_CONTACT_EMAIL`                                                                                                                                            | browser, app server                    | optional; defaults to `privacy@`/`support@` on the site host      | optional                                      | optional                                         |
| `VERCEL_ENV`                                                                                                                                                           | app server                             | unset                                                             | set by Vercel                                 | set by Vercel                                    |
| `CRON_SECRET`                                                                                                                                                          | app server                             | any value                                                         | Req: random                                   | Req: random                                      |
| `RESEND_API_KEY`, `EMAIL_FROM`                                                                                                                                         | app server                             | optional; console mail in dev                                     | optional (`EMAIL_FROM` required if key set)   | optional (`EMAIL_FROM` required if key set)      |
| `POSTHOG_API_KEY`, `POSTHOG_HOST`                                                                                                                                      | app server                             | optional (dormant when unset)                                     | optional                                      | optional                                         |
| `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, `NEXT_PUBLIC_POSTHOG_REPLAY`, `NEXT_PUBLIC_POSTHOG_HEATMAPS`                                                    | browser                                | optional (dormant when unset)                                     | optional                                      | optional                                         |
| `SENTRY_DSN`                                                                                                                                                           | app server                             | optional (dormant when unset)                                     | optional                                      | optional                                         |
| `POSTGRES_PORT`                                                                                                                                                        | compose only                           | `5432`                                                            | unset                                         | unset                                            |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`, `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`, `SUPABASE_AUTH_EXTERNAL_DISCORD_CLIENT_ID`, `SUPABASE_AUTH_EXTERNAL_DISCORD_SECRET` | local Supabase, `supabase config push` | test OAuth apps                                                   | preview OAuth apps                            | production OAuth apps                            |
| `SUPABASE_URL`, `APP_URL`                                                                                                                                              | Worker vars                            | `http://127.0.0.1:54321`, `http://localhost:3000`                 | preview project URL, preview app URL          | production project URL, production app URL       |
| `SUPABASE_JWT_SECRET`                                                                                                                                                  | Worker secret                          | local JWT secret from `supabase status`                           | unset (JWKS)                                  | unset (JWKS)                                     |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`                                                                  | CI only                                | unset                                                             | GitHub environment `preview`                  | GitHub environment `production`                  |

## Mock room server

`make mock-rooms` starts a local stand-in for the realtime Worker, so the room screens run with no Worker and no Supabase.

1. Run `make mock-rooms`. It listens on port 8787, or on `MOCK_ROOMS_PORT`.
2. Set `NEXT_PUBLIC_ROOMS_URL="ws://localhost:8787"` in `.env`, then run `make dev`.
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
