# Implementation Plan: Backend Hardening

**Goal:** Remove three pieces of repeated code and fix several small defects found in review of the finished backend, without changing routes, tables, migrations or visible behaviour beyond what the requirements name.

**Architecture:** Shared helpers move to `src/server/db/` (`Db` type, `isUniqueViolation`). Scripts reuse one production guard and reach daily-dig through a new `server/index.ts` entry point. Each defect gets a test that fails before the fix.

**Tech Stack:** TypeScript strict, Drizzle, tRPC 11 (superjson), Vitest, Bun.

**Spec:** `.kiro/specs/backend-hardening/requirements.md` and `design.md`. Read both before starting a task.

## Global Constraints

- No new route, table, column, migration, env variable or dependency. No edit below any barrel's `// UI exports` line. Never edit `tasks-frontend.md`.
- Layer rules from `AGENTS.md` hold: `make anti-slop`, `make knip` (cover exports in tests; never add knip ignores), `make dupes`, `make policy`.
- Test commands: unit `bun run test:unit <file>`; one database file `bun run test --project=db <file>` (compose Postgres must be up). Gates: `make typecheck`, `make lint`.
- Write the failing test first where the task names one.
- Comments and docs describe the code only; they never mention tools, assistants or how the change was produced.
- `ABD` = `src/features/ad-bounties`.

### Task 1: Shared `Db` type, unique-violation helper, `withTx`, `advanceCampaign` (requirements 1, 2, 6, 7)

**Files:**

- Modify: `src/server/db/index.ts` (add `export type Db = typeof db;`)
- Create: `src/server/db/errors.ts`, `src/server/db/errors.test.ts`
- Modify: `ABD/server/admin.ts`, `ABD/server/ads.ts`, `ABD/server/campaigns.ts`, `ABD/server/votes.ts`, `ABD/server/admin-router.ts`, `ABD/server/campaigns.db.test.ts`, `ABD/server/ads.db.test.ts`
- Modify: `src/features/points/server/ledger.ts`, `src/features/points/server/router.ts`, `src/server/auth/players.ts`, `src/server/retention.ts`, `src/features/daily-dig/server/service.ts`, `src/features/daily-dig/server/service.db.test.ts`
- Modify: `.kiro/specs/ad-bounties/design.md` (the `advanceCampaign` signature in "Interfaces" only)

- [x] 1.1 Add `export type Db = typeof db` to `src/server/db/index.ts`. In each of the 8 `src/` files above that declare `export type Db = typeof database`, delete the local declaration and `import type { Db } from "~/server/db"`. Keep any runtime `db` import those files already have. `service.db.test.ts` imports `type Db` from `./service` today; switch it to `~/server/db`.
- [x] 1.2 Write `src/server/db/errors.test.ts` first: `isUniqueViolation` is true for `{ code: "23505" }`, true for `new Error("x", { cause: { code: "23505" } })` and for a two-level cause chain, false for `{ code: "23503" }`, false for `null`, a string and `undefined`. Then write `errors.ts`: walk `error`, then `.cause`, at most 3 levels, true when a level is an object whose `code === "23505"`.
- [x] 1.3 Replace the local checks: `isUniqueViolation` in `ABD/server/ads.ts` (lines ~13-20), `hasPgCode` in `ABD/server/votes.ts` (~14, used at ~156; delete `hasPgCode` if nothing else uses it), `UNIQUE_VIOLATION` and `isUniqueViolation` in `points/server/router.ts` (~9-15). Import from `~/server/db/errors`. CONFLICT codes and messages stay identical.
- [x] 1.4 `withTx` in `ABD/server/ads.ts` (~22): write a db test in `ads.db.test.ts` that calls `submitAd` (or `reportAd`) inside `db.transaction(async (tx) => ...)` with a spy on `tx.transaction` and asserts the spy is not called. Then fix `withTx`: if `dbOrTx instanceof PgTransaction` (import from `drizzle-orm/pg-core`) run `fn(dbOrTx)`, else `dbOrTx.transaction(fn)`. If `instanceof` does not hold for Drizzle's postgres-js transaction class, compare against the root `db` instead and note it under Deviations. Existing concurrent-report tests must still pass.
- [x] 1.5 Remove the unused `now` parameter from `advanceCampaign` in `ABD/server/campaigns.ts` (~113): new signature `advanceCampaign(db, campaignId, expectedStatus?)`. Update `ABD/server/admin-router.ts` (~27) and every call in `ABD/server/campaigns.db.test.ts`. Update the signature in `.kiro/specs/ad-bounties/design.md` "Interfaces". `runCampaignTransitions` keeps its `now`.
- [x] 1.6 Run: `make typecheck`, `bun run test:unit src/server/db/errors.test.ts`, `bun run test --project=db src/features/ad-bounties/server`, `bun run test --project=db src/features/points`, `make anti-slop`, `make knip`.

### Task 2: Daily-dig small fixes (requirements 8, 9)

**Files:**

- Modify: `src/features/daily-dig/rarity.ts`, `src/features/daily-dig/rarity.test.ts`, `src/features/daily-dig/schemas/daily.ts`, `src/features/daily-dig/index.ts` (only above `// UI exports`), `src/features/daily-dig/index.test.ts`

- [x] 2.1 Test first in `rarity.test.ts`: pin `stratumName` for every `StratumId` (the six strata and `fog`) to today's strings (read them from `STRATUM_NAMES` before deleting it). Then derive names from `STRATA` (each entry's name field; if `Stratum` has no name field, add `name` to each `STRATA` entry) plus a `FOG_NAME` constant next to `FOG`; delete `STRATUM_NAMES`.
- [x] 2.2 Delete the 8 aliases listed in requirement 9.1 from `schemas/daily.ts`, the barrel's backend section and `index.test.ts`. Keep `DateSchema`, `LabelSchema`, `StratumIdSchema`, `HistorySchema`. Confirm with `git grep` that nothing else uses the removed names (frontend plan included).
- [x] 2.3 Run: `bun run test:unit src/features/daily-dig`, `make typecheck`, `make knip`.

### Task 3: Scripts (requirements 1 for scripts, 3, 4, 5, 10)

Runs after Task 1 (needs `Db` from `~/server/db`).

**Files:**

- Modify: `scripts/seed-campaign.ts`, `scripts/seed-daily-demo.ts`, `scripts/seed-daily-demo.db.test.ts`, `scripts/unseed.ts`, `scripts/unseed.db.test.ts` (create if missing), `scripts/unseed.test.ts` (only if the guard's message test needs the new parameter)
- Create: `src/features/daily-dig/server/index.ts`
- Modify: `ABD/server/routers.db.test.ts`

- [x] 3.1 In the 3 scripts, replace `export type Db = typeof defaultDb` with `import type { Db } from "~/server/db"`.
- [x] 3.2 `assertSeedAllowed` (`seed-campaign.ts` ~23) delegates to `assertNotProductionEnv` in `scripts/unseed.ts`, keeping its name, signature and message wording (the existing `seed-campaign.test.ts` expectations must pass unchanged). Add an optional action word parameter to `assertNotProductionEnv` only if needed to keep the messages; its own callers stay unchanged.
- [x] 3.3 Create `src/features/daily-dig/server/index.ts` re-exporting `ensurePrompt` and `insertSubmission` from `./service` (no `server-only` import; scripts run under Bun). Point `scripts/seed-daily-demo.ts` and `scripts/seed-daily-demo.db.test.ts` at `~/features/daily-dig/server`. `make knip` must stay clean.
- [x] 3.4 Requirement 5: in `routers.db.test.ts` add a case that calls `admin.seedCampaign` through `callerAs` (an admin on the allowlist) with `Date` values for `startsAt`, `votingEndsAt`, `endsAt`, reads the row back and asserts the three timestamps equal the inputs (`getTime()`).
- [x] 3.5 Requirement 10: test first in `scripts/unseed.db.test.ts`: force the body of `unseed` to throw (for example a stubbed delete that throws `new Error("boom")`, or whatever seam the function already offers) and assert the rejection message is `boom` and that `points_ledger_append_only` is enabled afterwards (`select tgenabled from pg_trigger where tgname = 'points_ledger_append_only'` is not `'D'`). Then move the trigger re-enable out of `finally` (~130) to the end of the success path inside the transaction.
- [x] 3.6 Run: `make typecheck`, `bun run test:unit scripts`, `bun run test --project=db scripts`, `bun run test --project=db src/features/ad-bounties/server/routers.db.test.ts`, `make anti-slop`, `make knip`.

### Final gate

- [x] 4.1 `make check` green; push to `main`; CI and Template self-test green.
