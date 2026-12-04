# One migration and a clean production database (requirements)

Owner decision 2026-12-04: production holds no data worth keeping, so wipe it and squash to one migration.

Problem: `drizzle/` holds four SQL files (`0000_schema`, `0001_seed`, `0002_ambiguous_master_mold`, `0003_sudden_black_panther`). Before launch, one migration is easier to read and review. Production and preview already applied all four, so changing the files without a reset would break the deploy's migrate job.

## Requirements

### M1 One migration

1. `drizzle/` SHALL hold exactly one schema migration, `0000_init.sql`, generated from `src/server/db/schema.ts`, with one snapshot and a journal of one entry.
2. Seed rows that production needs (catalogue, power-ups, flags) SHALL live in the app's idempotent seeders, not in a migration. If they must ship with the schema, use one `0001_seed.sql` at most.
3. Hand-written SQL in the old migrations (RLS policies, functions, triggers, extensions, grants) SHALL be carried into the new migration. A check SHALL compare `pg_dump --schema-only` of a database migrated from the old chain with one migrated from the new file, and they SHALL match except for ordering.
4. `make db-check` SHALL pass, and `make test` (DB suites) SHALL pass on a fresh database.

### M2 Reset the remote databases

1. Before the squashed migration reaches `main`, the production and preview databases SHALL be reset: drop and recreate the `public` and `drizzle` schemas, and delete all `auth.users`. Supabase-managed schemas stay.
2. The reset SHALL run from a local script (`scripts/db-reset-remote.ts`) that needs an explicit project ref and the typed confirmation `RESET <ref>`, refuses when the ref is not one of the two refs in `.env`, and prints what it will drop first.
3. Right after the reset, the deploy's migrate job SHALL apply `0000_init.sql` cleanly, and the seeders SHALL run once.
4. The Durable Object state in Cloudflare (rooms, lobby) SHALL be considered stale. Document how to clear it, or confirm the rooms tolerate missing players.

## Not doing

- Keeping any production row.
- Changing the expand and contract rule for migrations after launch.
