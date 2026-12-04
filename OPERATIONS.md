# Operations

Deploy, environments, integrations and the runbook for OddSketch. Variables are listed once, in the matrix in [DEVELOPMENT.md](DEVELOPMENT.md); setup steps for each service are in Integrations.

## Contents

- [Deploy](#deploy)
- [Endpoints](#endpoints)
- [Integrations](#integrations)
- [Where to look](#where-to-look)
- [Rollback](#rollback)
- [Restore](#restore)
- [Reset a remote database](#reset-a-remote-database)
- [Rotate secrets](#rotate-secrets)
- [Incident](#incident)
- [Launch checklist](#launch-checklist)
- [OAuth launch checklist (Google)](#oauth-launch-checklist-google)
- [Spend & Load](#spend--load)
- [Turning on email sign-in](#turning-on-email-sign-in)

## Deploy

- Push to `main`: `.github/workflows/deploy.yml` runs inside GitHub environment `production` in strict order, stopping at the first failure:
  1. `make db-migrate` against production `DATABASE_DIRECT_URL`.
  2. `bunx wrangler deploy --env production` in `workers/` (`workers/wrangler.jsonc`).
  3. `bunx vercel deploy --prod` to Vercel (`vercel.json` sets `regions: ["sin1"]`, `git.deploymentEnabled.main: false`, and the nightly `/api/cron/retention` schedule).

  The Vercel step fails with `TEAM_ACCESS_REQUIRED` when the author of main's HEAD commit is not on the owner's Vercel Hobby team. Workaround: the owner pushes a commit on top of main. Permanent fix: move to Vercel Pro and add the partner to the team.
- Preview per pull request: Vercel Git integration builds a preview URL (with deployment protection enabled). `.github/workflows/preview-checks.yml` runs inside GitHub environment `preview` to migrate the preview database (`make db-migrate`) and deploy the preview Worker (`bunx wrangler deploy --env preview`) before running `make e2e`, `make crawl`, `make a11y`, `make lighthouse`, and `make static-routes`.
- Supabase Auth config: push `[remotes.preview]` and `[remotes.production]` from `supabase/config.toml` with `supabase config push --project-ref <ref>`, and switch each hosted project's JWT signing keys to asymmetric once in the Supabase dashboard.

## Endpoints

| Environment | App                     | Database            | Webhook secret    |
| ----------- | ----------------------- | ------------------- | ----------------- |
| Local       | <http://localhost:3000> | Local Supabase / PG | `whsec_test_...`  |
| Preview     | Branch URL from the PR  | Preview Supabase DB | Preview secret    |
| Production  | [canonical URL]         | Production Supabase | Production secret |

- **Health:** `GET /api/health` pings Postgres and returns `{ "ok": true }` with an `x-request-id` header. Point Better Stack or another uptime pinger here.
- **Webhooks:** `POST /api/webhooks/payments/[provider]` (and `POST /api/webhooks/stripe`) verifies raw-body HMAC signatures via `src/server/payments/`, enforces replay tolerance, and deduplicates `(provider, eventId)` in `webhook_events`. Test locally with `stripe listen --forward-to localhost:3000/api/webhooks/stripe`.

## Integrations

Every variable named here is in the matrix in [DEVELOPMENT.md](DEVELOPMENT.md), with its local, preview and production values. Optional services stay dormant until their key is set.

### Supabase

- **What it does:** hosts Postgres and Auth. Players start as anonymous guests and link a Google account or an email and password. Admins add a TOTP factor. Realtime is disabled.
- **Required:** yes. Production and preview refuse to boot without the URL and anon key.
- **Env keys:** `DATABASE_URL`, `DATABASE_DIRECT_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (guest merge), `SUPER_ADMIN_USER_IDS`, `ADMIN_SESSION_SECRET`.
- **Setup:**
  1. Create one project per environment (preview, production). Use the transaction pooler for `DATABASE_URL` and the direct connection for `DATABASE_DIRECT_URL`.
  2. Push the auth config with `supabase config push --project-ref <ref>`, then switch the JWT signing keys to asymmetric in the dashboard. `src/server/auth/verify.ts` checks tokens against the project's JWKS, and no request header sets identity.
  3. Turn on anonymous sign-ins and manual linking.
  4. Owner step after any change to the redirect URLs: run `supabase config push --project-ref <ref>` once for the preview ref and once for the production ref. Or set Authentication > URL Configuration in the dashboard to the same values: preview site URL `https://preview.oddsketch.io` with redirect `https://preview.oddsketch.io/**`; production site URL `https://oddsketch.io` with redirects `https://oddsketch.io/**` and `https://www.oddsketch.io/**`. A sign-in that returns to a URL not on the list lands on the site URL, on another origin, and the player arrives signed out.
  5. Owner step for the fixed preview domain, before the Supabase push: in Vercel, add the domain `preview.oddsketch.io` to the project and assign it to the preview branch used for testing (Settings > Domains > Git branch), then add the DNS record Vercel shows. Supabase redirect lists never use a `vercel.app` wildcard, because `*` spans hyphens and could match another account's project. Per-PR preview URLs therefore do not support Google sign-in; email and password still work there.
  6. Email sign-in has its own steps in "Turning on email sign-in".

### Vercel and Edge Config

- **What it does:** hosts the app in the `sin1` region, runs the three nightly crons in `vercel.json`, and builds a protected preview per pull request. Edge Config holds the feature-flag store.
- **Required:** Vercel yes; Edge Config optional (`FEATURE_FLAGS_OVERRIDE` or the defaults apply when it is unset).
- **Env keys:** `NEXT_PUBLIC_SITE_URL`, `CRON_SECRET`, `EDGE_CONFIG`; CI uses `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.
- **Setup:** link the project, set the production and preview variables, and turn on deployment protection and a spend cap. Cron routes call `cronAuthorized` from `src/server/cron.ts`, which compares the bearer token with `CRON_SECRET` in constant time. Generate the secret with `openssl rand -hex 32` and Vercel sends it on each run. A new cron needs a route that checks it and a `crons` entry in `vercel.json`.

### Cloudflare Workers and Durable Objects

- **What it does:** runs Ghost Rooms. One Room Durable Object per room and one Lobby Durable Object hold turns, the fuse, hearts and the public room list.
- **Required:** yes for multiplayer; Daily Dig works without it.
- **Env keys:** `WORKER_URL`, `WORKER_SECRET`, `POWERUP_PROOF_SECRET`, `NEXT_PUBLIC_ROOMS_URL`; CI uses `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
- **Setup:** `workers/wrangler.jsonc` defines the `preview` and `production` environments. Set the two secrets on each Worker with `bunx wrangler secret put` (see "Rotate secrets"), deploy with `bunx wrangler deploy --env <env>`, and create the spend policies in "Spend & Load".

### Google Cloud OAuth client

- **What it does:** lets a guest link a Google account through Supabase Auth.
- **Required:** no for guest play; yes for linked accounts, Request voting and admin sign-in.
- **Env keys:** `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`, `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`.
- **Setup:** create an OAuth client of type Web application. It must list `https://<ref>.supabase.co/auth/v1/callback` for the preview ref and for the production ref (and `http://127.0.0.1:54321/auth/v1/callback` locally) as redirect URIs. Put the client id and secret in the environment, then run `supabase config push`.
- **The "continue to `<ref>.supabase.co`" text:** Google's consent screen names the redirect host, so players see the Supabase project address instead of OddSketch. There are two fixes, and the owner picks one:
  - **Supabase custom auth domain.** A paid Supabase add-on. Auth then runs on a domain you own, such as `auth.oddsketch.io`, and the consent screen shows that domain.
  - **Google OAuth consent-screen branding.** Set the app name, logo, homepage and privacy links on the consent screen, then submit it for brand verification. A verified app shows its own name and logo. The text can still show the Supabase host until verification completes.
- **Checklist:** work through "OAuth launch checklist (Google)" before launch.

### Stripe

- **What it does:** takes payments for sponsor purchases through hosted checkout. Points are never sold on their own. Every provider sits behind one order port, `OrderPaymentProvider` in `src/server/payments/port/types.ts`, and every webhook goes through `src/server/payments/port/webhook.ts`, which records each event once in `webhook_events`.
- **Required:** only to take payments. Without keys, checkout stays off and the webhook route answers 503.
- **Env keys:** `PAYMENT_PROVIDER`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`. Adyen is the second adapter: `ADYEN_API_KEY`, `ADYEN_MERCHANT_ACCOUNT`, `ADYEN_HMAC_KEY`, `ADYEN_ENVIRONMENT`, `ADYEN_LIVE_URL_PREFIX`.
- **Setup:** create the webhook endpoint `POST /api/webhooks/stripe` (or `/api/webhooks/payments/<provider>`) with the same API version as the `stripe` package (`Stripe.API_VERSION`), and check it again when a dependency update moves `stripe` to a new major version. Test locally with `stripe listen --forward-to localhost:3000/api/webhooks/stripe`.
- **Add a provider:** create `src/server/payments/providers/<name>.ts` implementing `isConfigured`, `createCheckout`, `getOrderStatus`, `verifyWebhook` and `webhookAck`. Register it in `src/server/payments/port/registry.ts` and point the gateway's webhook at `/api/webhooks/payments/<name>`.

### Resend

- **What it does:** sends transactional email (account and sign-in mail, receipts) through the HTTP API in `src/server/email.ts`.
- **Required:** no. Local development prints mail to the console. Set a custom SMTP sender in Supabase before real players use email sign-in.
- **Env keys:** `RESEND_API_KEY`, `EMAIL_FROM` (required when the key is set).
- **Setup:** verify the sending domain in Resend and create an API key.

### PostHog

- **What it does:** product analytics from server events, plus opt-in session replay, heatmaps and experiment flags in the browser. The event taxonomy is `packages/shared/analytics.ts`.
- **Required:** no.
- **Env keys:** server `POSTHOG_API_KEY`, `POSTHOG_HOST`; browser `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`, `NEXT_PUBLIC_POSTHOG_REPLAY`, `NEXT_PUBLIC_POSTHOG_HEATMAPS`.
- **Setup:** set the server key for `trackServer` and `getFeatureFlag`. `<AnalyticsProvider />` stays dormant until `NEXT_PUBLIC_POSTHOG_KEY` is set. Read flags with `getFeatureFlag` on the server and `useFeatureFlag` in components.

### Sentry

- **What it does:** reports unexpected server errors with their `requestId` and digest. `src/instrumentation.ts` and `/api/trpc` forward them through `src/server/error-reporter.ts`, with no extra dependency.
- **Required:** no.
- **Env keys:** `SENTRY_DSN`.
- **Setup:** paste the DSN into the environment. Source maps and browser breadcrumbs need `@sentry/nextjs` wrapped around `next.config.js`, which is a new dependency and needs its rationale in the pull request.

### Google Search Console

- **What it does:** shows how Google indexes the site and lets the owner ask for a recrawl. The site name and favicon in search results come from the home page's `WebSite` JSON-LD and the crayon icon (`src/app/icon.svg`, `src/app/favicon.ico`).
- **Required:** no.
- **Env keys:** `GOOGLE_SITE_VERIFICATION`.
- **Setup:**
  1. Owner step: add `https://oddsketch.io` as a URL-prefix property in Search Console and choose the HTML tag method. Copy only the `content` value into `GOOGLE_SITE_VERIFICATION` for production, redeploy, then press Verify. A Domain property verified by DNS needs no variable.
  2. Submit `https://oddsketch.io/sitemap.xml` under Sitemaps.
  3. Use URL Inspection on the home page and press Request indexing. Google refreshes the favicon and site name on its own crawl schedule, which can take a few weeks.
  4. Check share previews with the platform debuggers: [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/) (also refreshes WhatsApp), [LinkedIn Post Inspector](https://www.linkedin.com/post-inspector/), and Telegram's `@WebpageBot`.

### AI moderation key

Not needed. Recognition runs in the browser, and no code reads an AI or moderation key. Request drawings go to staff review (`pending`), and staff-uploaded reference pictures are accepted after a type and size check. Three player reports hide a drawing until staff rule on it.

## Where to look

| Signal        | Home                                                                  |
| ------------- | --------------------------------------------------------------------- |
| App logs      | Vercel runtime logs                                                   |
| Worker logs   | Cloudflare Workers logs (`wrangler tail --env production`)            |
| Request trail | JSON lines with `requestId` (`x-request-id` header & error responses) |
| Errors        | `src/instrumentation.ts` logs + Sentry project when `SENTRY_DSN` set  |
| Database      | Supabase Postgres logs                                                |
| Webhooks      | Gateway dashboard + `webhook_events` table                            |
| Email         | Resend dashboard                                                      |
| Analytics     | PostHog project (server events + optional replay/heatmaps/flags)      |
| Uptime        | Better Stack `/api/health` monitor                                    |

## Rollback

- **App:** Instant rollback on Vercel to the previous deployment.
- **Worker:** Roll back via Cloudflare Workers deployments (`bunx wrangler rollback --env production` in `workers/`).
- **Database:** Forward-fix only. Never edit or roll back an applied migration; generate a new forward migration with `make db-generate`.
- **Feature kill-switches:** Gate risky features behind feature flags (`getFeatureFlag` / `useFeatureFlag`) or environment flags defaulting to off.

## Restore

Hosted Supabase takes the database backups.

1. In the Supabase dashboard, open Database > Backups and restore the backup you need into a new project.
2. Point `DATABASE_URL` and `DATABASE_DIRECT_URL` at the new project.
3. Test restores quarterly and before launch.

Last drill: [date, by whom, result].

## Reset a remote database

Use this only before launch, while the database holds no data worth keeping. After launch, forward-fix with a new migration (see "Rollback").

1. Set `DATABASE_DIRECT_URL_<REF>` for the project in your shell, with `<REF>` the Supabase project ref in upper case. The URL host must name that ref (`db.<ref>.supabase.co`, or a pooler URL whose user is `postgres.<ref>`).
2. Run `bun scripts/db-reset-remote.ts --ref <ref>`. It refuses a ref without a matching variable, prints the schemas and `auth.users` rows it will drop, and waits for you to type `RESET <ref>`.
3. In one transaction it drops `public` and `drizzle`, recreates `public` with Supabase's grants and default privileges, and deletes every `auth.users` row. Then it runs `bun run db:migrate` and prints the cosmetic and power-up counts.
4. The catalogue and power-ups arrive with `drizzle/0001_seed.sql`, so no seeder run is needed. The deploy runs only `make db-migrate`.
5. Reset preview first and check the preview app, then reset production, then push to `main`.
6. Clear the Durable Object state, which still holds rooms for players that no longer exist. Cloudflare deletes a class only when the deployed Worker no longer binds or exports it, so this takes two deploys per environment:
   1. From `workers/`, deploy a stand-in Worker under the same name (`oddsketch-rooms-<env>`) with no Durable Object bindings or class exports. Give it the repo's migration list plus a new tag with `deleted_classes: ["RoomDO", "LobbyDO"]`. Rooms are offline until the next step.
   2. Add that delete tag and a following tag with `new_sqlite_classes: ["RoomDO", "LobbyDO"]` to `workers/wrangler.jsonc`, then deploy the real Worker with `bunx wrangler deploy --env <env>` and the `--var` values from the workflow.
   3. Check `/health` on the Worker, then push the config change to `main`.

   The tag list in `workers/wrangler.jsonc` must match what Cloudflare has applied, which is v1 to v3 after the 2026-12-04 reset. A later reset adds new tags such as v4 and v5. A brand-new environment would receive all the tags in one upload, which is untested; reset it with `bunx wrangler delete --env <env>` and a fresh deploy instead.

## Rotate secrets

1. Generate the new secret (at least 32 random bytes for `ADMIN_SESSION_SECRET`, `WORKER_SECRET`, and `POWERUP_PROOF_SECRET`, distinct from each other and distinct between preview and production; or generate at the provider for `CRON_SECRET`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_SECRET_KEY`, `RESEND_API_KEY`, `POSTHOG_API_KEY`, `SENTRY_DSN`).
2. Update the value in Vercel (`production`, then `preview`). Stripe webhooks support multiple active `v1` signatures during rotation.
3. Rotate `WORKER_SECRET` and `POWERUP_PROOF_SECRET` in the app and the Cloudflare Worker together so both hold the same value in each environment: run `cd workers && bunx wrangler secret put WORKER_SECRET --env <env>` and `cd workers && bunx wrangler secret put POWERUP_PROOF_SECRET --env <env>` alongside updating Vercel.
4. Redeploy and confirm `/api/health`, Worker `/health`, room creation, and a test webhook succeed.
5. Revoke the old value at the provider.

## Incident

1. Check uptime monitor, Sentry issues, and logs filtering by `requestId` / `error.digest`.
2. Mitigate: roll back deployment, toggle feature flag, or scale database pooler.
3. Ship a forward fix on `main` with a regression test.
4. Record the incident summary within 24 hours.

## Launch checklist

Do not launch if any check fails. `$SITE` is the canonical production site URL (`NEXT_PUBLIC_SITE_URL`) and `$ROOMS` is the production Worker host.

| Check                       | Command                                                                                                                                                                                                            | Pass when                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Gates                       | `make check`                                                                                                                                                                                                       | exit 0                                                                  |
| Licences and security       | `make licenses security`                                                                                                                                                                                           | exit 0                                                                  |
| Template debt               | `make template-debt brand-check`                                                                                                                                                                                   | exit 0                                                                  |
| Env matrix matches the code | `bun run test:unit scripts/env-matrix.test.ts`                                                                                                                                                                     | exit 0                                                                  |
| Production app variables    | `vercel env ls production`                                                                                                                                                                                         | every production "Req" variable of the matrix is listed                 |
| Worker secrets              | `cd workers && bunx wrangler secret list --env production`                                                                                                                                                         | `WORKER_SECRET` and `POWERUP_PROOF_SECRET` are listed                   |
| Supabase Auth config        | `supabase config push --project-ref <production ref>`                                                                                                                                                              | reports no change                                                       |
| Auth providers live         | `curl -fsS "$NEXT_PUBLIC_SUPABASE_URL/auth/v1/settings" -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY"`                                                                                                               | `google` and `anonymous_users` are `true`                               |
| Migrations applied          | `gh run list --workflow deploy.yml --branch main --limit 1`                                                                                                                                                        | the latest run succeeded                                                |
| RLS on every table          | `psql "$DATABASE_DIRECT_URL" -Atc "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity"`                         | `0`                                                                     |
| No public policies          | `psql "$DATABASE_DIRECT_URL" -Atc "select count(*) from pg_policies where schemaname = 'public'"`                                                                                                                  | `0`                                                                     |
| App health                  | `curl -fsS "$SITE/api/health"`                                                                                                                                                                                     | `{"ok":true}`                                                           |
| Worker health               | `curl -fsS "https://$ROOMS/health"`                                                                                                                                                                                | `{"ok":true}`                                                           |
| Socket refuses a bad token  | `curl --http1.1 -s -o /dev/null -w '%{http_code}' -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' "https://$ROOMS/lobby?token=x"` | `401`                                                                   |
| Admin hidden                | `curl -s -o /dev/null -w '%{http_code}' "$SITE/admin"`                                                                                                                                                             | `404`                                                                   |
| No hard-coded domain        | `bun run test:unit src/shared/config`                                                                                                                                                                              | exit 0                                                                  |
| Cloudflare spend policies   | `cf billing spend-policies list`                                                                                                                                                                                   | one enabled limit and one alert for `workers` and for `durable_objects` |
| Spike S2 on production      | `bun workers/scripts/load.ts --url "wss://$ROOMS" --minutes 5`                                                                                                                                                     | exit 0 (median under 150 ms)                                            |

## OAuth launch checklist (Google)

- [ ] Homepage and `/privacy` hosted on the same verified domain.
- [ ] `/privacy` linked from the footer and accurately discloses user data handling.
- [ ] Every redirect URI authorized in the OAuth client; brand verification submitted before launch.

## Spend & Load

| Item                       | Guardrail                                                                                                                                                                                                                                                |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vercel                     | Spend management cap enabled; deployment protection on preview URLs                                                                                                                                                                                      |
| Cloudflare Durable Objects | USD 20 `usage_block` limit and USD 10 `notification` alert: `cf billing spend-policies create --product durable_objects --type usage_block --amount 20` and `cf billing spend-policies create --product durable_objects --type notification --amount 10` |
| Cloudflare Workers         | USD 10 `usage_block` limit and USD 5 `notification` alert: `cf billing spend-policies create --product workers --type usage_block --amount 10` and `cf billing spend-policies create --product workers --type notification --amount 5`                   |
| Database                   | `DATABASE_URL` uses transaction pooler (`prepare: false`) in prod                                                                                                                                                                                        |
| Public API                 | Rate-limiting enabled on public routes via `src/server/api/rate-limit.ts`                                                                                                                                                                                |

Benchmark the primary read/write paths at 10x expected peak against a staging/preview environment before launch: [date, p95 latency, verdict].

## Turning on email sign-in

Email and password sign-in sits behind the `password_login` flag, off by default. Do these cloud steps before turning the flag on for players. Owner only; the app does not change these settings.

1. Authentication > Providers: turn on the Email provider.
2. Authentication > Sign In / Providers > Email: turn on "Confirm email".
3. Authentication > Sign In / Providers: turn on manual linking, so a guest keeps the same player id after sign-up.
4. Minimum password length: 6 (matches `minimum_password_length` in `supabase/config.toml`).
5. Authentication > URL Configuration: site URL is the production origin. Add `https://<site>/account/password` and `https://<site>/**` to the redirect URLs.
6. Authentication > Emails > SMTP: set a custom SMTP sender before real players use it. The built-in mailer sends only a few emails an hour.
7. Set `password_login` to true in the flag store, then check that the account panel shows "or use email" under the Google button.

Rollback: set `password_login` back to false. The form hides at the next flag read, and existing email players keep their accounts.
