# Tasks

Coding tier. Run the schema changes after `db-squash-reset` lands, so the indexes go into the single init migration (or into a new 0001 migration if the reset is done).

- [ ] 1 Measure: Supabase region, RTT from `sin1`, per-procedure timing log. Record the baseline.
- [x] 2 Flag cache (P5) with tests. This fixes the "shop closed" bug and can ship first.
- [x] 3 Points pill on `points.balance`; parallel reads in `profile.me`, `getSummary` and `listFor` (P3.3, P3.4).
- [x] 4 `ensurePlayer` cache and the in-memory read limiter (P3.1, P3.2), with tests.
- [x] 5 `daily.submit` round-trip cut and the statement-count DB test (P2). Distribution comes back with the submit.
- [x] 6 Indexes and column trimming (P4); `make db-generate`, `make db-check`.
- [ ] 7 Rendering: cached flag reads, `/daily` static shell, bundle check (P6).
  - Done: `not-found.tsx` imports `AdminStepUp` from its component file, so the admin screens chunk (about 46 KB gzip) no longer loads on public routes.
  - Blocked: `/daily` and `/board` need `connection()` removed. `make anti-slop` rejects segment `revalidate`, and `"use cache"` needs `cacheComponents`. Enabling it fails the build on `new Date()` in client components (home-hill, daily-dig countdown, feedback, shop, profile), several owned by the partner.
  - First-load JS, gzip, scripts and preloads in the HTML including 39 KB polyfills, before / after: `/` 622 / 562 KB, `/daily` 574 / 515, `/rooms` 598 / 538, `/board` 589 / 530, `/shop` 575 / 515. All routes stay over 250 KB. Largest shared chunks: Supabase client with tRPC and superjson (80 KB), Next client runtime (66), React DOM (63). No chunk loaded by these routes contains TF.js.
  - Build routes: `/` and `/rooms` are static (○); `/daily`, `/board`, `/shop`, `/sponsor`, `/profile` are dynamic (ƒ), before and after.
- [ ] 8 Preview proof (P7) and `OPERATIONS.md` notes.
