# Fast on free tier (requirements)

Owner goal 2026-12-04: the app must feel fast on Vercel Hobby (`sin1`) and the Supabase free tier. Reported: burying a Daily dig takes more than 3 s, the shop sometimes says "closed", and pages feel slow. The audit found about 17 to 21 sequential DB round trips per Daily submit, fixed per-procedure overhead, a points-pill query on every page, missing indexes, and a flag cache that reads "off" until its first fetch.

## Requirements

### P1 Measure first

1. THE team SHALL record the Supabase project region and the round-trip time from `sin1` to the database, and add both to `OPERATIONS.md`. If the region is not Singapore (`ap-southeast-1`), moving the project there SHALL be raised to the owner; it's free before launch because of the database reset.
2. A server timing log (`src/server/log.ts`) SHALL record per-procedure duration and DB round-trip count in development and preview, so later checks have numbers.

### P2 Daily bury under 600 ms server time

1. `daily.submit` SHALL use at most 6 DB round trips inside its transaction (today about 14). Merge the lock, ban check and prompt reads; drop the second `players FOR UPDATE` in `earnPlayPoints`; fold the day-row and streak reads into one query; read the prompt before writing it.
2. THE result screen SHALL get the distribution with the submit response, or start the request alongside it. It SHALL never wait on a second sequential request.
3. A DB test SHALL count statements per submit and fail above the limit.

### P3 Per-request overhead

1. `ensurePlayer` SHALL not run its two `count(*)` subqueries on every call. Cache "ready" per instance with a short TTL, or move the counts to where they're needed.
2. Read-class rate limits SHALL use the in-memory limiter. Mutations keep the DB limiter.
3. THE header points pill SHALL call `points.balance`, not `cosmetics.list`.
4. `profile.me`, `getSummary` and `listFor` SHALL run independent reads in parallel (`Promise.all`) or as one query.

### P4 Indexes and wide rows

1. Add `points_ledger (player_id, reason, created_at) include (delta)`, `votes (campaign_id, voter_id)`, `votes (ad_low_id)`, `votes (ad_high_id)`, and a GIN index on `match_results.standings`. Drop the template-only `examples` and `feedback` owner indexes if those tables are unused.
2. Reads SHALL select only the columns they use: no `strokes` jsonb in `getToday`; `fetchPinnedDrawings` and `getDuel` get a `LIMIT`.
3. `listPowerUps` SHALL read held counts in one query.

### P5 Flags never flicker

1. THE flag cache SHALL tell "not loaded" apart from "off". The first read on a cold instance SHALL await the fetch, bounded at 500 ms. On a timeout or failure it SHALL use the last good value, else the env override, else the flag's safe default.
2. A failed fetch SHALL retry after 5 s, not 60 s.
3. Unit tests SHALL cover a cold read, a slow fetch, a failed fetch and a stale value.

### P6 Rendering and connections

1. Routes that call `connection()` only to read a flag SHALL read the flag in a cached server function (`"use cache"` with a 60 s life) so the page can be static or ISR. `/daily` SHALL compute the UTC day without forcing the whole route dynamic.
2. Production SHALL use the Supabase transaction pooler (port 6543) with `DB_MAX_CONNECTIONS` 1 to 3. Document this in `OPERATIONS.md`.
3. A bundle check SHALL confirm TF.js is not in any page's first-load JS.

### P7 Proof

1. Before and after: server time for `daily.submit`, `/shop` TTFB, and home LCP on the preview, recorded in the ticket.
2. Targets: submit p50 under 600 ms server time on preview; no "shop closed" across 30 rapid reloads on a cold deploy.
