# Implementation Plan: repo-cleanup

**Goal:** Remove unused files, squash Drizzle to two migrations, remove Discord login, tidy root docs.

**Spec:** `.kiro/specs/repo-cleanup/requirements.md` and `design.md`.

## Global Constraints

- Edit only the files each task lists. Stage exact paths; commit on local main; never push.
- Workers run non-database checks only; the batch-end gate runs `make verify` and `make test`.

## Tasks

- [ ] 1. Squash Drizzle migrations
  - Files: `drizzle/**`, `scripts/seed-migration.ts`, `scripts/seed-migration.test.ts`, `src/server/db/schema.ts` (comments only), delete `src/server/db/inventory-guard.db.test.ts`
  - Steps: design Requirement 2 steps 1 to 6; run `make db-check` and `make test-unit`; expected PASS and an empty dump diff
  - _Requirements: 2.1 to 2.6_

- [ ] 2. Remove Discord login
  - Files: auth, account and profile features, `src/shared/components/crayon/link-cta*`, `src/shared/config/site.ts`, `packages/shared/contract/api/profile.ts`, `supabase/config.toml`, `.env.example`, their tests and stories, `e2e/shell.spec.ts`, `docs/product/*`, `docs/recipes/auth-providers.md`, `.kiro/steering/recipes.md`
  - Steps: change the tests first and run `make test-unit` (expected FAIL); change the code; run `make test-unit` (expected PASS)
  - _Requirements: 3.1 to 3.9_

- [ ] 3. Remove unused files and tidy root docs
  - Files: the Requirement 1 deletions, `Makefile`, `scripts/repo-policy.json`, `scripts/visual-capture.mjs`, `CODE_OF_CONDUCT.md`, `RUNBOOK.md`, `scripts/runbook.test.ts`, `README.md`, `DEVELOPMENT.md`, `.github/CONTRIBUTING.md`, `docs/README.md`, `NOTICE`
  - Steps: delete and move; fix links; `make licenses`; run `make test-unit`, `make lint`, `make policy`; expected PASS
  - _Requirements: 1.1 to 1.5, 3.7, 4.1 to 4.6_

- [ ] 4. Batch gate and fresh databases
  - Steps: batch-end `make verify` and `make test`; after the owner wipes both local databases, migrate them and run `lefthook run pre-push` twice; expected PASS both times
  - _Requirements: 5.1_
