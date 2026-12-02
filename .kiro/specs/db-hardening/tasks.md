# Plan: db-hardening

Repo /Users/weishen/NonSchool/Github/OddSketch, local main. Copy requirements.md, design.md and tasks.md into `.kiro/specs/db-hardening/`. Test first: each test runs red before its code.

Files you may change: `.kiro/specs/db-hardening/*`, `src/server/db/schema.ts` (ad_entries and votes table options only), the two new `drizzle/00NN_*.sql` migrations and `drizzle/meta/*` written by drizzle-kit, `src/server/db/append-only-truncate.db.test.ts` (new), `src/features/ad-bounties/server/votes.db.test.ts`, and any test whose `TRUNCATE` cleanup of an Append_Only_Ledger breaks (list each one).

- [x] 1. F7 failing test: write `src/server/db/append-only-truncate.db.test.ts` (truncate is rejected for each of the three tables, rows survive). Run it red.
- [x] 2. F7 migration: `bunx drizzle-kit generate --custom --name=append_only_no_truncate`. Add the three `before truncate ... for each statement` triggers using the reject functions named in 0002, 0005 and 0008, separated by `--> statement-breakpoint`. Migrate and run the test green.
- [x] 3. F8 failing test: in `votes.db.test.ts`, a cross-campaign vote is rejected with 23503 and a same-campaign vote passes. Run it red.
- [x] 4. F8 schema: add the unique and the two composite foreign keys in `schema.ts`, `bun run db:generate`, migrate, run green. Check that `migrations.test.ts` passes.
- [x] 5. Run the whole db project (`bunx vitest run --project=db`) and fix any test that used `TRUNCATE` on an Append_Only_Ledger for cleanup, by changing that test's cleanup only.
- [x] 6. Verify: unit tests, then `make check` under the shared lock on a fresh migrated database `OddSketch_dbhard`. No e2e. Commit once, with explicit paths.
  - Done 2026-12-03: `make check` exits 0 on main with this work in place.
