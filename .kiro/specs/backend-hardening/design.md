# Design: Backend Hardening

Requirements: `.kiro/specs/backend-hardening/requirements.md`. Every change is local to the files named; no schema, migration, route or dependency changes.

## Shared helpers (requirements 1 to 3)

| Helper                       | Lives in                        | Replaces                                                                                                                  |
| ---------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `export type Db = typeof db` | `src/server/db/index.ts`        | 11 local `Db` aliases (requirement 1.2 list)                                                                              |
| `isUniqueViolation(error)`   | `src/server/db/errors.ts` (new) | `isUniqueViolation` in `ads.ts`, `hasPgCode(err, "23505")` in `votes.ts`, `UNIQUE_VIOLATION` in `points/server/router.ts` |
| `assertNotProductionEnv`     | `scripts/unseed.ts` (existing)  | the copied rule inside `assertSeedAllowed`                                                                                |

`isUniqueViolation` walks at most 3 `cause` links (Drizzle wraps the `postgres` error once) and reads `code` as a string. `Tx` types stay where they are; only `Db` moves.

`assertSeedAllowed({ nodeEnv, vercelEnv })` becomes `assertNotProductionEnv({ NODE_ENV: nodeEnv, VERCEL_ENV: vercelEnv })`. If the messages differ ("Refusing to seed" vs "Refusing to unseed"), `assertNotProductionEnv` gains an optional `action` word parameter defaulting to `"unseed"`, so its own callers and tests do not change.

## Server entry point (requirement 4)

Option A (recommended): add `src/features/daily-dig/server/index.ts` that re-exports `ensurePrompt` and `insertSubmission`. It does not import `server-only`, because scripts run under Bun outside Next.js and `server-only` throws there; the layer rule that `"use client"` files never import `~/features/*/server` still keeps it out of client bundles. `scripts/seed-daily-demo.ts` imports `~/features/daily-dig/server`. The `feature-no-deep-imports` rule targets `src/features/**` importers, so a script importing a feature's `server` folder index is allowed and reads as a deliberate public server surface.

Option B: leave the import and document in `AGENTS.md` that scripts may import feature `server/` files. Rejected: it widens a rule for one call site.

## Ad-bounties fixes (requirements 6 and 7)

**withTx (6).** Both `Db` and `Tx` expose `.transaction` (on a `Tx` it opens a savepoint), so the current check always nests. Distinguish by identity instead: the root handle is the one passed from `ctx.db` or `~/server/db`; a transaction is an instance of Drizzle's `PgTransaction` (`drizzle-orm/pg-core`). `withTx` runs `fn(dbOrTx)` directly for a `PgTransaction`, else `dbOrTx.transaction(fn)`.

**advanceCampaign (7).** New signature `advanceCampaign(db, campaignId, expectedStatus?)`. The admin router stops passing `new Date()`. Timed transitions stay in `runCampaignTransitions`, which keeps its `now`.

## Small fixes (requirements 8 to 10)

**Stratum names (8).** `stratumName(id)` returns `id === "fog" ? FOG_NAME : STRATA.find(s => s.id === id).name`, with `FOG_NAME = "Lost in the fog"` next to `FOG`. `STRATUM_NAMES` is deleted.

**Schema aliases (9).** Delete the 8 aliases listed in 9.1 from `schemas/daily.ts`, from the daily-dig barrel's backend section and from `index.test.ts`.

**unseed (10).** `alter table ... disable trigger` is transactional in Postgres, so a rollback restores it. Move the `enable trigger` statement out of `finally` to the end of the success path inside the transaction. No `finally` remains, so the original error propagates.

## Testing

| Req | Test                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `make typecheck` (type-only change)                                                                                                   |
| 2   | `src/server/db/errors.test.ts` (unit, 4 cases) plus existing CONFLICT tests in ads, votes and points                                  |
| 3   | existing `seed-campaign.test.ts` and `unseed.test.ts` unchanged and passing                                                           |
| 4   | `seed-daily-demo.db.test.ts` passes; `make anti-slop`, `make knip`                                                                    |
| 5   | new case in `routers.db.test.ts`                                                                                                      |
| 6   | `ads.db.test.ts` existing concurrency tests, plus one asserting no savepoint when called with a transaction (spy on `tx.transaction`) |
| 7   | `campaigns.db.test.ts` updated calls                                                                                                  |
| 8   | `rarity.test.ts` pins all seven names                                                                                                 |
| 9   | `index.test.ts`, `make knip`                                                                                                          |
| 10  | `unseed.db.test.ts` failure case                                                                                                      |

Gate: `make check` green, then CI and Template self-test on `main`.
