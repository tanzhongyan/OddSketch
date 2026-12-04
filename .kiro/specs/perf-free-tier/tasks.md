# Tasks

Coding tier. Run the schema changes after `db-squash-reset` lands, so the indexes go into the single init migration (or into a new 0001 migration if the reset is done).

- [ ] 1 Measure: Supabase region, RTT from `sin1`, per-procedure timing log. Record the baseline.
- [ ] 2 Flag cache (P5) with tests. This fixes the "shop closed" bug and can ship first.
- [ ] 3 Points pill on `points.balance`; parallel reads in `profile.me`, `getSummary` and `listFor` (P3.3, P3.4).
- [ ] 4 `ensurePlayer` cache and the in-memory read limiter (P3.1, P3.2), with tests.
- [ ] 5 `daily.submit` round-trip cut and the statement-count DB test (P2). Distribution comes back with the submit.
- [ ] 6 Indexes and column trimming (P4); `make db-generate`, `make db-check`.
- [ ] 7 Rendering: cached flag reads, `/daily` static shell, bundle check (P6).
- [ ] 8 Preview proof (P7) and `OPERATIONS.md` notes.
