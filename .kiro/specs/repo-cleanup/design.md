# Design: repo-cleanup

## Requirement 1

- Delete with `git rm`. Remove `restore-drill` from the Makefile `.PHONY` list and its target.
- `scripts/repo-policy.json`: drop `.agents` from `layout.allow` and `.agents/**` from `docs.exclude`.
- `scripts/visual-capture.mjs`: default shots folder becomes `test-results/visual-capture` (already gitignored by `/test-results`).

## Requirement 2

1. Before any edit, migrate a scratch database `squash_old` with the current 22 files and save `pg_dump --schema-only` plus the `cosmetics` and `power_ups` rows.
2. Generate the new schema migration with `drizzle-kit generate --name schema` into an empty folder.
3. Append, at the end of `0000_schema.sql` and in their old order, every hand-written statement drizzle-kit does not generate: the append-only functions and triggers from old `0002`, `0005`, `0008` and the no-truncate triggers from `0019`. Leave out the inventory guard (`DO $$` block) from old `0006`: in one file it would run before the `inventory` table exists.
4. Generate `0001_seed.sql` with `drizzle-kit generate --custom --name seed` and fill it with the output of `bun scripts/seed-migration.ts`; `SEED_MIGRATION_FILE` becomes `drizzle/0001_seed.sql`.
5. Migrate a scratch database `squash_new`, dump it, and diff against step 1. The diff must be empty except for the `drizzle` schema.
6. Update the three migration-file comments in `src/server/db/schema.ts`; delete `src/server/db/inventory-guard.db.test.ts`.

## Requirement 3

- Provider label maps hold Google only. `LinkProvider = "google"`. Readers that parse a provider return null for anything else, so stored `discord` rows read as null.
- Contract: `provider: z.enum(["google"]).nullable()`.
- Tests, stories and `e2e/shell.spec.ts` move from Discord to Google, or drop the Discord case.

## Requirement 4

- `git mv CODE_OF_CONDUCT.md .github/CODE_OF_CONDUCT.md`; `git mv RUNBOOK.md docs/runbook.md`; fix relative links inside the moved files.
- `docs/README.md` links to the runbook.

## Ownership

Only the docs task edits `README.md`, `DEVELOPMENT.md`, `docs/runbook.md`, `Makefile` and `NOTICE`; it writes the Discord and Drizzle doc lines from this spec.

## After the batch

The owner wipes the local OddSketch and OddSketch_e2e databases; a worker migrates both and runs the real pre-push hook twice.
