# Requirements: Backend Hardening

## Intent

The backend plans (platform, canvas-engine, daily-dig, ghost-rooms, ad-bounties) are built. Review of the finished code left three pieces of repeated code and ten small defects. This spec removes the repetition and fixes the defects, without changing a route, a table, a migration or any behaviour a player can see, except where a requirement below says so (requirements 6, 7 and 8 change realtime edge-case behaviour).

## Goals

- One definition each of the database handle type, the unique-violation check and the seed-script production guard.
- Each defect below is fixed and pinned by a test that failed before the fix.
- Every gate stays green: `make check` locally and CI on `main`.

## Non-goals

- No new feature, route, table, column, migration, environment variable or dependency.
- No frontend work and no edit below any barrel's `// UI exports` line.
- No change to the Elo, rarity, points or lifecycle rules.

## Constraints

- Layer rules from `AGENTS.md` still hold (`make anti-slop`, `make knip`, `make dupes`, `make policy`).
- Exported names that the frontend plans (`tasks-frontend.md`) consume stay as they are. Requirement 12 removes only aliases no plan names.

## Requirements

### 1. One database handle type

_As a maintainer, I want one `Db` type so a change to the database client changes one line._

1.1 THE SYSTEM SHALL export `type Db = typeof db` once, from `src/server/db/index.ts`.
1.2 THE SYSTEM SHALL replace the 11 local `export type Db = typeof ...` declarations (`scripts/seed-campaign.ts`, `scripts/seed-daily-demo.ts`, `scripts/unseed.ts`, `src/features/ad-bounties/server/{admin,ads,campaigns,votes}.ts`, `src/features/daily-dig/server/service.ts`, `src/features/points/server/ledger.ts`, `src/server/auth/players.ts`, `src/server/retention.ts`) with imports of that type.
1.3 No feature barrel exports `Db` today, and none SHALL start to; the type is imported from `~/server/db` (a `type`-only import, so client bundles gain nothing).

### 2. One unique-violation check

_As a maintainer, I want one way to recognise Postgres error 23505._

2.1 THE SYSTEM SHALL provide `isUniqueViolation(error: unknown): boolean` in `src/server/db/errors.ts`, true when the error, or its `cause` chain as wrapped by Drizzle, carries code `23505`.
2.2 THE SYSTEM SHALL use it in `src/features/ad-bounties/server/ads.ts`, `src/features/ad-bounties/server/votes.ts` and `src/features/points/server/router.ts`, removing their local checks, with the same CONFLICT codes and messages as today.
2.3 THE SYSTEM SHALL test it with a direct error, a Drizzle-wrapped error, a different code and a non-object.

### 3. One production guard for seed scripts

3.1 `assertSeedAllowed` in `scripts/seed-campaign.ts` SHALL delegate to `assertNotProductionEnv` in `scripts/unseed.ts` and keep its own name and signature, so existing tests and callers do not change.
3.2 The refusal message SHALL keep naming the variable that caused it.

### 4. Seed script reaches daily-dig through a public entry point

4.1 `scripts/seed-daily-demo.ts` SHALL NOT import `~/features/daily-dig/server/service` directly. See design, "Server entry point", for the chosen route.

### 5. `seedCampaignInput` dates

5.1 THE SYSTEM SHALL keep `z.date()` for `startsAt`, `endsAt` and `votingEndsAt`, because the tRPC transformer is superjson and carries `Date` values.
5.2 THE SYSTEM SHALL add a router test that calls `admin.seedCampaign` through `callerAs` with `Date` values and reads the stored timestamps back unchanged, so a transformer change would fail a test.

### 6. Dropped-message count includes malformed messages

_As a player, I want the "dropped" indicator to count every message my client threw away._

6.1 WHEN `room-channel.ts` discards a message because it fails `parseMessage` (malformed, wrong shape or over its size cap), THE SYSTEM SHALL report it to the player controller, which SHALL increase the same `droppedCount` that guard failures increase and emit `{ type: "dropped", count }`.
6.2 Presence payloads that fail `parsePresence` SHALL keep today's behaviour (the last valid value is kept) and SHALL NOT count as dropped.

### 7. Fuse time in `sync_reply` is measured from the turn's start

_As a player who rejoins mid-turn, I want my fuse to match everyone else's._

7.1 THE drawer controller SHALL measure `fuseElapsedMs` from the local arrival of the `turn_start` message for its current turn, the same reference other players use, not from the first time the drawer controller observed the turn.
7.2 IF the drawer controller never saw that turn's `turn_start` (it took over mid-turn), THEN it SHALL use the moment it took the turn, and the takeover tests SHALL cover this.

### 8. Drawer send queue is bounded

_As a drawer on a slow tick, I want my client not to build up an unbounded backlog._

8.1 THE drawer controller SHALL hold at most `MAX_PENDING_OPS` queued stroke ops (design picks the number).
8.2 WHEN a new op would exceed the cap, THE SYSTEM SHALL discard the queued ops and keep only the new one, so receivers see a sequence gap and recover through the existing `sync_request` path.
8.3 A test SHALL show that after an overflow a receiver reports `gap` and then converges to the drawer's drawing after one sync.

### 9. No nested savepoint in ad-bounties services

9.1 `withTx` in `src/features/ad-bounties/server/ads.ts` SHALL run the callback directly when given a transaction, and open a new transaction only when given the root database handle.
9.2 Behaviour of `submitAd` and `reportAd` SHALL be unchanged; the existing concurrent-report tests SHALL still pass.

### 10. `advanceCampaign` has no unused parameter

10.1 THE SYSTEM SHALL remove the unused `now` parameter from `advanceCampaign` and update its callers (admin router, `runCampaignTransitions` if it calls it, tests).
10.2 The ad-bounties `design.md` "Interfaces" signature SHALL be updated to match.

### 11. Stratum names come from one table

11.1 `stratumName` in `src/features/daily-dig/rarity.ts` SHALL read the name from the `STRATA` table (plus the `fog` entry) instead of a second hand-written map.
11.2 Every stratum name returned SHALL be the same as today (a test pins all seven).

### 12. No duplicate type aliases in the daily-dig schemas

12.1 THE SYSTEM SHALL remove the `*Schema` type aliases in `src/features/daily-dig/schemas/daily.ts` that are identical to another exported type: `SubmitInputSchema`, `ResultSchema`, `TodaySchema`, `DistributionInputSchema`, `DistributionSchema`, `HistoryInputSchema`, `LabelRarityInputSchema`, `LabelRaritySchema`.
12.2 Aliases that are the only name for their type (`DateSchema`, `LabelSchema`, `StratumIdSchema`, `HistorySchema`) SHALL stay.
12.3 The daily-dig barrel above `// UI exports` and `index.test.ts` SHALL drop the removed names. No `tasks-frontend.md` names any of them (checked 2026-11-27).

### 13. `unseed` does not hide the original error

13.1 IF the body of `unseed` throws, THEN the error that reaches the caller SHALL be that error, not a later "current transaction is aborted" error from re-enabling the ledger trigger.
13.2 The trigger SHALL still be enabled after a successful run, and a failed run SHALL leave it enabled (the rollback undoes the disable).
13.3 A db test SHALL force a failure inside the body and assert the original message and that the trigger is enabled afterwards.

## Decisions (2026-11-27)

- Q1. Requirement 4 uses design option A, a daily-dig `server/index.ts` entry point.
- Q2. Requirement 8 resets the queue on overflow; merging queued `points` ops is the rejected alternative in design.
