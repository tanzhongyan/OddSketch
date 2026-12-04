# Tasks

Branch `task/dev-acceleration`.

- [x] 1 Duplicate `email_optional` key removed from `supabase/config.toml`; the config test rejects duplicate keys.
- [x] 2 pre-push runs `make verify` once.
- [x] 3 `.claude/`, `.gemini/` and `scripts/agent-hook.mjs` removed; repo policy no longer allows them.
- [ ] 4 Seeded dev accounts and `make dev-totp` (A2).
- [ ] 5 Cold-run flake hunt (A3.1).
- [ ] 6 Test environment split and import profiling (A3.2).
