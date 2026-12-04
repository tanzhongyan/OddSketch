# Design

## Squash

1. Fresh compose database A: `make db-migrate` with the old chain, then `pg_dump --schema-only` to `old.sql`.
2. Collect every hand-written statement in `drizzle/0000..0003` that Drizzle does not generate (policies, functions, triggers, `create extension`, grants, comments).
3. Delete `drizzle/*.sql` and `drizzle/meta/*`. Run `make db-generate` (name the migration `init`), then append the hand-written SQL to `0000_init.sql` in dependency order.
4. Fresh database B: `make db-migrate`, `pg_dump --schema-only` to `new.sql`. Diff with sorted statements; record any difference in the ticket and resolve it.
5. Move the `0001_seed.sql` data into the seeders if they don't already cover it (`seedCatalogue`, `seedPowerUps`). Check what the deploy runs: if production never runs seeders, keep a `0001_seed.sql` made of idempotent `insert … on conflict do nothing`.

## Reset script `scripts/db-reset-remote.ts`

- Inputs: `--ref <project ref>`, the env `DATABASE_DIRECT_URL_<REF>` (or one URL passed via stdin), and an interactive confirmation.
- Steps in one transaction: `drop schema public cascade; create schema public; grant usage on schema public to anon, authenticated, service_role; grant all on schema public to postgres, service_role; drop schema if exists drizzle cascade; delete from auth.users;`. Reapply Supabase's default privileges on public.
- Then `bun run db:migrate` with the same URL, then run the seeders.
- Run order: preview first, check the preview app, then production. Then push the squash to `main` (owner-authored HEAD, see the deploy note in `docs/runbook.md`).

## Runbook

Add "Reset a remote database" to `docs/runbook.md`: when to use it (pre-launch only), the commands, and how to clear Durable Object storage (`wrangler` delete of DO namespaces, or a bump of the DO class name through a migration tag).
