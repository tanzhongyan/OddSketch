.PHONY: setup dev dev-all test test-unit lint fix typecheck verify check build audit policy template-debt fmt \
	anti-slop knip dupes db-generate db-push db-migrate db-check tokens contrast brand-check \
	licenses security seed dev-totp doctor \
	e2e crawl a11y lighthouse static-routes stories stories-build mock-rooms \
	workers-dev typecheck-workers test-workers \
	smoke-rls

BIN := node_modules/.bin

# bun's installer puts it in ~/.bun/bin, which non-interactive shells (hooks, agents) often lack.
export PATH := $(HOME)/.bun/bin:$(PATH)

setup:
	bun install --frozen-lockfile
	$(BIN)/lefthook install

dev:
	bun run dev

# Starts local Supabase, runs Drizzle migrations against it, and runs Worker + Next.js together.
dev-all:
	bun scripts/dev-all.ts

test:
	bun run test --coverage

test-unit:
	bun run test:unit

# Formats one file: make fmt FILE=path.
fmt:
	$(BIN)/biome check --write --no-errors-on-unmatched --files-ignore-unknown=true $(FILE)

lint:
	$(BIN)/biome check .
	$(BIN)/markdownlint-cli2

fix:
	$(BIN)/biome check --write .

typecheck:
	bun run typecheck

build:
	bun run build

# Entry files come from the package.json "knip" field; SKIP_ENV_VALIDATION keeps config loading free of a database URL.
knip:
	node scripts/run-env.mjs SKIP_ENV_VALIDATION=1 -- knip

dupes:
	$(BIN)/fallow dupes --quiet --no-fragments

anti-slop:
	$(BIN)/ast-grep scan
	$(BIN)/ast-grep test --skip-snapshot-tests

policy:
	node scripts/repo-policy.mjs all

audit:
	bun audit --audit-level=moderate

template-debt:
	@git grep -n "TEMPLATE-TODO(" -- . ':(exclude)Makefile' ':(exclude).ast-grep' || true

# Brand and theme gates.
tokens:
	bun scripts/generate-tokens.ts

icons:
	bun scripts/brand-icons.ts

contrast:
	bun scripts/check-contrast.ts

brand-check:
	node scripts/brand-check.mjs

# Ops gates.
licenses:
	node scripts/licenses.mjs

security:
	node scripts/security.mjs

# One-shot aids.
doctor:
	node scripts/doctor.mjs

# Seeds local Supabase by default; override with SEED_DATABASE_URL=... or pass SEED_ARGS=--allow-remote.
SEED_DATABASE_URL ?= postgresql://postgres:postgres@127.0.0.1:54322/postgres
seed:
	DATABASE_URL=$(SEED_DATABASE_URL) bun scripts/seed.ts $(SEED_ARGS)

dev-totp:
	bun scripts/dev-totp.ts

stories:
	bun run storybook

stories-build:
	NEXT_BUILDING=1 bun run build-storybook

# Local stand-in for the realtime Worker on ws://localhost:8788 (see DEVELOPMENT.md).
mock-rooms:
	bun scripts/mock-room-server.ts

# The realtime Worker under wrangler dev on port 8787, bindings from workers/.dev.vars.
workers-dev:
	cd workers && bun run dev

typecheck-workers:
	cd workers && ../$(BIN)/tsc --noEmit -p .

test-workers:
	cd workers && bun run test

# Preview checks, run against PREVIEW_URL (or a local server).
e2e:
	node scripts/playwright-run.mjs all

crawl:
	node scripts/playwright-run.mjs crawl

a11y:
	node scripts/playwright-run.mjs a11y

lighthouse:
	node scripts/lighthouse.mjs

static-routes:
	node scripts/run-env.mjs SKIP_ENV_VALIDATION?=1 NEXT_BUILDING=1 -- next build
	node scripts/static-routes.mjs

# Fast gate for hooks: no database, no build.
verify: typecheck typecheck-workers lint test-unit test-workers knip dupes anti-slop policy tokens contrast brand-check db-check

# Full gate set used by CI. Tests need DATABASE_URL and a migrated database.
check: typecheck typecheck-workers lint test test-workers build knip dupes anti-slop policy tokens contrast brand-check db-check

db-generate:
	bun run db:generate

db-push:
	bun run db:push

db-migrate:
	bun run db:migrate

db-check:
	node scripts/check-migrations.mjs

# Smoke checks against local Supabase.
smoke-rls:
	DATABASE_URL="$${DATABASE_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}" node --env-file-if-exists=.env supabase/smoke/rls-smoke.mjs

