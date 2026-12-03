# RUNBOOK

Operations for this product. Fill the bracketed slots when you go live.

## Deploy

- Push to `main`: `.github/workflows/deploy.yml` runs inside GitHub environment `production` in strict order, stopping at the first failure:
  1. `make db-migrate` against production `DATABASE_DIRECT_URL`.
  2. `bunx wrangler deploy --env production` in `workers/` (`workers/wrangler.jsonc`).
  3. `bunx vercel deploy --prod` to Vercel (`vercel.json` sets `regions: ["sin1"]`, `git.deploymentEnabled.main: false`, and the nightly `/api/cron/retention` schedule).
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
