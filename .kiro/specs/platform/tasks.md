# Implementation Plan: Platform (backend)

**Goal:** Build the shared backend every pillar stands on: verified Supabase identity, a guarded tRPC route skeleton, the T6 schema with RLS, retention cleanup, an honest points ledger, and local verification of all of it, plus the environment matrix, the deploy path to Vercel, hosted Supabase and Cloudflare, and a launch checklist.

**Architecture:** `getServerSession` verifies a bearer token with `supabase-js` `auth.getClaims()` and maps claims to `{ id, linked, provider }`. Procedure levels plus one shared set of rate-limit classes guard stub routers that the pillar specs fill in. Drizzle owns tables, triggers and `.enableRLS()`; `supabase/migrations/` holds no table statement. Spending locks the player's row inside one transaction.

**Tech Stack:** Next.js 16, tRPC 11, Drizzle 0.45.4 and drizzle-kit 0.31.11, `@supabase/supabase-js` 2.119.2, Vitest (node only, no jsdom), `fast-check`, Supabase CLI 3.4.0 or newer, compose Postgres 19.

**Spec:** `.kiro/specs/platform/requirements.md` and `design.md`. The plan argues from the spec, so executors read both. Pillar specs list what they need from this plan under "Requirements on the platform ..." in their own `requirements.md`; every item there is delivered by a task below.

**Split:** this file is the backend plan (Weishen, `@weishenl`). The frontend plan is `.kiro/specs/platform/tasks-frontend.md` (Zhong Yan); the platform spec names no screens, so it has one small task, F1, which wires task 14's modules into `src/trpc/react.tsx` and covers requirement 2.1. The two plans together cover every requirement number.

## Global Constraints

- Test commands. Unit project (no database, no Supabase): `make test-unit`. One database test file: `bun run test --project=db <file>` (needs `docker-compose up -d postgres` and `make db-migrate` first, with `DATABASE_URL=postgresql://postgres:password@localhost:5432/OddSketch`). Everything with coverage: `make test`. Gates: `make lint`, `make typecheck`, `make policy`, `make anti-slop`, `make knip`, `make db-check`.
- `*.test.ts` is the unit project, `*.db.test.ts` the db project (`vitest.config.ts`). No Playwright, no `*.test.tsx`, no jsdom: browser-side code is tested as plain functions in node with the Supabase client mocked.
- Identity never comes from a request header (1.3). `SUPABASE_SERVICE_ROLE_KEY` never appears under `client` in `src/shared/config/env.js` (10.3).
- Rate limits exactly: dailySubmit 10/min, vote 30/min, adSubmit 5/hour, roomCreate 10 per 10 min, read 120/min, shop 20/hour, write 30/min (5.1, 5.3); admin-access adds admin 60/min.
- Retention exactly: strokes 30 days, rooms 24 h after `last_activity_at`, `match_results` 30 days after `ended_at`, unpinned ads 90 days, votes 30 days after the campaign's `voting_ends_at`; cut-offs are strict, a row exactly on the cut-off stays (8.1).
- Every `public` table has RLS on and no policy (6.2). Only Backend_Owner tickets edit `src/server/db/schema.ts` and `drizzle/` (6.11); the platform migrations are `0001_*` core schema, `0002_points_ledger_append_only`, `0003_seed_markers`, `0004_daily_rounds`, in that order, and are never edited after they are applied.
- This plan does not edit `packages/shared/analytics.ts`; ad-bounties task 12 alone adds the `vote` server event there.
- Feature barrels: `src/features/points/index.ts` (task 10) is the only path pillar code under `src/features/**` uses for the ledger. Server code imports only pure names from any barrel.
- Only new direct dependency: `fast-check` (dev), with its rationale in the pull request description (10.5).
- Commits: Conventional Commits, no AI trailers. Stage explicit paths and use `git commit -m "..." -- <paths>`; never `git add -A`, `git add .` or `git commit -a`. Generated files (`drizzle/*.sql`, `drizzle/meta/*`) are listed in the task that creates them. Never write `.env` files (a hook blocks it); `.env.example` is allowed.
- Paths marked (planned) do not exist yet; the task that lists them under `create` makes them.

## Review Focus

Input classes the spec implies and the owning task's tests pin, most likely first:

- A spend of exactly the whole balance succeeds; a spend one point over, or an `earnPoints` amount of 0, -1 or 1.5, changes nothing and throws or returns `ok: false` (task 10).
- `Authorization` values that are not `Bearer <token>`: `bearer x`, `Basic x`, `Bearer ` with nothing after it, a 100 kB string, and a verified token with no `sub`. All give null, never a throw (task 2).
- A guest on a linked route gets `FORBIDDEN` "Link your account to do this", never the route body (task 8). A guest on an admin route gets `NOT_FOUND` (admin-access).
- A player who links Google after earning points keeps the same id and balance, and `ensurePlayer` only fills the provider once (task 7).
- A room code freed by expiry is reusable, but a code whose row is 23 h 59 min old is not deleted (task 17).

## Tasks

- [x] 1. Test tooling: `fast-check` and the `callerAs` helper
  - Files: modify `package.json`, `bun.lock`; create `src/server/api/test-session.ts` (planned), `src/server/api/test-session.test.ts` (planned)
  - Consumes: nothing
  - Produces: `fast-check` installed (platform task 1 is the only task that installs it; the other specs only depend on it); `callerAs(session: SessionUser | null, router = appRouter)` returning `createCallerFactory(router)(ctx)` where `ctx = { db, session, ownerId: session?.id ?? null, requestId: "test", headers: new Headers() }`. The optional `router` lets a pillar test build a caller for a router it created itself (ghost-rooms `createRoomsRouter({ random })`) without rebuilding the context. `SessionUser` still has only `{ id }` here; task 2 adds `linked` and `provider`, and tests then pass full sessions.
  - Step 1: write the failing test in `test-session.test.ts`: `it("callerAs(null) is rejected as UNAUTHORIZED by a protected route")` calling `feedback.submit` with a valid input, `it("callerAs(session) passes the session guard")` asserting the same call does not reject with `UNAUTHORIZED`, and `it("callerAs(session, router) calls a router built in the test")` with a one-route `createTRPCRouter`. This is a unit test with no database; task 8 adds the `ensurePlayer` mock to it when `protectedProcedure` starts writing players.
  - Step 2: run `make test-unit`; expected FAIL, module `./test-session` not found
  - Step 3: `bun add -d fast-check`; write `callerAs`; the pull request description says why `fast-check` is needed (property-based tests for T10; Vitest has no generators or shrinking)
  - Step 4: run `make test-unit` and `make policy`; expected PASS
  - Step 5: commit `test(platform): add fast-check and callerAs session helper` with the four paths above
  - _Requirements: 3.7, 10.5_

- [x] 2. Verified identity: claims mapping, token verification, `getServerSession`
  - Files: modify `src/server/auth/index.ts`, `src/server/auth/index.test.ts`, `src/server/api/trpc.db.test.ts`, `src/features/feedback/server/router.db.test.ts`, `src/app/api/analytics/route.test.ts`; create `src/server/auth/verify.ts` (planned), `src/server/auth/verify.test.ts` (planned)
  - Consumes: `env.NEXT_PUBLIC_SUPABASE_URL`, `env.NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - Produces: in `index.ts`: `SessionUser { id: string; linked: boolean; provider: string | null }` (`provider` is the last entry of `app_metadata.providers` that is not `anonymous` when linked, else null; task 7 uses it), `Claims { sub: string; is_anonymous?: boolean; app_metadata?: { providers?: string[] } }`, `sessionFromClaims(claims: Claims): SessionUser`, `getServerSession(headers: Headers): Promise<SessionUser | null>`. In `verify.ts`: `verifyAccessToken(token: string): Promise<Claims | null>`, the only file that calls Supabase.
  - Step 1: rewrite the header tests in `src/server/auth/index.test.ts` as failing tests, mocking `./verify` with `vi.mock`:

    ```ts
    it("ignores x-user-id and x-user-role", async () => {
      await expect(getServerSession(new Headers({ "x-user-id": "alice", "x-user-role": "admin" }))).resolves.toBeNull();
    });
    it.each(["", "Bearer ", "bearer x", "Basic x", "x".repeat(100_000)])("returns null for %j", async (h) => {
      await expect(getServerSession(new Headers({ authorization: h }))).resolves.toBeNull();
    });
    it("returns null when the verifier returns null or a claim without sub", ...);
    it("maps a verified linked token", async () => {
      verify.mockResolvedValue({ sub: "u1", is_anonymous: false, app_metadata: { providers: ["anonymous", "google"] } });
      await expect(getServerSession(new Headers({ authorization: "Bearer t" }))).resolves.toEqual({ id: "u1", linked: true, provider: "google" });
    });
    it("carries no role", ...); // the session has exactly id, linked and provider
    ```

  - Step 2: write `verify.test.ts` with a mocked `@supabase/supabase-js` `createClient`: `it("returns null when either Supabase env var is unset")`, `it("calls auth.getClaims(token) on a client built with persistSession false and autoRefreshToken false")`, `it("returns null when getClaims returns an error")`
  - Step 3: in the three header-using test files, replace `x-user-id` identities with `callerAs` (task 1) or, for the analytics route test, `vi.mock("~/server/auth")` returning a session; remove the `TRUST_IDENTITY_HEADER` cases from `trpc.db.test.ts` and `index.test.ts`; sessions now carry `linked: true, provider: null`
  - Step 4: run `make test-unit`; expected FAIL on the new auth tests
  - Step 5: implement `verifyAccessToken` and `getServerSession` (strip the exact prefix `Bearer `, case-sensitive; catch every error and return null) and `sessionFromClaims` (`linked = claims.is_anonymous === false`).
  - Step 6: run `make test-unit`; expected PASS. Run `bun run test --project=db src/server/api/trpc.db.test.ts src/features/feedback/server/router.db.test.ts`; expected PASS
  - Step 7: commit `feat(auth): resolve identity from verified Supabase token` with the paths above
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 3.2, 3.3, 3.7_

- [x] 2.1 Property test: P4, claims map to the linked flag
  - For any `sub` string and `is_anonymous` in {true, false, undefined}, `sessionFromClaims` returns `linked === (is_anonymous === false)` and no role; `fc.record` + `fc.oneof` in `src/server/auth/index.test.ts`; run `make test-unit`
  - _Validates: 3.2, 3.3_

- [x] 2.2 Property test: P5, bad tokens never produce a session
  - For any string as the `authorization` header (`fc.string()` and `fc.fullUnicodeString()`) and a mocked verifier that returns `{ sub: "u1" }` only for the exact token `good`, `getServerSession` resolves null or a session with `id === "u1"` and never throws; in `src/server/auth/index.test.ts`; run `make test-unit`
  - _Validates: 1.2, 1.3_

- [x] 3. Environment: boot guard for Supabase variables, remove `TRUST_IDENTITY_HEADER`
  - Files: modify `src/shared/config/env.js`, `vitest.config.ts`, `src/server/api/rate-limit.test.ts` (drop its `TRUST_IDENTITY_HEADER` stub, line 103), `.env.example`, `README.md` (env table row and the note on line 32), `RUNBOOK.md`, `ARCHITECTURE.md`, `ARCHITECTURE.md`, `OPERATIONS.md`, `.github/workflows/dast.yml`; create `src/shared/config/env.test.ts` (planned)
  - Consumes: the `SessionUser` change from task 2
  - Produces: no `TRUST_IDENTITY_HEADER` anywhere (`git grep -n TRUST_IDENTITY_HEADER` returns nothing outside `.kiro/specs/`); a boot guard in the server-only block at the bottom of `env.js`: when (`NODE_ENV === "production"` and `process.env.NEXT_BUILDING !== "1"`) or `VERCEL_ENV` is `production` or `preview`, a missing `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` throws an `Error` whose message names the variable
  - Step 1: write failing tests in `env.test.ts`, each with `vi.resetModules()` and `vi.stubEnv`: `it("throws naming NEXT_PUBLIC_SUPABASE_URL in production when unset")`, same for the anon key and for `VERCEL_ENV=preview`, `it("does not throw in development or test when both are unset")`, `it("does not throw during next build")` (`NEXT_BUILDING=1`), `it("never lists SUPABASE_SERVICE_ROLE_KEY under client")` reading `env.js` as text and asserting the `client:` block does not contain it, and `it("env.js no longer mentions TRUST_IDENTITY_HEADER")`
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: edit `env.js` (replace the `TRUST_IDENTITY_HEADER` schema entry, runtimeEnv entry and guard), then remove the variable from the other files listed, from `.env.example` and the README env table together, and update the README paragraph to say identity comes from Supabase tokens
  - Step 4: run `make test-unit`, `make policy`, `make lint`; expected PASS
  - Step 5: commit `feat(env): require Supabase variables in production, drop header identity`
  - _Requirements: 1.4, 1.5, 3.7, 10.1, 10.3, 10.4_

- [x] 4. Core schema and migration `0001`
  - Files: modify `src/server/db/schema.ts`; create `src/server/db/schema.db.test.ts` (planned), `drizzle/0001_*.sql` and `drizzle/meta/0001_snapshot.json` and `drizzle/meta/_journal.json` (generated by `make db-generate`)
  - Consumes: the existing `pgTable((d) => ...)` style and `webhookEvents`, `feedback`, `examples`
  - Produces: Drizzle tables, exported by name `players`, `dailyPrompts`, `dailySubmissions`, `rooms`, `matchResults`, `campaigns`, `adEntries`, `adReports`, `votes`, `pointsLedger`, `inventory`, with the columns, uniques, checks and indexes of the table in requirement 6 (task 22 brings the already-built `daily_prompts` and `daily_submissions` to their requirement 6 shape) (including `players.character` default `"ghost"`, `daily_submissions.valid`, `match_results.match_id/ended_at/winner_id`, `campaigns.status/voting_ends_at` with `varchar` + `check`, `ad_entries.pin_rank` and unique `(campaign_id, player_id)`); `.enableRLS()` on every table including `webhook_events`, `feedback`, `examples`. `players.id` and every player reference are `uuid`; `campaigns.id` and `ad_entries.id` are `uuid().defaultRandom().primaryKey()`, so `ad_entries.campaign_id`, `ad_reports.ad_id`, `votes.campaign_id`, `votes.ad_low_id`, `votes.ad_high_id` and `votes.winner_id` are `uuid` too; other surrogate ids are identity integers; `points_ledger.id` is `bigint`; `rooms.code` is `char(4)`; `players` has no foreign key to `auth.users` (A3). No `is_seed` here (task 18).
  - Step 1: write the failing db test `schema.db.test.ts`, one `it` per rule, inserting rows with `db` and asserting the Postgres error with `rejects.toThrow()` (the error is a Drizzle query error; read `.cause.code`): `it("campaigns.id and ad_entries.id are uuid with a default")` reading `information_schema.columns` (`data_type = 'uuid'`, `column_default` set), `unique (player_id, date) on daily_submissions` (6.5; task 22 changes it), `unique rooms.code`, `check rooms.code ~ '^[A-Z]{4}$'` rejects `"abc1"`, `unique votes (voter_id, ad_low_id, ad_high_id)`, `check ad_low_id < ad_high_id`, `check winner_id is one of the two`, `unique inventory (player_id, item)`, `unique daily_prompts date`, `unique ad_entries (campaign_id, player_id)`, `unique ad_reports (ad_id, reporter_id)`, `unique match_results.match_id`, `match_results.winner_id` not null, `campaigns` check `ends_at > starts_at` and `voting_ends_at > ends_at`, `points_ledger.delta = 0` rejected, `unique points_ledger (player_id, reason, ref_key)` where `ref_key` not null but two rows with null `ref_key` are allowed, deleting an `ad_entries` row cascades to its `votes` and `ad_reports`; and `it("creates no chat table")` listing `public` tables and asserting the set equals the 11 new tables plus `webhook_events`, `feedback`, `examples` (6.7). Each test cleans up its own rows in `afterEach`.
  - Step 2: run `bun run test --project=db src/server/db/schema.db.test.ts`; expected FAIL, tables missing
  - Step 3: edit `schema.ts`; run `make db-generate`; open the generated `0001_*.sql` and check it contains `ENABLE ROW LEVEL SECURITY` for every table and no `CREATE POLICY`
  - Step 4: run `make db-migrate` against compose Postgres (12.3: it reads `DATABASE_DIRECT_URL`, else `DATABASE_URL`), then the db test again; expected PASS. Run `make db-check`; expected PASS (12.4)
  - Step 5: commit `feat(db): add the T6 schema with RLS` with `src/server/db/schema.ts`, the test, and every file under `drizzle/` that `git status` shows as new or changed
  - _Requirements: 6.1, 6.2, 6.5, 6.6, 6.7, 6.8, 7.1, 12.1, 12.2, 12.3, 12.4, 12.6_

- [x] 5. RLS test and migration-folder guard
  - Files: create `src/server/db/rls.db.test.ts` (planned), `src/server/db/supabase-migrations.test.ts` (planned)
  - Consumes: the tables from task 4
  - Produces: a db test that fails when any `public` table lacks RLS or any `public` policy exists; a unit test that fails when a file in `supabase/migrations/` mentions a `public` table
  - Step 1: write `rls.db.test.ts`: `it("every public table has relrowsecurity")` querying `pg_class` joined to `pg_namespace` for `nspname = 'public'` and `relkind = 'r'` (excluding `__drizzle_migrations`), and `it("no public policies exist")` on `pg_policies`
  - Step 2: write `supabase-migrations.test.ts`: `it("supabase migrations reference no public table")` reading every `supabase/migrations/*.sql` and asserting none matches `/\bpublic\.|\b(from|into|update|on|table)\s+(players|rooms|votes|campaigns|ad_entries|ad_reports|inventory|points_ledger|match_results|daily_)/i`
  - Step 3: run `bun run test --project=db src/server/db/rls.db.test.ts` and `make test-unit`; expected PASS
  - Step 4: confirm 7.5 by reading the test query: it must select every `public` table whose `relrowsecurity` is false and assert that list is empty, so a table added without `.enableRLS()` makes it fail with the table's name in the message
  - Step 5: commit `test(db): assert RLS on every public table` with the two test files
  - _Requirements: 6.2, 7.2, 7.4, 7.5, 12.8_

- [x] 6. Append-only points ledger trigger, migration `0002`
  - Files: create `drizzle/0002_points_ledger_append_only.sql` (custom, `drizzle-kit generate --custom --name points_ledger_append_only`), `src/features/points/server/ledger-trigger.db.test.ts` (planned); modify `drizzle/meta/_journal.json` (generated)
  - Consumes: `pointsLedger` from task 4
  - Produces: trigger `points_ledger_append_only` (`before update or delete` on `public.points_ledger`, raises an exception); the trigger name is fixed because task 18 disables it by name
  - Step 1: write the failing db test: `it("rejects update")` and `it("rejects delete")` on a ledger row inserted directly with `db.insert(pointsLedger)` (no reason check exists yet), both `rejects.toThrow(/append-only/)`, and `it("still allows insert")`
  - Step 2: run `bun run test --project=db src/features/points/server/ledger-trigger.db.test.ts`; expected FAIL, update succeeds
  - Step 3: run `bunx drizzle-kit generate --custom --name points_ledger_append_only`, write the `create function ... returns trigger` and `create trigger points_ledger_append_only before update or delete on points_ledger for each row execute function ...` SQL, run `make db-migrate`
  - Step 4: run the db test, `make db-check`; expected PASS. Test rows cannot be deleted afterwards, so every test inserts under a fresh `crypto.randomUUID()` `player_id` (the ledger has no foreign key to `players`); say so in a comment
  - Step 5: commit `feat(db): make points_ledger append-only` with the new SQL, `drizzle/meta/*` changes and the test
  - _Requirements: 9.1, 12.7_

- [x] 7. Players: `generateHandle` and `ensurePlayer`
  - Files: create `src/server/auth/players.ts` (planned), `src/server/auth/players.test.ts` (planned), `src/server/auth/players.db.test.ts` (planned); modify `src/server/auth/index.ts`
  - Consumes: `players` table (task 4), `Claims`, `SessionUser` (task 2)
  - Produces: `generateHandle(random: () => number): string` (adjective + noun + 4 digits, for example "Moody Teapot 4821", 3 to 40 characters, no leading or trailing space, no control characters); `ensurePlayer(db: Db, session: SessionUser): Promise<void>` where `Db = typeof db` from `~/server/db`
  - Step 1: write failing tests: unit `it("handle looks like Adjective Noun 4821")` with a fixed `random`; db `it("creates the row once with a handle and null provider")` (call twice, one row, handle unchanged); db `it("fills linked_provider once for a linked session and leaves it after")`; db `it("a guest who links keeps the same id and the same points balance")` inserting one ledger row before linking; db `it("does not write on the second call for the same id")` spying `vi.spyOn(db, "insert")` and asserting one call across two `ensurePlayer` calls (the bounded in-process `Set`, 1.6)
  - Step 2: run `make test-unit` and `bun run test --project=db src/server/auth/players.db.test.ts`; expected FAIL
  - Step 3: implement. `insert ... on conflict (id) do nothing`; the provider update is `update players set linked_provider = <session.provider> where id = <session.id> and linked_provider is null`, run only when `session.linked` and `session.provider` is non-null; the seen-ids `Set` is capped (clear it when it reaches 10_000). Word lists are the builder's choice, at least 20 of each.
  - Step 4: run both commands again; expected PASS
  - Step 5: commit `feat(auth): create players lazily with a generated handle`
  - _Requirements: 1.6, 1.7_

- [x] 7.1 Property test: P7, handles are valid
  - For any `random` source built from `fc.array(fc.double({ min: 0, max: 0.999999 }), { minLength: 1 })` cycled, `generateHandle` returns 3 to 40 characters with no leading or trailing space and no control characters (`/\p{Cc}/u` does not match); in `src/server/auth/players.test.ts`; run `make test-unit`
  - _Validates: 1.6_

- [x] 8. Procedure levels
  - Files: modify `src/server/api/trpc.ts`, `src/server/auth/index.ts`, `src/server/api/test-session.test.ts` (add `vi.mock("~/server/auth/players", () => ({ ensurePlayer: async () => {} }))`, so task 1's unit test still needs no database once `protectedProcedure` calls `ensurePlayer`); create `src/server/api/procedures.db.test.ts` (planned)
  - Consumes: `ensurePlayer` (task 7), `SessionUser.linked` and `SessionUser.provider` (task 2)
  - Produces: `publicProcedure` (unchanged), `protectedProcedure` (UNAUTHORIZED without session, then `ensurePlayer(ctx.db, ctx.session)`), `linkedProcedure` (protected, then `FORBIDDEN` with message `Link your account to do this` unless `session.linked`). The admin level, `adminProcedure`, is built by [admin-access](../admin-access/requirements.md) and not here.
  - Step 1: write failing db tests with a throwaway router built in the test (`createTRPCRouter` and `createCallerFactory` from `trpc.ts`) with one route per level: `it("protected: no session is UNAUTHORIZED")`, `it("protected: a guest passes and gets a players row")`, `it("linked: a guest is FORBIDDEN with 'Link your account to do this'")`, `it("linked: a linked user passes")`, `it("the route body does not run when a guard rejects")` with a spy
  - Step 2: run `bun run test --project=db src/server/api/procedures.db.test.ts`; expected FAIL, `linkedProcedure` not exported
  - Step 3: implement in `trpc.ts`. Add `export const middleware = t.middleware;` for task 9. Keep `timingMiddleware` first.
  - Step 4: run that file and `make test-unit`; expected PASS
  - Step 5: commit `feat(trpc): add linked procedure and lazy player creation`
  - _Requirements: 1.6, 3.1, 3.4, 3.5_

- [x] 9. Rate-limit classes
  - Files: modify `src/server/api/rate-limit.ts`, `src/server/api/trpc.ts`, `src/server/api/rate-limit.test.ts`, `src/features/feedback/server/router.ts` (it imports `rateLimit` from `~/server/api/trpc` today; point it at `~/server/api/rate-limit`, no re-export, which would bring the import cycle back); create `src/server/api/limits.test.ts` (planned)
  - Consumes: `middleware` export from task 8, `createMemoryRateLimiter`, `clientIpFrom`
  - Produces: `rateLimit(opts: { limit: number; windowMs: number; keyPrefix?: string })` moved from `trpc.ts` into `rate-limit.ts` (which now imports `middleware` from `trpc.ts`; `trpc.ts` stops importing `rate-limit.ts`); `limits` with the six classes of the design, built once at module load; callers use `.use(limits.<class>)` only. A refused call throws `TRPCError` `TOO_MANY_REQUESTS` whose `cause` is a `RateLimitError` carrying the limiter's `retryAfterSeconds`; the `errorFormatter` in `trpc.ts` copies it to `data.retryAfterSeconds` (5.4). `RateLimitError` is defined in `trpc.ts` so the formatter needs no import from `rate-limit.ts`; the formatter becomes a named export `errorFormatter` so it can be unit-tested.
  - Step 1: write the failing test `limits.test.ts`: `it("limit values match the spec")` calling a throwaway route of each class `limit` times then expecting call `limit + 1` to reject `TOO_MANY_REQUESTS` (use a fake clock with `vi.useFakeTimers`, and a distinct caller id per class), `it("two routes of class read share one bucket")`, `it("a second caller is unaffected")`, `it("the limit runs after auth, so the key is the player id")` (two sessions behind one `x-forwarded-for` IP do not share a bucket), `it("a rejected call runs no body")`, `it("the refusal's cause carries retryAfterSeconds")`: exhaust `limits.dailySubmit` through a caller and expect the thrown `TRPCError`'s `cause` to be a `RateLimitError` whose `retryAfterSeconds` is an integer from 1 to 60; and `it("the error formatter copies it to data.retryAfterSeconds")`: call the formatter, exported from `trpc.ts` as a named function `errorFormatter` and passed to `initTRPC`, with that error and a minimal shape, and expect `data.retryAfterSeconds` (a caller does not run the formatter; HTTP responses do)
  - Step 2: run `make test-unit`; expected FAIL, `limits` not exported
  - Step 3: move `rateLimit`, add `limits` and `RateLimitError`, extend `errorFormatter`; update `rate-limit.test.ts` imports if they referenced `trpc.ts`; change the import in `src/features/feedback/server/router.ts`
  - Step 4: run `make test-unit`, `make typecheck`, `make knip`; expected PASS (no import cycle)
  - Step 5: commit `feat(trpc): one shared set of rate-limit classes`
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.7_

- [x] 9.1 Property test: P8, classes count exactly
  - For any class in `Object.keys(limits)` and any `n` from 1 to `limit + 5`, with all calls in one fake-clock window by one caller, exactly `min(n, limit)` succeed and the rest are `TOO_MANY_REQUESTS`; a second caller is unaffected; use a fresh caller id per run (`fc.uuid()`), `numRuns` 25; in `src/server/api/limits.test.ts`; run `make test-unit`
  - _Validates: 5.1, 5.2, 5.4_

- [x] 10. Points ledger functions
  - Files: create `src/features/points/server/ledger.ts` (planned), `src/features/points/server/ledger.db.test.ts` (planned), `src/features/points/index.ts` (planned), `src/features/points/index.test.ts` (planned)
  - Consumes: `pointsLedger`, `players` (task 4), trigger (task 6)
  - Produces: `type Tx`, `balanceOf(tx: Tx | Db, playerId: string): Promise<number>`, `earnPoints(tx: Tx, a: { playerId: string; amount: number; reason: LedgerReason; refKey?: string }): Promise<{ inserted: boolean }>`, `spendPoints(tx: Tx, a: { playerId: string; cost: number; reason: LedgerReason; refKey?: string }): Promise<{ ok: true; balance: number } | { ok: false; balance: number }>`, `LEDGER_REASONS` as a `const` tuple `["daily", "daily_streak", "ad_approved", "room_answer", "room_win", "shop_purchase"] as const` (the schema tickets of 6.11 append their own reasons) and `type LedgerReason`; the barrel `src/features/points/index.ts` re-exporting `earnPoints`, `spendPoints`, `balanceOf`, `LEDGER_REASONS`, `type Tx`, `type LedgerReason` (task 11 adds `pointsEarnedOn`). Pillar plans import these as `~/features/points` (the `feature-no-deep-imports` anti-slop rule rejects `~/features/points/server/ledger` inside `src/features/**`); `src/server/**` and `scripts/` may deep-import (9.13).
  - Step 1: write failing db tests, each using a fresh random player (insert into `players`; ledger rows cannot be deleted, so rows stay and player ids are unique): `it("balance is the sum of deltas and 0 for a new player")`, `it.each([0, -1, 1.5, Number.NaN])("earn rejects amount %s")`, `it("earn with a refKey twice records one row; the second call returns inserted false")` (9.4), `it("earn without a refKey records every call")`, `it("rejects a reason outside LEDGER_REASONS")` for both earn and spend, `it("spend of exactly the whole balance succeeds and leaves 0")`, `it("spend one over the balance inserts nothing and returns ok false with the balance")`, `it.each([0, -1, 1.5])("spend rejects cost %s")`, `it("LEDGER_REASONS contains every reason the pillars use")` asserting the seven values above; unit test `index.test.ts`: `it("the barrel exports the ledger functions")` asserting `earnPoints`, `spendPoints`, `balanceOf` and `LEDGER_REASONS` are properties of `await import("./index")` (the unit project sets a dummy `DATABASE_URL` and `~/server/db` builds a lazy client, so the import needs no database)
  - Step 2: run `bun run test --project=db src/features/points/server/ledger.db.test.ts`; expected FAIL
  - Step 3: implement. `earnPoints`: `insert ... on conflict do nothing` on the partial unique index, `inserted` from the returned row count. `spendPoints`: `select id from players where id = $1 for update`, then `balanceOf`, then insert `delta = -cost` only when `balance >= cost`.
  - Step 4: run the file, `make test-unit`, `make anti-slop`; expected PASS
  - Step 5: commit `feat(points): add append-only ledger earn and spend`
  - _Requirements: 9.2, 9.3, 9.4, 9.5, 9.6, 9.11, 9.13_

- [x] 10.1 Property test: P1, balance never negative
  - For any sequence of up to 30 operations, each `earn(amount)` or `spend(cost)` with amount and cost in 1 to 500, applied in order to one fresh player: after every step the balance is at least 0, and a spend returns `ok: false` exactly when its cost exceeds the balance before it. `fc.array(fc.tuple(fc.constantFrom("earn", "spend"), fc.integer({ min: 1, max: 500 })))`, `numRuns` 20, in `ledger.db.test.ts`
  - _Validates: 9.2, 9.5, 9.6, 9.7_

- [x] 10.2 Property test: P2, concurrent spends never overdraw
  - For any starting balance in 0 to 1000 and any array of 2 to 8 costs in 1 to 600, started together with `Promise.all`, each in its own `db.transaction`: the final balance is at least 0 and equals the start minus the costs of the spends that returned `ok: true`; `numRuns` 15; in `ledger.db.test.ts`
  - _Validates: 9.5, 9.7_

- [x] 10.3 Property test: P3, earn is idempotent per ref key
  - For any amount in 1 to 1000, reason from `LEDGER_REASONS`, non-empty ref key and call count `n` in 1 to 5, `earnPoints` called `n` times adds exactly one row and raises the balance by `amount` once; `numRuns` 20; in `ledger.db.test.ts`
  - _Validates: 9.4_

- [x] 11. `pointsEarnedOn`
  - Files: modify `src/features/points/server/ledger.ts`, `src/features/points/server/ledger.db.test.ts`, `src/features/points/index.ts`, `src/features/points/index.test.ts`
  - Consumes: `Tx`, `LedgerReason`, `earnPoints` (task 10)
  - Produces: `pointsEarnedOn(tx: Tx | Db, playerId: string, reasons: readonly LedgerReason[], utcDate: string): Promise<number>`, `utcDate` as `YYYY-MM-DD`; read-only, no lock; re-exported from `~/features/points` (the barrel test gains `pointsEarnedOn`). `earnPlayPoints` (sponsor-and-cosmetics S6) calls it with each Cap_Group's reasons, for example `["room_answer", "room_win"]`.
  - Step 1: write failing db tests (a separate commit from task 10, as ghost-rooms asked): `it("is 0 for a player with no rows")`, `it("sums only the listed reasons")`, `it("counts rows from 00:00:00.000Z up to but not including the next 00:00Z")` by inserting rows with explicit `created_at` of `2026-12-01T00:00:00.000Z`, `2026-12-01T23:59:59.999Z` and `2026-12-02T00:00:00.000Z` and asking for `"2026-12-01"` (expect the first two), `it("ignores other players")`, `it("includes negative deltas of a listed reason")`
  - Step 2: run `bun run test --project=db src/features/points/server/ledger.db.test.ts`; expected FAIL
  - Step 3: implement with `select coalesce(sum(delta), 0)::int` and a half-open range on `created_at`
  - Step 4: run the file; expected PASS
  - Step 5: commit `feat(points): add pointsEarnedOn for the daily room cap`
  - _Requirements: 9.12_

- [x] 12. `points` router: balance only
  - Files: modify `src/features/points/server/router.ts`, `src/features/points/server/router.db.test.ts`; delete `src/features/points/server/catalog.ts`
  - Consumes: `balanceOf` (task 10), `protectedProcedure` (task 8), `limits` (task 9), `routeContract["points.balance"]`
  - Produces: `pointsRouter` with `balance` only, on the contract schemas; no `spend` procedure and no catalogue constant. Purchases live in `cosmetics.buy` and `powerups.buy` (sponsor-and-cosmetics S4 and power-ups backend B4)
  - Step 1: write failing db tests with `callerAs`: `it("a guest can read their balance")`, `it("the points router has exactly balance")` (no `spend`, no conversion route, 9.10)
  - Step 2: run the proof; expected FAIL
  - Step 3: implement and delete `catalog.ts` and every test of `spend`
  - Step 4: run the proof and `make knip`; expected PASS
  - Step 5: commit `refactor(points): keep only the balance route`
  - Proof: `bun run test --project=db src/features/points/server/router.db.test.ts`
  - _Requirements: 4.5, 4.7, 9.10_

- [x] 13. Router skeleton for the other five routers
  - Files: create `src/features/daily-dig/server/router.ts`, `src/features/ghost-rooms/server/router.ts`, `src/features/ad-bounties/server/ads-router.ts`, `src/features/ad-bounties/server/votes-router.ts`, `src/features/admin/server/router.ts`, `src/server/api/not-implemented.ts`, `src/server/api/routes.test.ts` (all planned); modify `src/server/api/root.ts`
  - Consumes: all procedure levels (task 8), `limits` (task 9), `pointsRouter` (task 12)
  - Produces: `notImplemented(owner: string): never` (throws `TRPCError({ code: "NOT_IMPLEMENTED", message: "Owned by the <owner> spec" })`); a stub for every `routeContract` key whose owning spec has not built it, each `<level>Procedure.use(limits.<class>)` then `.query/.mutation(() => notImplemented("<owner>"))`; `daily.distribution` and `daily.summary` keep the return types daily-dig fixes (4.6); `admin.themeFailRates` sits in `adminRouter` with owner `admin-console`; the routers exported by name: `dailyRouter`, `roomsRouter`, `adsRouter`, `votesRouter`, `adminRouter` (and `pointsRouter` from task 12); `root.ts` registers `daily`, `rooms`, `ads`, `votes`, `points`, `admin` from those names and keeps `feedback` and `example`. These files are what the pillar specs replace; they keep the export name, must not add a second router and never edit `root.ts` (4.1). `routes.test.ts` holds an exported-for-test `unbuilt` array of route paths that still answer `NOT_IMPLEMENTED`; it starts as every stub, and each pillar router task removes its own routes from it (each such task lists `src/server/api/routes.test.ts` in its files).
  - Step 1: write the failing unit test `routes.test.ts`. Mock `~/server/auth/players` so `ensurePlayer` is a no-op (no database). Read the expected table (path, kind, level, class) from `routeContract` and assert: `it("the router has exactly the routeContract keys plus example")` comparing `Object.keys(appRouter._def.procedures)` (so `daily.rarity`, `daily.labelRarity`, `rooms.recordResult`, `rooms.recordMatch` and `points.spend` are absent, 4.5, and nothing like `rooms.stroke` or `rooms.guess` exists, 4.4); `it.each(routes)("%s: no session is UNAUTHORIZED, except public ads.list")`; `it("guest is FORBIDDEN with the link message on every linked route, including ads.report")` (4.8); `it("every admin route answers NOT_FOUND to a guest and to a linked non-admin")`; `it.each(routes)("%s: a permitted caller gets no guard error")` asserting the error, if any, is not `UNAUTHORIZED`, `FORBIDDEN` or `TOO_MANY_REQUESTS` (a built route may also answer `BAD_REQUEST` for the empty test input, which is fine); `it.each(unbuilt)("%s: still answers NOT_IMPLEMENTED")`, so a pillar that builds a route shrinks the list instead of breaking the test; `it("the limit applies before the body")`: calling `daily.today` 121 times as one player gives `TOO_MANY_REQUESTS` on call 121 while `ads.list` shares the `read` bucket per caller (use a fresh player id per test)
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement the five router files and `not-implemented.ts`, update `root.ts`
  - Step 4: run `make test-unit`, `make typecheck`, `make anti-slop`, `make knip`; expected PASS (knip may flag unused stub exports; the routers are used through `root.ts`)
  - Step 5: commit `feat(trpc): add guarded router stubs for every pillar route`
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.8_

- [x] 14. Browser auth functions and the tRPC auth header builder (plain modules, no React)
  - Files: create `src/features/auth/client.ts`, `src/features/auth/client.test.ts`, `src/features/auth/index.ts`, `src/trpc/headers.ts`, `src/trpc/headers.test.ts` (all planned)
  - Consumes: `env.NEXT_PUBLIC_SUPABASE_URL`, `env.NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - Produces: `getSupabaseBrowserClient(): SupabaseClient`, `ensureGuestSession(): Promise<{ ok: true } | { ok: false; message: string }>`, `linkProvider(provider: "google" | "discord"): Promise<{ ok: true } | { ok: false; message: string }>`, `getAccessToken(): Promise<string | null>`, all re-exported from `src/features/auth/index.ts` (the frontend plan adds nothing to it); `buildTrpcHeaders(getToken: () => Promise<string | null>): Promise<Headers>` in `src/trpc/headers.ts`, which sets `x-trpc-source: nextjs-react` and `Authorization: Bearer <token>` when a token exists. No component and no React import in either file. Frontend task F1 (`tasks-frontend.md`) wires these into `src/trpc/react.tsx`.
  - Step 1: write failing tests in node with `vi.mock("@supabase/supabase-js")`: `it("signs in anonymously when no session exists")`, `it("reuses an existing session and never calls signInAnonymously")` (2.2), `it("two simultaneous ensureGuestSession calls share one sign-in")` (2.2; React strict mode runs effects twice), `it("returns { ok: false, message } when anonymous sign-in fails, and calls it once, never in a loop")` (2.5), `it("linkProvider calls linkIdentity with the provider and a redirectTo")` (2.3), `it("linkProvider returns { ok: false, message } on error")`, `it("getAccessToken returns the current session's token, and the new one after a refresh")` (the mock `getSession` returns a different token on the second call), `it("the module exports no React component")` (2.6: no export name starts with an uppercase letter). In `headers.test.ts`: `it("adds a Bearer header when a token exists")`, `it("omits Authorization when there is no token")`, `it("reads the token on every call")` (2.4)
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement. The browser client is created lazily once with default storage.
  - Step 4: run `make test-unit`, `make typecheck`, `make anti-slop`; expected PASS
  - Step 5: commit `feat(auth): guest sign-in, identity linking and bearer header builder`
  - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6_

- [x] 15. `runRetention`
  - Files: create `src/server/retention.ts` (planned), `src/server/retention.db.test.ts` (planned)
  - Consumes: tables from task 4
  - Produces: `RetentionReport { strokesCleared: number; roomsDeleted: number; matchResultsDeleted: number; adsDeleted: number; votesDeleted: number; errors: Record<string, string> }` and `runRetention(db: Db, now: Date): Promise<RetentionReport>`. `errors` is empty on success (8.5).
  - Step 1: write failing db tests with fixed `now`: one `it` per rule that inserts a row 1 ms inside and a row 1 ms outside the cut-off and a row exactly on it, asserting only the outside row changes (`strokes` set null with the row kept; room deleted; match result deleted; unpinned ad deleted with its `ad_reports` and `votes`; vote deleted when the campaign's `voting_ends_at < now - 30 days`); `it("never touches players, points_ledger, inventory, campaigns, daily_prompts, pinned ads or daily_submissions rows")`; `it("returns per-rule counts")`; `it("a second run changes nothing and returns zeros")` (8.2); `it("one failing rule does not stop the others")`: pass a `db` proxy whose `delete` on `rooms` throws, expect the other four counts and `errors.rooms` set (8.5)
  - Step 2: run `bun run test --project=db src/server/retention.db.test.ts`; expected FAIL
  - Step 3: implement five independent statements, each in `try/catch`, each taking `now`; cut-offs strict (`<`)
  - Step 4: run the file; expected PASS
  - Step 5: commit `feat(retention): add runRetention`
  - _Requirements: 8.1, 8.2, 8.3, 8.5_

- [x] 15.1 Property test: P6, retention touches exactly the expired rows
  - For any set of up to 10 rows per table with ages drawn from `fc.integer` around each cut-off (including 0 offset) and random `pinned` flags, `runRetention(db, now)` removes or clears exactly the rows the rules in 8.1 name, leaves all other rows unchanged, and a second run returns zeros; `numRuns` 10; use unique key prefixes per run and delete leftovers in `afterEach`; in `src/server/retention.db.test.ts`
  - _Validates: 8.1, 8.2, 8.3_

- [x] 16. Retention cron route
  - Files: create `src/app/api/cron/retention/route.ts` (planned), `src/app/api/cron/retention/route.test.ts` (planned)
  - Consumes: `runRetention` (task 15), `cronAuthorized`, `unauthorized` from `src/server/cron.ts`
  - Produces: `GET /api/cron/retention`: 401 via `unauthorized()` when not authorised, otherwise `runRetention(db, new Date())` as JSON with 200, or 500 with the same body when `errors` is non-empty
  - Step 1: write failing unit tests mocking `~/server/retention` and `~/server/cron`: `it("answers 401 without the secret and runs nothing")`, `it("answers 200 with the report")`, `it("answers 500 with the report when a rule failed")`
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: implement
  - Step 4: run `make test-unit`, `make anti-slop`; expected PASS
  - Step 5: commit `feat(retention): add the cron route`
  - _Requirements: 8.4, 8.5, 8.6_

- [x] 17. Reusable expired room codes
  - Files: modify `src/server/retention.ts`, `src/server/retention.db.test.ts`
  - Consumes: `rooms` (task 4), `Tx`/`Db`
  - Produces: `releaseExpiredRoomCode(tx: Tx | Db, code: string, now: Date): Promise<boolean>` which deletes the `rooms` row with that code only when `last_activity_at < now - 24 h`, and returns whether it deleted; ghost-rooms calls it inside its create transaction before inserting (6.9). It shares the 24-hour constant with the rooms rule in `runRetention`.
  - Step 1: write failing db tests: `it("deletes a row 24 h and 1 ms old and returns true")`, `it("keeps a row exactly 24 h old and one 23 h 59 min old and returns false")`, `it("a missing code returns false")`, `it("after release, inserting the same code succeeds")`
  - Step 2: run `bun run test --project=db src/server/retention.db.test.ts`; expected FAIL
  - Step 3: implement and reuse the constant in the rooms statement
  - Step 4: run the file; expected PASS
  - Step 5: commit `feat(retention): free expired room codes for reuse`
  - _Requirements: 6.9_

- [x] 18. Seed-player marker and `scripts/unseed.ts`
  - Files: modify `src/server/db/schema.ts`; create `drizzle/0003_seed_markers.sql` (generated with `bunx drizzle-kit generate --name seed_markers`), `drizzle/meta/*` (generated), `scripts/unseed.ts` (planned), `scripts/unseed.db.test.ts` (planned), `scripts/unseed.test.ts` (planned)
  - Consumes: all tables, trigger `points_ledger_append_only` (task 6)
  - Produces: `players.isSeed` and `campaigns.isSeed` (`is_seed boolean not null default false`) in one migration of their own; `unseed(db: Db): Promise<{ players: number; campaigns: number }>` exported from `scripts/unseed.ts`, and `assertNotProductionEnv(env: Record<string, string | undefined>): void` which throws when `NODE_ENV` is `production` or `VERCEL_ENV` is `production` or `preview` (13.4); the daily-dig seed script (daily-dig task 17) calls the same guard. The CLI entry, behind an `import.meta.main` guard, calls `assertNotProductionEnv(process.env)` first and on a throw prints the message and exits 1 before opening a transaction; `unseed(db)` itself has no guard so the db test can call it. Deletion order: `votes` and `ad_reports` that reference or were made by seed players or their ads, `ad_entries` of seed players, `daily_submissions`, `inventory`, `points_ledger`, `players`, then the remaining `ad_entries` of seed campaigns (their votes and reports cascade) and the seed campaigns. The ledger delete runs inside one `db.transaction` that first runs `alter table points_ledger disable trigger points_ledger_append_only` and re-enables it before commit; the header comment says this and that the trigger stays on for everyone else. No router, procedure, query or leaderboard reads `is_seed` (13.3).
  - Step 1: write the failing db test: seed two players with `is_seed: true` (one with a submission, an ad, a vote and a report made by them, a ledger row and an inventory row) and one normal player with their own rows and a vote on a seed ad; `it("deletes seed players and everything dependent on them, leaving the normal player's other rows")`, `it("deletes a seed campaign and its remaining ads, keeps a normal campaign")` (a normal player's ad on the seed campaign goes with it), `it("a second run deletes nothing and returns 0 for both counts")` (13.5), `it("the append-only trigger is enabled again afterwards")` (an update on `points_ledger` still throws), `it("no app code reads isSeed")` scanning `src/**/*.ts` (excluding `schema.ts` and tests) for `isSeed|is_seed` and expecting no match (13.3)
  - Step 1b: write the failing unit test `scripts/unseed.test.ts`: `it.each([{ NODE_ENV: "production" }, { VERCEL_ENV: "production" }, { VERCEL_ENV: "preview" }])("assertNotProductionEnv refuses %o")` expecting a throw whose message names the variable, and `it("allows development and test")`
  - Step 2: run `bun run test --project=db scripts/unseed.db.test.ts` and `make test-unit`; expected FAIL
  - Step 3: edit `schema.ts`, run `make db-generate` (confirm the file is named `0003_seed_markers.sql` and contains only the two `add column` statements), `make db-migrate`, implement `unseed.ts`
  - Step 4: run the db test, `make test-unit`, `make db-check`, `make knip`; expected PASS (`scripts/*.{ts,mjs}` is already a knip entry)
  - Step 5: commit `feat(db): add removable is_seed markers and unseed script`. Removal later: drop both columns plus their migration, delete `scripts/unseed.ts`, remove the flag from the seed scripts (13, "Removing `is_seed`").
  - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5_

- [x] 19. RLS smoke script and Make target
  - Files: create `supabase/smoke/rls-smoke.mjs`; modify `Makefile`
  - Consumes: `postgres` package
  - Produces: `make smoke-rls` (runs `rls-smoke.mjs`), in `.PHONY`, reading `.env`, exiting non-zero and printing the one-line fix `Supabase is not running: run 'supabase start' and copy the URL and anon key from 'supabase status' into .env` when it is not. `rls-smoke.mjs` runs the five checks of design.md ("How it is verified"), prints one `PASS`/`FAIL` line per check and exits 1 on any failure; it deletes the row it inserted.
  - Step 1: with Supabase stopped, run `make smoke-rls`; expected FAIL with `No rule to make target 'smoke-rls'`
  - Step 2: add the targets and `rls-smoke.mjs`; run `make smoke-rls` with Supabase stopped; expected exit non-zero and the one-line fix on stderr
  - Step 3: with `supabase start` and `DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres make db-migrate` done, run `make smoke-rls`; expected five `PASS` lines (a: role bypasses RLS, b: insert is readable by the connection, c: anonymous guest sees nothing, d: guest insert is refused, e: every table has RLS and zero `public` policies). If the Supabase CLI is not installed on the machine, record "not run" in the commit body.
  - Step 4: run `make lint`, `make knip`; expected PASS
  - Step 5: commit `feat(smoke): add RLS smoke test and make target`
  - _Requirements: 6.3, 6.4, 7.3, 11.4_

- [x] 20. CI `db-check` job
  - Files: modify `.github/workflows/ci.yml`
  - Consumes: nothing
  - Produces: a job `db-check` (`runs-on: ubuntu-latest`, steps: checkout, set up Bun, `bun install --frozen-lockfile`, `make db-check`, with the same pinned action SHAs as other workflows in `.github/workflows/`), listed in `ci-passed`'s `needs`, and `ci-passed` also fails when its result is not success
  - Step 1: run `git grep -n "db-check" .github/workflows/ci.yml`; expected no match (the failing check)
  - Step 2: add the job and extend `needs: [ci, db-check]` and the result check in `ci-passed`
  - Step 3: run `git grep -n "db-check" .github/workflows/ci.yml` (expect the job and the `needs`), `make policy`, `make lint`; expected PASS
  - Step 4: commit `ci: run make db-check as its own job`
  - _Requirements: 12.5_

- [x] 21. README and docs
  - Files: modify `README.md`, `.env.example` (only if task 3 left a gap)
  - Consumes: all targets and scripts above
  - Produces: README sections, in order: local setup (11.1: `supabase start` with CLI 3.4.0 or newer, copy the URL and anon key from `supabase status`, `docker-compose up -d postgres`, `make db-migrate`, then `make test-unit`, `make test`, `make smoke-rls`); database setup (the `schema.ts` to `make db-generate` to `make db-migrate` to `make db-check` path, which database each command targets per 12.9, `make db-push` never for shared databases, and "after `supabase db reset` re-run `make db-migrate`", 11.5 and 12.11); how to call `GET /api/cron/retention` by hand with `curl -H "Authorization: Bearer $CRON_SECRET"` and that `vercel.json` schedules it once a day (8.6); `CRON_SECRET` (guards the cron routes) in the env table (10.2); how to remove `is_seed` and run `bun scripts/unseed.ts`
  - Step 1: write the failing check: `git grep -n "docker-compose up -d postgres" README.md` and `git grep -n "retention" README.md`; expected no match
  - Step 2: edit `README.md`; the command is spelled `docker-compose`, not `docker compose` (11.1)
  - Step 3: run `git grep -n "docker-compose up -d postgres" README.md` (expect one match), `make lint`, `make policy`; expected PASS. The env table in README matches `env.js` and `.env.example` exactly (10.4).
  - Step 4: commit `docs(platform): document local setup, database path, retention and env`
  - README also states that `make test-unit` needs no database or Supabase and that `*.db.test.ts` need only compose Postgres (11.2, 11.3); every unit test in this plan mocks the database and Supabase.
  - _Requirements: 8.6, 10.2, 10.4, 11.1, 11.2, 11.3, 11.5, 12.9, 12.10, 12.11_

- [x] 22. Daily rounds schema, migration `0004`
  - Files: modify `src/server/db/schema.ts`, `src/server/db/schema.db.test.ts`; create `drizzle/0004_daily_rounds.sql` (generated with `bunx drizzle-kit generate --name daily_rounds`), `drizzle/meta/*` (generated)
  - Consumes: the schema from tasks 4 and 18
  - Produces: `daily_prompts` with `theme_ids` (`text[]`, check that its length is 7) and `challenge`, and without `theme_id`, `prompt` and `classes`; `daily_submissions` with `round` (`smallint` not null, check between 1 and 7), `tier` (`smallint` null, check between 1 and 6) and `depth` (integer, 0 for a fail round), without `stratum`, with unique `(player_id, date, round)` in place of unique `(player_id, date)`, and with the indexes `(date, round, label)` where `valid` and `(date, round)`; the migration alters the existing tables and keeps `ENABLE ROW LEVEL SECURITY` on both. No class-pool table and no per-class counter table exist (6.10).
  - Step 1: extend `schema.db.test.ts`: `it("daily_submissions allows one row per player, date and round and rejects a repeat")`, `it("daily_submissions accepts rounds 1 to 7 for one player and day and rejects round 0 and 8")`, `it("daily_submissions rejects tier 0 and 7 and accepts a null tier")`, `it("daily_submissions has no stratum column")`, `it("daily_submissions has the two round indexes")` reading `pg_indexes`, `it("daily_prompts holds 7 theme ids and rejects 6")`, `it("daily_prompts has no theme_id, prompt or classes column")`, `it("no class_pool or class_outcomes_daily table exists")`
  - Step 2: run `bun run test --project=db src/server/db/schema.db.test.ts`; expected FAIL
  - Step 3: edit `schema.ts`; run `make db-generate`; check the SQL alters the two tables and has no `CREATE POLICY`; run `make db-migrate`
  - Step 4: run the db test, `make db-check` and `bun run test --project=db src/server/db/rls.db.test.ts`; expected PASS
  - Step 5: commit `feat(db): reshape the daily tables to one row per round`
  - _Requirements: 6.2, 6.5, 6.6, 6.8, 6.10_

- [x] 23. Schedule the retention cron route
  - Files: modify `vercel.json`, `src/server/cron.test.ts` or a new `src/server/vercel-crons.test.ts` (planned)
  - Consumes: the route from task 16
  - Produces: a `crons` entry in `vercel.json` for `/api/cron/retention`, once a day, keeping `regions` unchanged
  - Step 1: write the failing unit test: `it("vercel.json schedules the retention cron route once a day")` reading the file and asserting the path and a five-field daily schedule, and `it("vercel.json lists no other cron path")`
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: edit `vercel.json`
  - Step 4: run `make test-unit`, `make lint`; expected PASS
  - Step 5: commit `chore(cron): schedule retention nightly`
  - _Requirements: 8.6_

- [x] 24. Environment matrix and its drift test
  - Files: modify `DEVELOPMENT.md` (an "Environments" table with the rows and columns of design "Environments"), `.env.example`; create `scripts/env-matrix.test.ts`
  - Consumes: the variables the owning tasks add to `env.js`: `SUPER_ADMIN_USER_IDS` and `ADMIN_SESSION_SECRET` (admin-access), `WORKER_URL` and `WORKER_SECRET` (fe-be-contract task 26), `POWERUP_PROOF_SECRET` (power-ups backend B8), `NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL` (app-shell-and-comfort task 1), `OPENAI_API_KEY` (ad-bounties), `EDGE_CONFIG` (feature-flags), the Adyen keys (payments-provider-port)
  - Produces: a test that reads the `server` and `client` keys of `env.js`, the names in `.env.example` and the first column of the `DEVELOPMENT.md` table, and fails on any difference; `ADMIN_USER_IDS` appears in none of them
  - Proof: `bun run test:unit scripts/env-matrix.test.ts`
  - _Requirements: 10.1, 10.2, 10.4, 14.1_

- [x] 25. Boot guard for preview and production
  - Files: modify `src/shared/config/env.js`, `src/shared/config/env.test.ts`
  - Produces: when `VERCEL_ENV` is `production` or `preview` (outside `next build`), boot fails naming the first unset variable marked "Req" for that environment in design "Environments"; `NEXT_PUBLIC_SITE_URL` is required in production only
  - Proof: `bun run test:unit src/shared/config/env.test.ts`
  - _Requirements: 14.2_

- [x] 26. Remove the Docker production stack
  - Files: delete `Dockerfile`, `.dockerignore`, `docker-compose.prod.yml`; modify `scripts/repo-policy.json` (drop the `docker-compose.prod.yml` version source), `RUNBOOK.md` (drop the Docker exit and `docker compose logs` lines), `next.config.js` (drop `output: "standalone"` when a repository search finds no other consumer)
  - Also closes repo-cleanup Requirement 1.3, which points here
  - Proof: `test ! -e Dockerfile && test ! -e docker-compose.prod.yml && test -e compose.yaml && make policy`
  - _Requirements: 14.10_

- [x] 27. Production deploy workflow
  - Files: create `.github/workflows/deploy.yml`, `scripts/deploy-workflow.test.ts`; delete `.github/workflows/migrate.yml`; modify `vercel.json` (`git.deploymentEnabled.main: false`, keeping `regions` and `crons`)
  - Produces: on push to `main`, in the GitHub environment `production`: `make db-migrate` with `DATABASE_DIRECT_URL`, then `wrangler deploy --env production` in `workers/`, then `vercel deploy --prod`, each step gated on the one before; actions pinned by SHA like the other workflows
  - Proof: `bun run test:unit scripts/deploy-workflow.test.ts` (step order, `needs` chain, environment name, `vercel.json` keys)
  - _Requirements: 14.4, 14.7, 14.8_

- [x] 28. Preview database and Worker in preview checks
  - Files: modify `.github/workflows/preview-checks.yml`, `scripts/deploy-workflow.test.ts`
  - Produces: before the existing checks, in the GitHub environment `preview`: `make db-migrate` against the preview direct URL and `wrangler deploy --env preview`; the checks then run against the Vercel preview and the preview Worker
  - Proof: `bun run test:unit scripts/deploy-workflow.test.ts`
  - _Requirements: 14.7, 14.8_

- [x] 29. Hosted Supabase Auth from config
  - Files: modify `supabase/config.toml` (`[remotes.preview]` and `[remotes.production]` with project refs, site URL and redirect URLs), `scripts/supabase-config.test.ts` (created by fe-be-contract task 27)
  - Produces: anonymous sign-in, manual linking, Google, Discord and TOTP on for both remotes; `supabase config push --project-ref <ref>` applies them; the JWT signing keys are switched to asymmetric in each project's dashboard once
  - Proof: `bun run test:unit scripts/supabase-config.test.ts`
  - _Requirements: 14.5, 14.6_

- [ ] 30. Cloudflare spending limits and alerts (open: owner step; create the Cloudflare spend policies and check them with `cf billing spend-policies list`)
  - Files: modify `RUNBOOK.md` ("Spend & Load" rows for Workers and Durable Objects with the two `cf billing spend-policies create` commands and the Q12 amounts)
  - Produces: one `usage_block` limit and one `notification` alert each for `workers` and `durable_objects` on the team account
  - Proof: `cf billing spend-policies list` shows four enabled policies, two per product
  - _Requirements: 14.9; room-realtime-do 7.7_

- [x] 31. Launch checklist in the runbook
  - Files: modify `RUNBOOK.md` ("Deploy" section for `deploy.yml`, "Rotate secrets" with `WORKER_SECRET` and `POWERUP_PROOF_SECRET` rotated in the app and the Worker together, "Launch checklist" with the lines of design "Launch checklist"); create `scripts/runbook.test.ts`
  - Produces: every checklist line has one command in backticks and a pass condition; no line mentions Docker
  - Proof: `bun run test:unit scripts/runbook.test.ts`
  - _Requirements: 14.3, 15.1, 15.2, 15.3_
