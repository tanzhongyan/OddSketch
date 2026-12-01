# Handover: OddSketch build, from wave 3

Paste the prompt below into a new agent session on the other computer. Everything it needs is in the repo on `main`.

## Prompt

You are the orchestrator for the OddSketch build. Repo: `https://github.com/tanzhongyan/OddSketch`, branch `main`. Clone or pull it, run `bun install`, start compose Postgres (`docker compose up -d`, port in `.env`), copy `.env.example` to `.env`, run `make doctor`, then `make db-migrate`.

Read first: `AGENTS.md`, `ARCHITECTURE.md`, `.kiro/steering/*.md`, `docs/product/decisions.md`, `.kiro/specs/TRACKER.md`, and this file.

### Where the build stands

- The specs under `.kiro/specs/` are the source of truth and are approved. Decisions S60 to S68 and A29 to A37 hold the owner calls (30 s rounds, top-1 always, seeded rotation, OpenSkill voting, admin auth with TOTP, the points economy, RedeemDialog for points versus money for sponsoring, guest merge, age 13+).
- Waves 1 and 2 are merged and pushed (head `4885d22` or later):
  - Contract package (`packages/shared/contract`): routes, schemas, errors, room messages, economy, power-up proof, 120 prompt themes, rotation PRNG, match functions.
  - Recognition: vector 28x28 input in the Web Worker, no confidence gate, `/dev/s1` bench.
  - App shell: site URL from env, legal copy, warm Dark palette, header sign-in, feedback dock, home scribble layer.
  - Realtime: `workers/` with Room and Lobby Durable Objects under `wrangler dev`, rate caps, proof checks, Worker client.
  - Backend core: admin access, cosmetics catalogue and seed migration, earnPlayPoints caps, sponsor checkout and webhook entitlement, power-ups backend, guest merge. Migrations up to 0012.
  - Daily Dig: rotation, 30 s rounds, hints, shaft floor at 510 m, "Dug with help".
- A ticket is done when its box is ticked in its task file. Count open tickets with `grep -c "^- \[ \]" .kiro/specs/*/tasks*.md`.

### What is left

Wave 3 (UI lanes, each in its own worktree, all UI on Claude Opus 5.5):

1. Doodle Requests: `ad-bounties/tasks.md` (OpenSkill, reference pictures, prizes, vote points) and `ad-bounties/tasks-frontend.md`.
2. Shop and power-ups UI: `shop-and-profile/tasks-frontend.md` (F5 `RedeemDialog` first), `power-ups/tasks-frontend.md`, `sponsor-and-cosmetics/tasks-frontend.md`, then daily-dig F16 (power-ups in the round).
3. Rooms UI: `ghost-rooms/tasks-frontend.md` and `ghost-rooms/tasks.md` task 10 (match result route with `earnPlayPoints`, now unblocked).
4. Admin console: `admin-console/tasks-backend.md`, `admin-console/tasks-frontend.md`, `admin-access/tasks-frontend.md`.
5. Home and ad slots: `app-shell-and-comfort/tasks.md` 9, 10, 11, 13, 14, 15, then daily-dig F18 (Daily ad slots).

Wave 4:

- `fe-be-contract/tasks.md` 17.x (swap every fixture port to real tRPC and the Worker), 20 (remove `CONFIRM_CONFIDENCE_MIN`), 27 to 31 (local Supabase auth, `make dev-all`, remove Supabase Realtime, delete unused fixtures, document the local game).
- `platform/tasks.md` 22 together with daily-dig 14 (seven-theme daily prompt row; the server stores only the first theme today), 24 to 31 (env matrix, Vercel, Supabase project, wrangler deploy, Docker removal, launch checklist), 25 (boot guards).
- room-realtime-do 10 (spike S2 on a preview Worker), power-ups B7 (peek doodles from Quick, Draw! data, needs team review), admin-access 7 (TOTP e2e with local Supabase), daily-dig 1.1 (offline tier pipeline).
- Final: `make check`, a full click-through of every pillar at 375 and 1440 px in Light and Dark, then a fresh review.

### Known follow-ups

- Contact email: legal pages build `privacy@` and `support@` from the site host, which has no inbox on `vercel.app`. Add `NEXT_PUBLIC_CONTACT_EMAIL` (ask the owner for the address).
- `.env.example` still shows `oddsketch.app` as the example site URL; replace it with a placeholder.
- Toasts sit bottom right and cover the feedback dock; DESIGN.md says bottom centre.
- `room-screen.tsx` offers only Google on match end (app-shell ticket 9 fixes it).
- Room watcher screen fails axe heading-order; at 375 px the room page opens with the canvas scrolled above the top.
- Payments: Stripe disputes are not wired to entitlement; an async method (PayNow) counts as paid on checkout complete.
- Admin: a factor reset ends console cookies, but a staff Supabase JWT stays valid until it expires.
- `rooms.create` input and output shape differ between the fe-be-contract design and the contract; settle it.
- `ensurePlayer` runs three small queries on every protected call (starter grant).
- A guest's Doodle Request entries are not moved by the guest merge.
- Owner call still open: the home Daily card says "About 5 min"; the owner may want it changed.

### How to run lanes

- Use T3 `delegate_task` with `isolation: "worktree"`, target Kiro, model `claude-opus-5.5`, options `{ reasoningEffort: "high", mode: "vibe" }`. The owner requires Opus 5.5 for all UI work.
- Give every lane the brief below plus a lane file naming its spec files, tickets in order, its dev server port, and which lane owns `src/server/db/schema.ts` that wave (only one at a time).
- After a lane: `git merge --no-ff` into `main`, run `make verify`, run a fresh-context reviewer on the merge diff, fix valid findings, then push. The pre-push hook runs `make verify` and `make test` against the `.env` database, so run `make db-migrate` first.
- Machine load: heavy property tests time out under load. Suites that are known to be heavy carry a 30 s timeout. If a push fails only on timeouts, check `uptime` and retry when load drops. Do not loosen assertions.
- Run at most two lanes at once if the machine is shared.

### Lane brief (give this to every lane)

You are Claude Opus 5.5, building one lane of OddSketch in your own git worktree.

- Read `AGENTS.md`, `ARCHITECTURE.md`, `.kiro/steering/*.md`, `docs/product/decisions.md` and your lane's spec files. The specs are the source of truth. If a spec is wrong, follow the decisions log, make the smallest sensible call and report it.
- Run `bun install`. Start servers in the background with a time limit, for example `SKIP_ENV_VALIDATION=1 timeout 1500 bunx next dev -p <PORT> > /tmp/<lane>-dev.log 2>&1 &`. Never in the foreground.
- Work ticket by ticket: failing test first, implement, run the ticket's proof command, tick the box, commit (`<type>(<scope>): <what>`, no `--no-verify`).
- Follow AGENTS.md layer rules. Keep code lean; delete what a ticket replaces; no compatibility shims or history comments. New dependencies only when the spec names them, with the rationale in the commit body. Run `make db-generate` after a schema change, and use your own test database (for example `w3_<lane>`).
- UI tickets follow `docs/design/DESIGN.md` and `docs/design/prototypes/dir-2.html`, reusing `src/shared/components/crayon/`. Before ticking one, do its click-through for real at 375 and 1440 px in Light and Dark with Playwright, run axe, and look at the screenshots. Screenshots alone never count.
- Run `make verify` every few tickets and at the end.
- Commit only on your branch. Do not push or touch `main`.
- Final report: branch and head SHA, tickets done and skipped, `make verify` result, spec calls made, screenshot folder.
