# Docs and specs consolidation (requirements)

Owner goal 2026-12-04: professional, non-duplicated docs. The README reads for a non-technical person. Technical docs live in a few root `.md` files grouped by topic. Kiro is the only agent harness. Specs are cleaned up, and their real open work is listed.

Today: 6 root docs, 3 governance files hidden in `.github/`, 26 files under `docs/` (product, design, decisions, recipes, runbook, a 41 MB `docs/design/shots/` folder and HTML prototypes), and 49 spec folders. Several of them overlap (see the inventory in the ticket ledger).

## Requirements

### D1 Root layout

1. THE repository root SHALL hold exactly these docs:
   - `README.md`: for players, judges and partners
   - `ARCHITECTURE.md`: code map, request flow, stack, decisions
   - `DEVELOPMENT.md`: setup, commands, testing, local game
   - `OPERATIONS.md`: deploy, environments, integrations, runbook
   - `GAME_DESIGN.md`: rules, modes, economy, monetisation
   - `DESIGN.md`: brand, tokens, motion, cosmetics art rules
   - `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`
   - `AGENTS.md`, `LICENSE`, `NOTICE`
2. `docs/` SHALL be removed. Each fact SHALL move to the one root file that owns its topic. Duplicate text SHALL be merged, not copied.
3. ADRs (`docs/decisions/0001..0004`) SHALL become a "Decisions" section in `ARCHITECTURE.md`, one short entry each (context, decision, consequence).
4. `docs/design/prototypes/`, the HTML direction files and `docs/design/shots/` SHALL be deleted from the tree (they stay in git history).
5. Recipes for features the app doesn't use (`waitlist.md`, `mobile-tokens.md`, the AI cost ledger part of `ai-metering-and-crons.md`) SHALL be deleted. Live recipes (auth providers, payments, observability, crons) SHALL fold into `OPERATIONS.md` "Integrations".

### D2 README

1. `README.md` SHALL read for someone who doesn't code. It SHALL cover: one-line pitch, a hero image or GIF, how to play (Daily Dig, Ghost Rooms, Board), what's free and what costs money, screenshots with captions, the live link, the team, and the Kiroween context (how the team used Kiro: specs, steering, hooks).
2. Technical content in the README SHALL be one "For developers" section that links to the other root files. No commands beyond that link list.
3. Screenshots SHALL be committed small (WebP, under 300 KB each) under `public/readme/` or as repo-relative assets.

### D3 OPERATIONS.md integrations

1. THE "Integrations" section SHALL list, for each of Supabase, Vercel (and Edge Config), Cloudflare Workers and Durable Objects, Google Cloud OAuth client, Stripe, Resend, PostHog and Sentry: what it does for OddSketch, whether it's required or optional, the env keys, and the setup steps.
2. THE Google section SHALL explain the "continue to xxxx.supabase.co" consent text and the two fixes: a Supabase custom auth domain (paid add-on) or Google OAuth app branding (verified app name and logo). The owner picks one.
3. THE section SHALL say whether the AI moderation key is needed. Default: not needed; the CNN runs in the browser. Remove the key from `.env.example` if no code reads it.
4. Deploy notes SHALL include that the Vercel step needs an owner-authored HEAD commit while the project is on Hobby.

### D4 Harness

1. Only `.kiro/` SHALL configure an agent. `.claude/`, `.gemini/` and `scripts/agent-hook.mjs` are already removed (task/dev-acceleration). `AGENTS.md` SHALL stay as the shared instruction file, and its first paragraph SHALL name Kiro as the harness.
2. `.kiro/steering/` SHALL be refreshed. Remove the stale statements (no fast-check; no real money) and anything that restates `AGENTS.md`. Point at the new root files.
3. `.github/` SHALL keep only workflows, `CODEOWNERS`, `renovate.json`, `rulesets/`, the issue templates and the PR template.

### D5 Specs

1. Each spec's task boxes SHALL match the code (use the reconcile report). Real open work SHALL stay unticked with a one-line note.
2. Overlapping specs SHALL be merged into one folder per capability, keeping history notes: payments (4 into `payments`), guest merge (2 into `guest-merge`), home (`home-billboards`, `home-hill-billboards`, `home-legal-bottom`, `home-one-hill`, `home-sign-links` into `home-hill`), dig juice (`dig-juice`, `dig-summary-juice` into `dig-juice`), admin (3 into `admin`), sponsor (2 into `sponsor`), profile and shop (`profile-cosmetics` into `shop-and-profile`).
3. `TRACKER.md` SHALL drop rows superseded by later decisions and keep only live decisions. Discord references SHALL be removed from specs.
4. A new `.kiro/specs/README.md` SHALL index the specs: name, one line, and status (done / open with a count).

### D6 Checks

1. `make policy` SHALL pass (doc links, cited paths, every `.env.example` key in `DEVELOPMENT.md` or `OPERATIONS.md`; update `scripts/repo-policy.mjs` if the docs check reads fixed paths).
2. `scripts/ownership.test.ts`, `CODEOWNERS` and `.gitleaksignore` SHALL point at paths that still exist.
3. `make lint` (markdownlint) SHALL pass.
