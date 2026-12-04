# Tasks

Coding tier. Run the schema changes after `db-squash-reset` lands, so the indexes go into the single init migration (or into a new 0001 migration if the reset is done).

- [ ] 1 Measure: Supabase region, RTT from `sin1`, per-procedure timing log. Record the baseline.
- [x] 2 Flag cache (P5) with tests. This fixes the "shop closed" bug and can ship first.
- [x] 3 Points pill on `points.balance`; parallel reads in `profile.me`, `getSummary` and `listFor` (P3.3, P3.4).
- [x] 4 `ensurePlayer` cache and the in-memory read limiter (P3.1, P3.2), with tests.
- [x] 5 `daily.submit` round-trip cut and the statement-count DB test (P2). Distribution comes back with the submit.
- [x] 6 Indexes and column trimming (P4); `make db-generate`, `make db-check`.
- [x] 7 Rendering: cached flag reads, `/daily` static shell, bundle check (P6).
  - Done: `not-found.tsx` imports `AdminStepUp` from its component file, so the admin screens chunk (about 46 KB gzip) no longer loads on public routes.
  - Cache Components stays off: enabling it fails the build on the first dynamic route (`/admin/users` reads cookies outside Suspense) and on `export const dynamic` in the two `llms` routes, and the `new Date()` client components follow. Every dynamic route needs Suspense or a restructure, which is far beyond these two pages.
  - Chosen instead (previous-model caching, documented in `caching-without-cache-components`): `/board` is ISR with `revalidate = 60` (static, `s-maxage=60`); its data and the daily prompt go through `readShared` in `src/server/shared-cache.ts` (`unstable_cache`, 60 s, tagged). Writers call `revalidateTag(tag, { expire: 0 })`: ads submit and report, admin Request moderation and lifecycle, the campaigns cron, and prompt overrides. `/daily` stays dynamic because shared-result links read `searchParams` in `generateMetadata`; it runs no query of its own, and `daily.today` reads the prompt from the cache. The anti-slop rule now allows `unstable_cache` only inside `shared-cache.ts` and segment `revalidate` only on `page.tsx`.
  - Invalidation lives in routers and cron routes, never in domain services or scripts: `ads.submit`, `ads.report` (only when it hides the drawing), `account.mergeGuest`, admin Request and daily-override mutations, the campaigns cron, the retention cron (when it deletes drawings), and `admin.flags.set` (`revalidatePath('/board')`, since the page bakes in `sponsor_page`). A profile rename or cosmetic change shows on the board within 60 s. Only `shared-cache.ts` may call `revalidateTag`, `revalidatePath` or `updateTag` (anti-slop rule).
  - Measured on `next start` against local Postgres: 30 `ads.list` requests scan `campaigns` 43 times before and 0 after; `/board` is `ƒ` before and `○` (1 m revalidate) after.
  - First-load JS, gzip, scripts and preloads in the HTML including 39 KB polyfills, before / after: `/` 622 / 562 KB, `/daily` 574 / 515, `/rooms` 598 / 538, `/board` 589 / 530, `/shop` 575 / 515. All routes stay over 250 KB. Largest shared chunks: Supabase client with tRPC and superjson (80 KB), Next client runtime (66), React DOM (63). No chunk loaded by these routes contains TF.js.
  - Build routes: `/` and `/rooms` are static (○); `/daily`, `/board`, `/shop`, `/sponsor`, `/profile` are dynamic (ƒ), before and after.
- [ ] 8 Preview proof (P7) and `OPERATIONS.md` notes.
