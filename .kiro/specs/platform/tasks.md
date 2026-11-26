# Implementation Plan: Platform

**Goal:** Build the shared backend every pillar stands on: verified Supabase identity, guarded tRPC route skeleton, the T6 schema with RLS, retention cleanup, an honest points ledger, and local verification of all of it.

**Architecture:** `getServerSession` verifies a bearer token with `supabase-js` `auth.getClaims()` and maps claims to `{ id, role, linked }`. Procedures `public`, `protected`, `linked`, `admin` plus shared rate-limit classes guard stub routers. Drizzle owns tables and `.enableRLS()`; `supabase/migrations/` keeps only Realtime policies. Spending locks the player's row in one transaction.

**Tech Stack:** Next.js 16, tRPC 11, Drizzle 0.45.4, `@supabase/supabase-js` 2.119.2, Vitest 5, `fast-check` (property tests), Supabase CLI 3.4.0 or newer, compose Postgres 19.

**Spec:** `.kiro/specs/platform/requirements.md` and `design.md` — the plan argues from the spec, so executors read both.

## Global Constraints

- Commands: unit tests `make test-unit` (no database); database tests `make test` against compose Postgres `postgresql://postgres:password@localhost:5432/OddSketch`; gates `make lint`, `make typecheck`, `make policy`, `make anti-slop`, `make knip`, `make db-check`.
- `*.test.ts` = unit project; `*.db.test.ts` = db project (`.kiro/steering/testing.md`).
- Never trust a request header for identity (1.3). `SUPABASE_SERVICE_ROLE_KEY` never appears under `client` in `src/shared/config/env.js` (10.3).
- Rate limits exactly: dailySubmit 10/min, vote 30/min, adSubmit 5/hour, roomCreate 10/10 min, read 120/min, write 30/min (5.1, 5.3).
- Retention exactly: strokes 30 days, rooms 24 h after last activity, match results 30 days, unpinned ads 90 days, votes campaign end + 30 days (8.1).
- Every table in `public` has RLS on and no policy (6.2).
- New direct dependency allowed: `fast-check` only, with a row in `docs/dependencies.md` in the same commit (AGENTS.md).
- Commits: Conventional Commits, no AI trailers. Tasks that change files stage explicit paths only.
- Paths marked (planned) do not exist yet; the task that creates them says so.

## Review Focus

Input classes the spec implies and the owning task's tests pin:

- A token that verifies but carries no `sub`, or an empty `Authorization: Bearer ` value: no session, no throw (task 2).
- Two spends of the whole balance started at the same instant: exactly one succeeds (task 9).
- A guest reading `points.balance` (allowed) and calling `points.spend` (FORBIDDEN): task 9. A guest calling every other `linkedProcedure` route and an unlinked admin-list id calling an admin route: FORBIDDEN, never a route body (task 4).
- A row exactly on a retention cut-off (30 days to the millisecond): kept (task 8).
- A new table added to `schema.ts` without `.enableRLS()`: the RLS test fails (task 6).

## Tasks

- [ ] 1. Test tooling: `fast-check`, test session helper
  - Files: modify `package.json`, `bun.lock`, `docs/dependencies.md`; create `src/server/api/test-session.ts` (planned)
  - Consumes: nothing
  - Produces: `fast-check` available to tests; `callerAs(session: SessionUser | null): Promise<ReturnType<typeof appRouter.createCaller>>` in `src/server/api/test-session.ts`, which builds the tRPC context with `session` and `ownerId` set directly and `headers: new Headers()`
  - Step 1: confirm `package.json` has no `fast-check` (owner approved it; platform task 1 is the only task that adds it, other specs list "needs platform task 1")
  - Step 2: run `bun add -d fast-check` and add one row to `docs/dependencies.md` (purpose: property-based tests required by T10; why the default was not enough: Vitest has no generators or shrinking; replaced: none)
  - Step 3: run `make policy`; expected PASS
  - Step 4: write `callerAs` and `src/server/api/test-session.test.ts` with `it("builds a caller with the given session", ...)` calling `createTRPCContext`-shaped context and asserting `ctx.ownerId === session.id`; run `make test-unit`; expected PASS
  - _Requirements: 3.7, 10.5_

- [ ] 2. Claims mapping and token verification
  - Files: modify `src/server/auth/index.ts`, `src/server/auth/index.test.ts`; create `src/server/auth/verify.ts` (planned), `src/server/auth/verify.test.ts` (planned)
  - Consumes: `parseAdminIds` (private, move to be exported from `index.ts`), `env.NEXT_PUBLIC_SUPABASE_URL`, `env.NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - Produces: `Claims`, `SessionUser { id: string; role: UserRole; linked: boolean }`, `sessionFromClaims(claims: Claims, adminIds: ReadonlySet<string>): SessionUser`, `verifyAccessToken(token: string): Promise<Claims | null>`, `getServerSession(headers: Headers): Promise<SessionUser | null>`
  - Step 1: replace the header tests in `src/server/auth/index.test.ts` with failing tests, mocking `./verify`:

    ```ts
    it("ignores x-user-id and x-user-role", async () => {
      await expect(getServerSession(new Headers({ "x-user-id": "alice", "x-user-role": "admin" }))).resolves.toBeNull();
    });
    it("returns null for an empty bearer value", async () => {
      await expect(getServerSession(new Headers({ authorization: "Bearer " }))).resolves.toBeNull();
    });
    it("maps a verified linked token to a linked user", async () => {
      verify.mockResolvedValue({ sub: "u1", is_anonymous: false });
      await expect(getServerSession(new Headers({ authorization: "Bearer t" }))).resolves.toEqual({ id: "u1", role: "user", linked: true });
    });
    it("treats a missing is_anonymous claim as not linked", ...)  // linked: false
    it("returns null when the verified claims have no sub", ...)
    it("makes a linked id on ADMIN_USER_IDS admin, but not a guest with the same id", ...)
    ```

  - Step 2: in `verify.test.ts` write failing tests with a mocked `@supabase/supabase-js` `createClient`: returns claims when `auth.getClaims` resolves `{ data: { claims }, error: null }`; returns null on `error`; returns null on a thrown error; returns null when either env var is unset
  - Step 3: run `make test-unit`; expected FAIL (`verifyAccessToken` and `sessionFromClaims` not defined)
  - Step 4: implement `verify.ts` (one `createClient` with `persistSession: false, autoRefreshToken: false`; catch everything, return null) and the new `getServerSession`/`sessionFromClaims` in `index.ts`; delete the `TRUST_IDENTITY_HEADER` branch. Keep `isAdmin`
  - Step 5: run `make test-unit`; expected PASS for these files (other files that used the header still fail until task 3)
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 3.2, 3.3_

- [ ] 2.1 Property test: P4 claims map to exactly the four states
  - For any claims (`fc.record({ sub: fc.uuid(), is_anonymous: fc.option(fc.boolean(), { nil: undefined }) })`) and any admin id set, `linked === (is_anonymous === false)` and `role === "admin"` implies linked and `adminIds.has(sub)`; in `src/server/auth/index.test.ts`
  - _Validates: 3.2, 3.3_

- [ ] 2.2 Property test: P5 bad tokens never produce a session
  - For any `fc.string()` as the whole `Authorization` header value with the verifier mocked to return null, `getServerSession` resolves null and never rejects; in `src/server/auth/index.test.ts`
  - _Validates: 1.2, 1.3_

- [ ] 3. Env guard and header removal
  - Files: modify `src/shared/config/env.js`, `.env.example`, `README.md` (env table row for `TRUST_IDENTITY_HEADER`, the blockquote at line 32), `src/server/api/trpc.db.test.ts`, `src/features/feedback/server/router.db.test.ts`, `src/app/api/analytics/route.test.ts`, `src/server/api/rate-limit.test.ts`, `src/features/_example/server/router.db.test.ts`; create `src/shared/config/env.test.ts` (planned) if none exists
  - Consumes: `callerAs` from task 1
  - Produces: env without `TRUST_IDENTITY_HEADER`; boot guard `assertSupabaseEnvForProduction(env)` logic inside `env.js` (throws naming the missing variable)
  - Step 1: write failing tests in `src/shared/config/env.test.ts`: with `NODE_ENV=production` and no Supabase URL, importing `env.js` throws a message containing `NEXT_PUBLIC_SUPABASE_URL`; same for the anon key; with both set it does not throw; with `NODE_ENV=development` and neither set it does not throw; the `client` block contains no key named `SUPABASE_SERVICE_ROLE_KEY` (read `env.js` source and assert)
  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: edit `env.js`: remove `TRUST_IDENTITY_HEADER` (schema, runtimeEnv, guard) and add the production guard from 1.5, keeping the `NEXT_BUILDING` exemption already used for `isRuntimeProd`
  - Step 4: edit `.env.example` and `README.md` to match; rewrite each listed test to use `callerAs` instead of `x-user-id`; delete tests that only proved the header guard
  - Step 5: run `make test-unit` then `make test`; expected PASS; run `make lint` and `make policy`; expected PASS
  - _Requirements: 1.5, 3.7, 10.3, 10.4_

- [ ] 4. Procedure levels, rate-limit classes, router skeleton
  - Files: modify `src/server/api/trpc.ts`, `src/server/api/root.ts`; `src/server/api/rate-limit.ts` (add `rateLimit` factory and `limits`) and `src/server/api/rate-limit.test.ts`; create `src/server/api/not-implemented.ts`, `src/server/api/skeleton.test.ts` (all planned); create the six router stubs at exactly: `src/features/daily-dig/server/router.ts`, `src/features/ghost-rooms/server/router.ts`, `src/features/ad-bounties/server/ads-router.ts`, `src/features/ad-bounties/server/votes-router.ts`, `src/features/ad-bounties/server/admin-router.ts`, `src/features/points/server/router.ts` (planned)
  - Consumes: `SessionUser` (task 2), `rateLimit` (existing in `trpc.ts`, moves), `callerAs` (task 1)
  - Produces: `linkedProcedure`; `limits` exported from `src/server/api/rate-limit.ts` with classes read, dailySubmit, vote, adSubmit, roomCreate, write (design.md); `trpc.ts` exports `middleware`; `notImplemented(owner: string): never`; the 21 routes of requirements 4.2 in the six files above, registered in `appRouter` as `daily`, `rooms`, `ads`, `votes`, `points`, `admin`
  - Step 1: write failing table-driven tests in `src/server/api/skeleton.test.ts`: a `const routes: { path: string; level: "public"|"protected"|"linked"|"admin"; kind: "query"|"mutation" }[]` copied from requirements 4.2 (21 rows; `points.balance` is `protected`, `ads.list` `public`); also assert `appRouter._def.procedures` has no `daily.rarity` and no `rooms.recordResult`; for each route assert (a) no session: `UNAUTHORIZED` unless public; (b) guest `{ id, role: "user", linked: false }`: `FORBIDDEN` with message `Link your account to do this` for linked and admin levels; (c) linked non-admin on admin level: `FORBIDDEN`; (d) allowed session: `NOT_IMPLEMENTED` (never `UNAUTHORIZED`/`FORBIDDEN`); skip (d) for `points.*`
  - Step 2: add tests for limits: for each class, call a route of that class `limit` times then once more expecting `TOO_MANY_REQUESTS`; for `read`, alternate `daily.today` and `votes.duel` (as linked) to show they share one bucket; use fake timers and unique session ids per test
  - Step 3: run `make test-unit`; expected FAIL
  - Step 4: add `linkedProcedure = protectedProcedure.use(...)` in `trpc.ts`, rebuild `adminProcedure` on it, move `rateLimit` into `rate-limit.ts` and have `trpc.ts` export `middleware = t.middleware` and stop importing `rate-limit.ts`, add `limits` there, create `not-implemented.ts`, create the six router stubs, register them in `root.ts` next to `feedback` and `example`; keep `rate-limit.test.ts` passing (it now loads `trpc.ts`)
  - Step 5: run `make test-unit`, `make typecheck`, `make knip`; expected PASS (add the new router exports to `root.ts` only, so knip sees them used)
  - Review Focus tests included: guest on every linked route; admin-list id with a guest session
  - _Requirements: 3.1, 3.4, 3.5, 3.6, 4.1, 4.2, 4.3, 4.5, 4.6, 4.7, 5.1, 5.2, 5.3, 5.4, 5.5, 5.7_

- [ ] 4.1 Property test: P8 rate-limit classes count exactly
  - For any class in `limits` and any n from 1 to 3 times its limit, exactly `min(n, limit)` calls pass for one caller and a different caller is unaffected; in `src/server/api/skeleton.test.ts`
  - _Validates: 5.1, 5.2, 5.4_

- [ ] 5. Schema, RLS and generated migration
  - Files: modify `src/server/db/schema.ts`; generate `drizzle/0001_*.sql` and `drizzle/meta/*`; create `src/server/db/schema.db.test.ts` (planned)
  - Consumes: existing `pgTable` style in `schema.ts`
  - Produces: tables `players`, `dailyPrompts`, `dailySubmissions`, `rooms`, `matchResults`, `campaigns`, `adEntries`, `adReports`, `votes`, `pointsLedger`, `inventory` exactly as the table in requirements 6 (including `campaigns.status`/`voting_ends_at`, `ad_entries.pin_rank`, `daily_submissions.valid`, `match_results.match_id`/`winner_id`/`ended_at`); this is the only task that edits `schema.ts` and `drizzle/` for the pillars; every table, including the template's `examples`, `webhookEvents`, `feedback`, ends with `.enableRLS()`
  - Step 1: write failing db tests in `src/server/db/schema.db.test.ts` using the real `db`: a second `daily_submissions` row for the same player and date is rejected (unique violation `23505`); `rooms.code` `"abc1"` rejected by the check; two votes with the same voter and pair rejected; a vote with `ad_low_id >= ad_high_id` rejected; a `winner_id` that is neither ad rejected; an `ad_entries` insert with an unknown `campaign_id` rejected; a `points_ledger` row with `delta = 0` rejected; two ledger rows with the same non-null `(player_id, reason, ref_key)` rejected and two with null `ref_key` accepted; `campaigns` with `ends_at <= starts_at` rejected; both partial indexes on `daily_submissions` (`(date, label)` and `(label)`, `where valid`) exist (query `pg_indexes`); a second `ad_entries` row for the same campaign and player rejected; a second `ad_reports` row for the same ad and reporter rejected; deleting an ad deletes its reports; a second `match_results` row with the same `match_id` rejected; `campaigns` with `voting_ends_at <= ends_at` rejected and `status` `"open"` rejected
  - Step 2: run `make test`; expected FAIL (tables missing)
  - Step 3: add the tables to `schema.ts`; run `make db-generate` (writes `drizzle/0001_*.sql` and `drizzle/meta/`); run `make db-migrate` against compose Postgres (`DATABASE_URL=postgresql://postgres:password@localhost:5432/OddSketch`)
  - Step 4: run `make test` and `make db-check`; expected PASS
  - Step 5: add one throwaway column to a table in `schema.ts` without generating; run `make db-check`; expected FAIL naming `schema.ts`; revert the column
  - Step 6: run `make db-migrate` with `DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres` after `supabase start`; expected the same tables exist (`\dt`)
  - _Requirements: 6.1, 6.2, 6.5, 6.6, 6.8, 6.9, 12.1, 12.2, 12.3, 12.4, 12.9_

- [ ] 6. RLS structure test and append-only trigger
  - Files: create `src/server/db/rls.db.test.ts` (planned), `drizzle/0002_points_ledger_append_only.sql` (custom, planned), `src/server/db/ledger-trigger.db.test.ts` (planned)
  - Consumes: tables from task 5
  - Produces: trigger `points_ledger_append_only` raising on update or delete
  - Step 1: write failing tests: `rls.db.test.ts` queries `pg_class` joined to `pg_namespace` for every ordinary table in `public` and expects `relrowsecurity = true` for all, and `select count(*) from pg_policies where schemaname = 'public'` equals 0; `ledger-trigger.db.test.ts` inserts one ledger row then expects `update` and `delete` on it to reject with a message containing `append-only`
  - Step 2: run `make test`; expected FAIL for the trigger test only (RLS test already passes from task 5; temporarily remove `.enableRLS()` from one table to see it fail, then restore)
  - Step 3: run `bunx drizzle-kit generate --custom --name=points_ledger_append_only` and write the SQL: a plpgsql function that raises `points_ledger is append-only`, and a `before update or delete` row trigger on `points_ledger`
  - Step 4: run `make db-migrate` then `make test` and `make db-check`; expected PASS
  - Review Focus test included: the removed-`enableRLS` check above
  - _Requirements: 6.2, 7.1, 7.4, 7.5, 9.1_

- [ ] 7. Players: handle generator and lazy row creation
  - Files: create `src/server/auth/players.ts`, `src/server/auth/players.test.ts`, `src/server/auth/players.db.test.ts` (all planned); modify `src/server/api/trpc.ts`
  - Consumes: `SessionUser`, table `players` (task 5)
  - Produces: `generateHandle(random: () => number): string`; `ensurePlayer(db: Db, session: SessionUser, provider: string | null): Promise<void>`; `protectedProcedure` calls `ensurePlayer` before the route body, skipping ids already in a bounded in-process `Set`
  - Step 1: write failing tests: unit `generateHandle(() => 0.5)` matches `/^[A-Z][a-z]+ [A-Z][a-z]+ \d{4}$/`; db: `ensurePlayer` twice leaves one row and the first handle; a linked session with provider `"google"` sets `linked_provider` once and a later call with `null` does not clear it; a guest leaves `linked_provider` null
  - Step 2: run `make test-unit` and `make test`; expected FAIL
  - Step 3: implement with `insert ... on conflict (id) do nothing` and a guarded `update ... where linked_provider is null`; `verify.ts` exposes the provider as the last `app_metadata.providers` entry other than `"anonymous"` (add `provider: string | null` to the verified result and thread it into the context; keep `SessionUser` unchanged)
  - Step 4: run `make test-unit`, `make test`; expected PASS
  - _Requirements: 1.6, 1.7_

- [ ] 7.1 Property test: P7 handles are valid
  - For any `fc.func(fc.double({ min: 0, max: 0.999999 }))` source, `generateHandle` returns 3 to 40 characters with no leading or trailing space and no control characters; in `src/server/auth/players.test.ts`
  - _Validates: 1.6_

- [ ] 8. Retention job and cron route
  - Files: create `src/server/retention.ts`, `src/server/retention.db.test.ts`, `src/app/api/cron/retention/route.ts`, `src/app/api/cron/retention/route.test.ts` (all planned)
  - Consumes: tables (task 5), `cronAuthorized`, `unauthorized` from `src/server/cron.ts`
  - Produces: `RetentionReport`, `runRetention(db: Db, now: Date): Promise<RetentionReport>` (design.md); `GET` handler
  - Step 1: write failing db tests with a fixed `now`: one row per rule 1 ms inside the cut-off stays and 1 ms past it goes (strokes become null but the submission row stays; unpinned ad deleted, pinned ad kept; vote deleted when its campaign `voting_ends_at` is more than 30 days before `now`; match result deleted when `ended_at` is more than 30 days before `now`; an ad's reports go with it); a second run returns all zeros; `players`, `points_ledger`, `inventory`, `campaigns`, `daily_prompts` row counts unchanged; deleting an ad cascades to its votes
  - Step 2: write failing route tests (mock `runRetention`): no `CRON_SECRET` header in a non-dev env gives 401; correct bearer gives 200 with the report; when `runRetention` rejects for one rule the body lists the failed rule and the status is 500, and the other rules ran (use per-rule functions inside `retention.ts` exposed through a mock)
  - Step 3: run `make test`; expected FAIL
  - Step 4: implement five independent statements, each run in `try/catch`, collected into the report plus an `errors: string[]` field on the route's response only; cut-offs use `<` strictly. The cascades come from task 5 (`votes` ad keys and `ad_reports.ad_id`)
  - Step 5: run `make test`, `make db-check`, `make anti-slop`; expected PASS
  - Review Focus test included: row exactly on the cut-off is kept
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

- [ ] 8.1 Property test: P6 retention touches exactly the expired rows
  - For any set of up to 20 rows across the five retention tables with random ages in whole hours from 0 to 4000 (and including each exact cut-off) and random `pinned`, `runRetention(db, now)` leaves exactly the rows the 8.1 rules do not name, and a second call changes nothing; db project, `numRuns: 20`, each run in a transaction or a truncate afterwards; in `src/server/retention.db.test.ts`
  - _Validates: 8.1, 8.2, 8.3_

- [ ] 9. Points ledger and routes
  - Files: create `src/features/points/server/ledger.ts`, `src/features/points/server/catalog.ts`, `src/features/points/server/ledger.db.test.ts`, `src/features/points/server/router.db.test.ts` (all planned); modify `src/features/points/server/router.ts` (from task 4)
  - Consumes: tables `players`, `pointsLedger`, `inventory`; `protectedProcedure`, `linkedProcedure`, `limits.read`, `limits.write`; `callerAs`
  - Produces: `balanceOf`, `earnPoints`, `spendPoints` (signatures in design.md, Points section); `catalog: Record<string, { price: number }>` with `"character-skeleton"` price 50 and `"pen-bone"` price 30 (placeholders, Q4); `points.balance` returns `{ balance: number }`; `points.spend({ item })` returns `{ balance: number }`
  - Step 1: write failing db tests in `ledger.db.test.ts`: `earnPoints` with amount 0, -5 and 1.5 throws; balance equals the sum after three earns; `spendPoints` of exactly the balance returns `{ ok: true, balance: 0 }`; one more point returns `{ ok: false, balance }` and inserts no row; the same `refKey` earned twice gives one row
  - Step 2: in `router.db.test.ts`: `points.spend({ item: "unknown" })` is `BAD_REQUEST`; spending with too few points is `BAD_REQUEST` `Not enough points` with no ledger or inventory row; buying the same item twice is `CONFLICT` and the balance is charged once; a client-supplied `price` field is stripped by the input schema; `points.balance` for a guest returns `{ balance }` (protected, guest-readable) and for no session is `UNAUTHORIZED`; `points.spend` for a guest is `FORBIDDEN`
  - Step 3: run `make test`; expected FAIL
  - Step 4: implement `ledger.ts` (`select ... for update` on `players`, then `balanceOf`, then conditional insert) and `points` router (one `db.transaction`; map unique violation `23505` on `inventory` to `CONFLICT`, checked before spending by reading `inventory` inside the same locked transaction so no points are written)
  - Step 5: run `make test`, `make typecheck`, `make knip`; expected PASS
  - Review Focus test included: two spends of the whole balance at the same instant
  - _Requirements: 4.7, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.8, 9.9_

- [ ] 9.1 Property test: P1 balance never negative (T10)
  - For any list of up to 30 operations, each `earn` of 1 to 100 or `spend` of 1 to 150, run in order against one player, the balance after each step is at least 0 and every refused spend had cost greater than the balance before it; db project in `src/features/points/server/ledger.db.test.ts`, tagged in the test title with `Property: points balance never negative`
  - _Validates: 9.2, 9.5, 9.6, 9.7_

- [ ] 9.2 Property test: P2 concurrent spends never overdraw
  - For any starting balance 0 to 200 and 2 to 8 spends of 1 to 120 started together with `Promise.all`, each in its own transaction, the final balance is at least 0 and equals start minus the sum of costs of the spends that returned `ok: true`; db project, `numRuns: 25`, in `ledger.db.test.ts`
  - _Validates: 9.5, 9.7_

- [ ] 9.3 Property test: P3 earn is idempotent per ref key
  - For any amount 1 to 100, reason and ref key, calling `earnPoints` n times (1 to 5) adds one row and raises the balance by `amount` once; db project in `ledger.db.test.ts`
  - _Validates: 9.4_

- [ ] 10. Browser auth functions and tRPC token header
  - Files: create `src/features/auth/client.ts`, `src/features/auth/client.test.ts`, `src/features/auth/index.ts` (all planned); modify `src/trpc/react.tsx`
  - Consumes: `env.NEXT_PUBLIC_SUPABASE_URL`, `env.NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - Produces: `getSupabaseBrowserClient(): SupabaseClient | null` (singleton; null when env unset), `ensureGuestSession(): Promise<{ ok: true } | { ok: false; message: string }>`, `linkProvider(provider: "google" | "discord", redirectTo: string): Promise<{ ok: true } | { ok: false; message: string }>`, `getAccessToken(): Promise<string | null>`; exports re-exported from `src/features/auth/index.ts`
  - Step 1: write failing unit tests with a mocked `@supabase/supabase-js`: with an existing session `signInAnonymously` is not called (2.2); with none it is called once (2.1); a rejected sign-in returns `{ ok: false, message }` and a second call to `ensureGuestSession` is allowed but there is no internal retry (2.5); `linkProvider("google", url)` calls `auth.linkIdentity({ provider: "google", options: { redirectTo: url } })` and never `signInWithOAuth` (2.3); `getAccessToken` returns the current session's `access_token`, read at call time (2.4)
  - Step 2: add a test that the `headers()` option in `src/trpc/react.tsx` sets `authorization` to `Bearer <token>` when `getAccessToken` resolves a token and omits it when null; export the header builder as `buildTrpcHeaders(token: string | null): Headers` from `src/trpc/react.tsx` for the test
  - Step 3: run `make test-unit`; expected FAIL
  - Step 4: implement; make the tRPC `headers` callback async and await `getAccessToken()`
  - Step 5: run `make test-unit`, `make typecheck`, `make knip`; expected PASS. Manual check, not automated: spike S3 (link Google, same id) needs real OAuth credentials and is recorded in `README.md` as unverified
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

- [ ] 11. RLS smoke script and make targets
  - Files: create `supabase/smoke/rls-smoke.mjs` (planned); modify `Makefile`, `README.md`
  - Consumes: schema migrated into local Supabase (`make db-migrate` with `DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres`), `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - Produces: `make smoke-realtime`, `make smoke-rls`
  - Step 1: write `rls-smoke.mjs` following design.md "How it is verified", five numbered checks, one `PASS`/`FAIL` line each, exit 1 on any `FAIL`; when the API or database is unreachable print `Run: supabase start && DATABASE_URL=... make db-migrate` and exit 2
  - Step 2: add to the Makefile `.PHONY` line and as targets: `smoke-realtime: node --env-file=.env supabase/smoke/realtime-smoke.mjs`, `smoke-rls: node --env-file=.env supabase/smoke/rls-smoke.mjs`
  - Step 3: with Supabase stopped run `make smoke-rls`; expected exit 2 and the hint line
  - Step 4: run `supabase start`, migrate, then `make smoke-rls`; expected five PASS lines. Then comment out `.enableRLS()` on `players`, regenerate, migrate, rerun; expected check 5 and check 4 FAIL; restore
  - Step 5: run `make smoke-realtime`; expected the T5 baseline still passes (median under 150 ms, 2744/2744 order of magnitude)
  - Step 6: run `make knip` and `make policy`; expected PASS
  - _Requirements: 6.3, 6.4, 7.3, 11.4, 11.6_

- [ ] 12. README local-dev section and final gates
  - Files: modify `README.md`; read `.kiro/specs/platform/requirements.md` requirement 11
  - Consumes: all earlier tasks
  - Produces: a "Local development" section stating the order in 11.1, both database URLs, the two smoke commands, the order `make db-generate`, `make db-migrate`, `make db-check` and which database each targets (requirement 12.9), re-running `make db-migrate` after `supabase db reset` (12.11), how to call `GET /api/cron/retention` by hand (`curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/retention`), the note that Supabase Realtime limits for chat and strokes are not yet verified (5.6), and that Google and Discord linking is unverified until OAuth apps exist
  - Step 1: edit `README.md`; keep the env table in the exact column alignment `make lint` accepts
  - Step 2: run `make lint`; expected PASS
  - Step 3: run `make verify` and `make test`; expected PASS
  - Step 4: run `make check`; expected PASS
  - _Requirements: 5.6, 8.6, 10.2, 10.4, 11.1, 11.2, 11.3, 11.5, 12.9, 12.11_

- [ ] 13. CI drift gate
  - Files: modify `.github/workflows/ci.yml`; read `scripts/check-migrations.mjs`, `Makefile` target `db-check`
  - Consumes: `make db-check` (needs no database)
  - Produces: a `db-check` job in `ci.yml` that checks out the repo, installs Bun, runs `bun install --frozen-lockfile` and `make db-check`; `ci-passed.needs` becomes `[ci, db-check]`
  - Step 1: confirm the gap: `.github/workflows/ci.yml` only calls the shared workflow `tanzhongyan-org/.github/.github/workflows/ci.yml@770874f...` with `db-setup-command: make db-migrate`; its steps are not in this repository, so `make db-check` in CI is unproven
  - Step 2: add the job, mirroring the install steps in `.github/workflows/self-test.yml` (same Bun setup action and version); give it `permissions: contents: read` and `timeout-minutes: 10`
  - Step 3: make `ci-passed` fail when `db-check` fails: add `db-check` to `needs` and check `needs.db-check.result` the same way as `needs.ci.result`
  - Step 4: run `make lint` and `make policy`; expected PASS (a YAML syntax check with `bunx yaml-lint` is not installed, so read the diff). The first pull request run is the real test: a pull request that changes `schema.ts` without a migration must show `db-check` red
  - _Requirements: 12.5_
