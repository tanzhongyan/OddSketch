# Implementation Plan: Backend Hardening

**Goal:** Remove three pieces of repeated code and fix ten small defects found in review of the finished backend, without changing routes, tables, migrations or visible behaviour beyond requirements 6 to 8.

**Architecture:** Shared helpers move to `src/server/db/` (`Db` type, `isUniqueViolation`). Scripts reuse one production guard and reach daily-dig through a new `server/index.ts` entry point. Realtime fixes stay inside `src/features/ghost-rooms/realtime/`. Each defect gets a test that fails before the fix.

**Tech Stack:** TypeScript strict, Drizzle, tRPC 11 (superjson), Vitest, Bun.

**Spec:** `.kiro/specs/backend-hardening/requirements.md` and `design.md`. Read both before starting a task.

## Global Constraints

- No new route, table, column, migration, env variable or dependency. No edit below any barrel's `// UI exports` line. Never edit `tasks-frontend.md`.
- Layer rules from `AGENTS.md` hold: `make anti-slop`, `make knip` (cover exports in tests; never add knip ignores), `make dupes`, `make policy`.
- Test commands: unit `bun run test:unit <file>`; one database file `bun run test --project=db <file>` (compose Postgres must be up). Gates: `make typecheck`, `make lint`.
- Write the failing test first where the task names one.
- Comments and docs describe the code only; they never mention tools, assistants or how the change was produced.
- `ABD` = `src/features/ad-bounties`, `GR` = `src/features/ghost-rooms/realtime`.

### Task 1: Shared `Db` type, unique-violation helper, `withTx`, `advanceCampaign` (requirements 1, 2, 9, 10)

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

### Task 2: Realtime fixes (requirements 6, 7, 8)

**Files:**

- Modify: `GR/room-channel.ts`, `GR/room-channel.test.ts`, `GR/player-controller.ts`, `GR/player-controller.test.ts`, `GR/drawer-controller.ts`, `GR/drawer-controller.test.ts`, `GR/room-session.ts`, `GR/room-session.test.ts`

- [x] 2.1 Dropped count (6). Test first in `room-channel.test.ts`: a broadcast that fails `parseMessage` calls the `onDrop` option with the event name and does not call the listener; a malformed presence payload does not call `onDrop`. Implement: `createRoomChannel(channel, { selfId, onDrop? })`, call `opts.onDrop?.(event)` where `parseMessage` returns `null`. Add `noteDropped(): void` to the player controller interface, running the existing private `drop()`. Wire it in `room-session.ts` (~125, the `createRoomChannel` call; the player controller is created later at ~388, so use a late-bound callback). `room-session.test.ts`: a malformed broadcast emits `{ type: "dropped", count: 1 }`.
- [x] 2.2 Fuse reference (7), per design "Fuse reference". The local fuse starts in `player-controller.ts` `handleTurnStart` (~249), on `sync_reply` (~326, already uses the sender's elapsed time) and in `room-session.ts` (~319, the host's own turn, since broadcasts use `self: false`). Record `{ turnId, at: clock.now() }` at the `turn_start` paths and expose `turnStartedAt(turnId): number | null` (from the player controller, or a small shared recorder in `room-session.ts`, whichever keeps one source of truth; say which under Deviations). Add `getTurnStartedAt(turnId): number | null` to `DrawerDeps`; in `onSyncRequest` use `now - (deps.getTurnStartedAt(state.turnId) ?? turnStartTime)`. Tests in `drawer-controller.test.ts`: (a) the turn starts at t=0, the drawer first acts at t=4000, a sync request at t=5000 replies `fuseElapsedMs: 5000`; (b) takeover with no recorded start: the first act at t=4000, a sync at t=5000 replies `1000`.
- [x] 2.3 Queue cap (8). Export `MAX_PENDING_OPS = 100` from `drawer-controller.ts`. Test first: push 101 ops while the stroke gate is closed; the queue holds 1 op (the newest). Implement in the push path (~97): if `pendingOps.length >= MAX_PENDING_OPS`, set `pendingOps = [op]` instead of pushing; sequence numbers already assigned to the discarded ops are not reused. Add a test, wherever the existing tests wire a drawer and a receiver (`room-session.test.ts` or `player-controller.test.ts`), showing that after an overflow the receiver's `apply` returns `gap`, a `sync_request` is sent, and after the drawer's `sync_reply` the receiver's drawing equals the drawer's.
- [x] 2.4 Run: `bun run test:unit src/features/ghost-rooms`, `make typecheck`, `make knip`.

### Task 3: Daily-dig small fixes (requirements 11, 12)

**Files:**

- Modify: `src/features/daily-dig/rarity.ts`, `src/features/daily-dig/rarity.test.ts`, `src/features/daily-dig/schemas/daily.ts`, `src/features/daily-dig/index.ts` (only above `// UI exports`), `src/features/daily-dig/index.test.ts`

- [x] 3.1 Test first in `rarity.test.ts`: pin `stratumName` for every `StratumId` (the six strata and `fog`) to today's strings (read them from `STRATUM_NAMES` before deleting it). Then derive names from `STRATA` (each entry's name field; if `Stratum` has no name field, add `name` to each `STRATA` entry) plus a `FOG_NAME` constant next to `FOG`; delete `STRATUM_NAMES`.
- [x] 3.2 Delete the 8 aliases listed in requirement 12.1 from `schemas/daily.ts`, the barrel's backend section and `index.test.ts`. Keep `DateSchema`, `LabelSchema`, `StratumIdSchema`, `HistorySchema`. Confirm with `git grep` that nothing else uses the removed names (frontend plan included).
- [x] 3.3 Run: `bun run test:unit src/features/daily-dig`, `make typecheck`, `make knip`.

### Task 4: Scripts (requirements 1 for scripts, 3, 4, 5, 13)

Runs after Task 1 (needs `Db` from `~/server/db`).

**Files:**

- Modify: `scripts/seed-campaign.ts`, `scripts/seed-daily-demo.ts`, `scripts/seed-daily-demo.db.test.ts`, `scripts/unseed.ts`, `scripts/unseed.db.test.ts` (create if missing), `scripts/unseed.test.ts` (only if the guard's message test needs the new parameter)
- Create: `src/features/daily-dig/server/index.ts`
- Modify: `ABD/server/routers.db.test.ts`

- [x] 4.1 In the 3 scripts, replace `export type Db = typeof defaultDb` with `import type { Db } from "~/server/db"`.
- [x] 4.2 `assertSeedAllowed` (`seed-campaign.ts` ~23) delegates to `assertNotProductionEnv` in `scripts/unseed.ts`, keeping its name, signature and message wording (the existing `seed-campaign.test.ts` expectations must pass unchanged). Add an optional action word parameter to `assertNotProductionEnv` only if needed to keep the messages; its own callers stay unchanged.
- [x] 4.3 Create `src/features/daily-dig/server/index.ts` re-exporting `ensurePrompt` and `insertSubmission` from `./service` (no `server-only` import; scripts run under Bun). Point `scripts/seed-daily-demo.ts` and `scripts/seed-daily-demo.db.test.ts` at `~/features/daily-dig/server`. `make knip` must stay clean.
- [x] 4.4 Requirement 5: in `routers.db.test.ts` add a case that calls `admin.seedCampaign` through `callerAs` (admin) with `Date` values for `startsAt`, `votingEndsAt`, `endsAt`, reads the row back and asserts the three timestamps equal the inputs (`getTime()`).
- [x] 4.5 Requirement 13: test first in `scripts/unseed.db.test.ts`: force the body of `unseed` to throw (for example a stubbed delete that throws `new Error("boom")`, or whatever seam the function already offers) and assert the rejection message is `boom` and that `points_ledger_append_only` is enabled afterwards (`select tgenabled from pg_trigger where tgname = 'points_ledger_append_only'` is not `'D'`). Then move the trigger re-enable out of `finally` (~130) to the end of the success path inside the transaction.
- [x] 4.6 Run: `make typecheck`, `bun run test:unit scripts`, `bun run test --project=db scripts`, `bun run test --project=db src/features/ad-bounties/server/routers.db.test.ts`, `make anti-slop`, `make knip`.

### Final gate

- [x] 5.1 `make check` green; push to `main`; CI and Template self-test green.
