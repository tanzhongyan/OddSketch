# Faster dev loop (requirements)

From the efficiency audit on 2026-12-04, measured on a 12-core, 32 GB Windows host. `make verify` takes about 45 s warm and 97 s cold, with test-unit at 26 s warm and 62 s cold (75% of it import time). CI gates take about 8 min. Agent turns and pushes ran whole-repo gates more often than needed, and every UI repro needed hand setup.

## Requirements

### A1 Hooks run each gate once

1. pre-push SHALL run `make verify` only. DB suites (`make test`) run in CI.
2. No agent harness hook SHALL run `make verify` on every turn. Kiro's `test-after-task` hook stays.
3. `supabase start` SHALL load `supabase/config.toml`. A test SHALL reject duplicate TOML keys.

### A2 Seeded dev accounts

1. `make seed` SHALL create a confirmed `player@oddsketch.test` and an `admin@oddsketch.test` (staff, TOTP enrolled with a fixed dev secret) in local Supabase, each with a large points balance through the ledger. The player SHALL own and equip a spread of cosmetics.
2. `make dev-totp` SHALL print the admin's current code.
3. The seed SHALL refuse non-local databases and non-local Supabase URLs.

### A3 Flaky and slow tests

1. Run `make test-unit` five times cold. Any failure SHALL get its test named, then be fixed or quarantined with an owner and an exit date.
2. Profile unit-test import time. Pure-logic tests SHALL run in the `node` environment, not jsdom. Target: `make test-unit` under 15 s warm.
