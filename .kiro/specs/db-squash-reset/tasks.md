# Tasks

- [x] 1 Dump the old-chain schema; list the hand-written SQL.
- [x] 2 Generate `0000_init.sql`, carry the hand-written SQL over, and diff against the old dump until equal.
- [x] 3 Seed data: decide between seeders and `0001_seed.sql`; prove a fresh database plus deploy steps gives the full catalogue.
- [x] 4 `scripts/db-reset-remote.ts` with guard tests (wrong ref, missing confirmation, URL not matching the ref).
- [x] 5 `make db-check`, `make test` on a fresh compose database, `make verify`.
- [ ] 6 Owner-gated: reset preview, migrate, smoke the preview app; reset production, push the squash to main as the owner, and confirm the Deploy workflow's migrate job is green.
