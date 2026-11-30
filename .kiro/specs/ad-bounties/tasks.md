# Implementation Plan: Doodle Requests and Billboard (backend)

**Goal:** Build the server half of pillar 3: Request lifecycle with its cron route, drawing submission, blind Elo duels, the public billboard query, the admin routes that feed them, the required demo seed script, and the Request description, requester name and optional reference picture (tasks 17 to 20).

**Architecture:** Pure rule files (Elo, lifecycle, ranking, pairing, schemas) are written test-first and tested without a database. Thin services in `src/features/ad-bounties/server/` run them inside Drizzle transactions. The platform's stub routers `ads-router.ts`, `votes-router.ts` and `admin-router.ts` get their bodies replaced by calls to those services, keeping each route's auth level and `limits.<class>`. Moderation sits behind one function, `moderateAd`, and Request winners receive a cosmetic. Nothing here touches React, the DOM or `window`.

**Tech Stack:** TypeScript strict, tRPC 11, Drizzle, zod 4, Vitest, `fast-check`, canvas-engine's `drawingSchema`, platform's `earnPoints`.

**Spec:** `.kiro/specs/ad-bounties/requirements.md` and `design.md`. The plan argues from the spec, so executors read both.

**Split:** this file is the backend plan (Weishen, `@weishenl`; Kiro's task runner reads this name). The frontend plan is `.kiro/specs/ad-bounties/tasks-frontend.md` (Zhong Yan). Its "Contract from backend" table names what this plan delivers. The two plans together cover every requirement number (coverage table in `scratch/plan-ad-bounties.txt`). Requirements 2.10, 5.9 and 9.4 are met by the frontend plan only.

Platform and canvas-engine are built first (TRACKER T11). Tasks 2 to 16 assume these exports exist, cited by name because the platform and canvas-engine plans are being split into backend and frontend files and task numbers may move:

- platform: `callerAs` (`src/server/api/test-session.ts`), `linkedProcedure`, `adminProcedure`, `publicProcedure`, `protectedProcedure` (`src/server/api/trpc.ts`), `limits` (`src/server/api/rate-limit.ts`), `earnPoints`, `Tx`, `LedgerReason` (barrel `~/features/points`, platform task 10; code under `src/features/**` never imports `~/features/points/server/ledger`, which the `feature-no-deep-imports` anti-slop rule rejects), tables `players`, `campaigns` (with `isSeed`), `adEntries`, `adReports`, `votes`, `pointsLedger` (`src/server/db/schema.ts`; `campaigns.id` and `ad_entries.id` are uuid, platform task 4), `runRetention` (`src/server/retention.ts`), the three router stub files exporting `adsRouter`, `votesRouter` and `adminRouter`, already registered in `root.ts` by platform task 13 (this plan never edits `root.ts`), `notImplemented`, `cronAuthorized` and `unauthorized` (`src/server/cron.ts`, already in the repo).
- canvas-engine (`~/features/canvas-engine`): `drawingSchema`, type `Drawing`, `makeFakeDrawing(seed)`.

If one is missing, task 1 stops and reports; do not recreate it here.

## Global Constraints

- Auth levels and limit classes exactly as in requirement 10.1: `ads.list` public/read; `ads.submit` linked/adSubmit (5 per hour); `ads.report` linked/write (30 per minute); `votes.duel` linked/read (120 per minute, shared bucket); `votes.cast` linked/vote (30 per minute); `admin.seedCampaign`, `advanceCampaign`, `approveAd`, `rejectAd`, `hideAd` admin/write; `admin.reviewReports` admin/read. This plan adds no limit and no new route.
- Elo: start 1000, K = 32, integer ratings, the loser loses exactly the winner's gain, no clamp (6.1, 6.2, 6.5).
- Saved drawings hold final strokes only, validated by `drawingSchema` plus at least one stroke and a last point time of at most 35 000 ms (3.3, 3.7).
- Votes unique on `(voter_id, ad_low_id, ad_high_id)` with `ad_low_id < ad_high_id` (T6, 5.2, 5.3).
- Blind duels: no artist, Elo, vote count or player id in `votes.duel` or `votes.cast`; `ads.list` returns only the key set of 2.4 and only pinned, not hidden drawings of non-draft Requests (2.4, 2.5, 4.7, 5.7).
- Points only through `earnPoints` (imported from `~/features/points`): `ad_entry_approved` 50 and `ad_pinned` 500, ref key = drawing id (7.3, 8.4).
- Voter, artist and reporter ids come from the verified session, never from input; input schemas are `z.strictObject` with `z.uuid()` ids (3.9, 10.4).
- `moderateAd` renders the strokes to a PNG and calls omni-moderation with `fetch` (no new dependency); the OpenAI key is a server-only variable read through `~/shared/config/env` and added to `.env.example` and `DEVELOPMENT.md`. Winners receive a cosmetic inventory row, never a claim route (8.2, 8.9, 9.2). Dependency rationale goes in the pull request description and ADR 0003.
- Seed data: `scripts/seed-campaign.ts` is required; it is the only writer of `players.is_seed` and `campaigns.is_seed`; no code under `src/` reads `is_seed` (1.12 to 1.14). Seeded requester names are fictional (S18, A13).
- Votes are deleted by platform `runRetention` from `campaigns.voting_ends_at`; this plan never deletes votes (11.5).
- This plan edits neither `src/server/db/schema.ts` nor `drizzle/` (11), nor `src/server/api/root.ts`.
- Server code (routers, services, `scripts/`) imports only pure names from feature barrels (`~/features/canvas-engine`, `~/features/points`), never a hook or component that the frontend plans add under `// UI exports`.
- `packages/shared/analytics.ts` gains `"vote"` in this plan's task 12 and nowhere else; no other plan edits that file (owner decision 2026-11-26).
- No Playwright, no `*.test.tsx`, no jsdom. `*.test.ts` has no database; `*.db.test.ts` runs on compose Postgres (`.kiro/steering/testing.md`).
- Test commands. Unit project: `make test-unit` (one file: `bun run test:unit <file>`). One database file: `bun run test --project=db <file>` (needs `docker-compose up -d postgres` and `make db-migrate` first, `DATABASE_URL=postgresql://postgres:password@localhost:5432/OddSketch`). Gates: `make typecheck`, `make lint`, `make anti-slop`, `make policy`, `make knip`.
- Property tests use `fast-check` (installed by platform task 1; this plan only checks it is there). Properties marked db use a small `numRuns` (25) and each run builds its own rows in a rolled-back or uniquely keyed scope.
- Commits: Conventional Commits, no AI trailers. Stage explicit paths and commit with `git commit -m "..." -- <paths>`; never `git add -A`, `git add .` or `git commit -a`. On `index.lock`, wait 10 seconds and retry.
- Paths marked (planned) do not exist yet; the task that lists them under `create` makes them. `ABD` below means `src/features/ad-bounties`.

## Review Focus

Input classes the spec implies and the owning task's tests pin, most likely first:

- A pool with 0 or 1 approved drawings, or where every drawing is the voter's own, or every pair already voted: `votes.duel` answers `{ done: true }`, never an error and never a pair of one drawing with itself (tasks 5, 12).
- A Request that closes with no drawings, fewer drawings than slots, or only `pending`/`hidden` drawings: it ends `pinned`, pins what exists, awards nothing for the rest (task 9).
- A drawing at the edges: last point at exactly 35 000 ms is accepted, 35 001 is `BAD_REQUEST`; `[]` and a drawing whose only stroke has no points are `BAD_REQUEST` (task 6).
- A hostile or malformed requester link in `admin.seedCampaign`: `javascript:alert(1)`, `data:text/html,x`, `http://example.com`, `https://`, ` https://x.test` with a leading space, an empty string (task 6).
- The cron route and an admin hand-advance racing on one Request, and cron seeing a Request the admin already pinned: the second caller changes nothing and reports no failure (task 9).
- A hostile reference picture in `admin.seedCampaign`: an SVG, an HTML file renamed `.png`, a GIF, a 262 145-byte PNG, a 1025-pixel-wide PNG, a picture with no alt text, a picture the moderation stub flags and one where the stub throws (tasks 18, 18.1).
- A description of exactly 140 code points, 141 code points, only spaces, a newline in the middle, and 140 emoji (task 17, 17.1).
- Two taps on the same duel, in either order of winner and loser: one vote, one Elo change, the second call `CONFLICT` (task 12, P8).

## Tasks

Tasks 1 to 16 are built. Tasks 17 to 20 change the built code for the description, the requester name, the optional reference picture and the Request wording of player-facing messages. Where a later task's text differs from an earlier one (`brand` and `brief` in tasks 6, 9, 11, 12 and 15), the later task wins.

- [x] 1. Preconditions: tooling, exports and platform schema
  - Files: test `ABD/server/preconditions.db.test.ts` (planned); no other edits (platform owns `schema.ts` and `drizzle/`)
  - Consumes: everything in the list above
  - Produces: proof that requirement 11 and the imports hold before any service is written
  - Step 1: check by reading: `package.json` has `fast-check`; `src/server/api/test-session.ts` exports `callerAs`; `src/features/points/index.ts` exports `earnPoints`; `src/features/canvas-engine/index.ts` exports `drawingSchema` and `makeFakeDrawing`; `src/server/api/root.ts` registers `ads`, `votes` and `admin`; the three router files exist. If anything is missing, stop and report which platform or canvas-engine task is not built. Do not install or create it here.
  - Step 2: write db tests that pass only if the platform delivered, using the `db` connection and the `schema.ts` tables: `it("campaigns.id and ad_entries.id are uuid columns")` (reads `information_schema.columns.data_type`; the plan's `z.uuid()` ids, the pair key `${low}:${high}` and the `ad_low_id < ad_high_id` check all assume it), `it("a second ad_entries row for one campaign and player fails with 23505")`, `it("a campaign with status 'bogus' fails the check")`, `it("two ad_reports rows for one ad and reporter fail with 23505")`, `it("campaigns.voting_ends_at, campaigns.is_seed and ad_entries.pin_rank exist")`, `it("a vote with ad_low_id >= ad_high_id fails the check")`, `it("runRetention keeps votes whose campaign's draw end was 40 days ago but voting end is yesterday, and deletes them 31 days after voting end")` (11.5), `it("runRetention keeps a pinned ad older than 90 days and deletes an unpinned one")` (7.7). Each test inserts its own rows and removes them.
  - Step 3: run `bun run test --project=db ABD/server/preconditions.db.test.ts` (full path); expected PASS. A failing assertion means the platform item is missing: stop and report it, do not add a migration.
  - Step 4: commit `test(ad-bounties): pin the platform schema this spec relies on`
  - _Requirements: 3.6, 7.7, 8.6, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6_

- [x] 2. Elo
  - Files: create `ABD/lib/elo.ts` (planned); test `ABD/lib/elo.test.ts` (planned)
  - Consumes: nothing
  - Produces: `K = 32`, `START_ELO = 1000`, `expectedScore(own: number, other: number): number` (`1 / (1 + 10 ** ((other - own) / 400))`), `applyVote(winner: number, loser: number): { winner: number; loser: number }`
  - Step 1: write failing tests: `it("equal ratings 1000 v 1000 give 1016 and 984")`, `it("a 1000 beating a 1400 gains 29")` (round(32 * (1 - 0.0909)) = 29), `it("a 1400 beating a 1000 gains 3")`, `it("expectedScore of equal ratings is 0.5")`, `it("returns integers")`
  - Step 2: run `bun run test:unit ABD/lib/elo.test.ts`; expected FAIL with "Cannot find module './elo'"
  - Step 3: implement. The winner's gain is `Math.round(K * (1 - expectedScore(winner, loser)))`; the loser loses the same integer. No clamp.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(ad-bounties): add Elo rating functions`
  - _Requirements: 6.1, 6.2_

- [x] 2.1 Property test: Elo conserves the total and stays sane (P1)
  - For any ratings 1 to 4000 and either order, `applyVote` returns integers whose sum equals the input sum and whose winner gain is in 0..K. For any sequence of up to 500 votes among 2 to 12 drawings starting at 1000 (generator: drawing count, then a list of distinct-index pairs with a winner flag), every rating is a finite integer, the sum is `1000 * n`, and each rating is within `K * votesInvolved` of 1000. As a property-based test in `ABD/lib/elo.test.ts`.
  - _Validates: 6.2, 6.3, 6.4, 6.5_

- [x] 2.2 Property test: upset gain is monotonic (P2)
  - For any ratings `a <= b`, the gain of `a` beating `b` is at least the gain of `b` beating `a`, as a property-based test in `ABD/lib/elo.test.ts`.
  - _Validates: 6.3_

- [x] 3. Lifecycle rules
  - Files: create `ABD/lib/lifecycle.ts` (planned); test `ABD/lib/lifecycle.test.ts` (planned)
  - Consumes: nothing
  - Produces: `type CampaignStatus = "draft" | "live" | "voting" | "closed" | "pinned"`, `STATUS_ORDER: readonly CampaignStatus[]` (that order), `canAdvance(from: CampaignStatus, to: CampaignStatus): boolean` (true only when `to` is the next entry), `nextCampaignStatus(c: { status: CampaignStatus; endsAt: Date; votingEndsAt: Date }, now: Date): CampaignStatus | null`
  - Step 1: write failing tests: `it("draft is never advanced by the clock")` (now far after both ends: null), `it("live before endsAt is null; at endsAt exactly is voting")`, `it("voting before votingEndsAt is null; at votingEndsAt exactly is closed")`, `it("pinned is null")`, `it("closed is null")` (closed is never stored; the pin step ends in pinned), `it("canAdvance(live, voting) is true and canAdvance(live, closed) is false")`, `it("canAdvance(pinned, draft) is false")`
  - Step 2: run `bun run test:unit ABD/lib/lifecycle.test.ts`; expected FAIL with "Cannot find module './lifecycle'"
  - Step 3: implement. The cut-off is inclusive (`now >= endsAt` moves on). `nextCampaignStatus` returns one step only.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(ad-bounties): add campaign lifecycle rules`
  - _Requirements: 1.1, 1.2, 1.5, 1.6, 1.7, 1.8_

- [x] 3.1 Property test: lifecycle only moves forward one step (P7)
  - For any two statuses, `canAdvance(from, to)` is true exactly when `to` follows `from` in `STATUS_ORDER`; for any Request dates and any `now`, `nextCampaignStatus` is null for `draft`, `closed` and `pinned`, never skips a status, and is null before the relevant end time, as a property-based test in `ABD/lib/lifecycle.test.ts`.
  - _Validates: 1.2, 1.5, 1.6, 1.7_

- [x] 4. Ranking and pinning order
  - Files: create `ABD/lib/ranking.ts` (planned); test `ABD/lib/ranking.test.ts` (planned)
  - Consumes: nothing
  - Produces: `type RankableAd = { id: string; elo: number; createdAt: Date }`, `rankAds<T extends RankableAd>(ads: readonly T[]): T[]` (Elo descending, `createdAt` ascending, `id` ascending; returns a new array), `pickPinned<T extends RankableAd & { votes: number }>(ads: readonly T[], slots: number): T[]` (every drawing when `ads.length < slots`; otherwise the first `slots` of `rankAds` among drawings with `votes >= 1`, so a zero-vote drawing is never pinned and a slot can stay empty, 7.2)
  - Step 1: write failing tests: `it("orders by Elo descending")`, `it("breaks an Elo tie by earlier createdAt, then by id")`, `it("does not mutate its input")`, `it("pickPinned returns all ads, voted or not, when there are fewer than slots")`, `it("pickPinned never returns a zero-vote ad when ads are at least slots")` (4 drawings, 3 slots, one zero-vote drawing with the top Elo: it is skipped), `it("pickPinned leaves a slot empty when too few ads have votes")` (4 drawings, 3 slots, 2 voted: returns 2), `it("pickPinned of an empty list is empty")`
  - Step 2: run `bun run test:unit ABD/lib/ranking.test.ts`; expected FAIL with "Cannot find module './ranking'"
  - Step 3: implement with one comparator; compare ids with `<`, not `localeCompare`, so the order matches Postgres byte order for uuids.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(ad-bounties): add ranking and pin selection`
  - _Requirements: 6.6, 7.1, 7.2_

- [x] 4.1 Property test: ranking is total and repeatable (P3)
  - For any drawings (random Elo drawn from a small range so ties are common, random times and ids, any input order), `rankAds` returns the same sequence for every permutation of the input, never mutates its input, and is sorted by Elo descending, then time ascending, then id ascending, as a property-based test in `ABD/lib/ranking.test.ts`.
  - _Validates: 6.6_

- [x] 4.2 Property test: pinning takes exactly the top slots (P4)
  - For any drawings with vote counts 0 to 3 and any `slots` 1 to 12: when `ads.length < slots`, `pickPinned` returns every drawing; otherwise it returns `min(slots, voted)` distinct drawings, none with zero votes, each ranking at or above every voted drawing not returned, as a property-based test in `ABD/lib/ranking.test.ts`.
  - _Validates: 7.1, 7.2_

- [x] 5. Pair selection
  - Files: create `ABD/lib/pairing.ts` (planned); test `ABD/lib/pairing.test.ts` (planned)
  - Consumes: nothing
  - Produces: `canonicalPair(a: string, b: string): { low: string; high: string }`, `pairKey(a: string, b: string): string` (`${low}:${high}`), `pickDuel(input: { ads: readonly { id: string; playerId: string; votes: number; elo: number }[]; voterId: string; voted: ReadonlySet<string>; skip: ReadonlySet<string>; random: () => number }): { left: string; right: string } | null`. `canonicalPair` and `pairKey` also go to the barrel (task 8) because the client builds `skip` keys with them.
  - Step 1: write failing tests: `it("canonicalPair puts the lower id first in either order")`, `it("pairKey is the same for both orders")`, `it("pickDuel returns null for 0 ads, 1 ad, and 2 ads where one is the voter's own")`, `it("never offers the voter's own ad")`, `it("never offers a voted pair, in either order")`, `it("starts from the ad with the fewest votes")` (three drawings with votes 5, 0, 5: the 0-vote drawing is in the pair), `it("pairs it with the closest-rated eligible opponent")`, `it("avoids a skipped pair while another pair exists")`, `it("returns a skipped pair when it is the only eligible pair")`, `it("random decides left and right order only, never eligibility")` (random 0 and random 0.99 give the same two ids)
  - Step 2: run `bun run test:unit ABD/lib/pairing.test.ts`; expected FAIL with "Cannot find module './pairing'"
  - Step 3: implement per `design.md` "Duel selection": the preferred pairs are eligible pairs not in `skip`, falling back to all eligible pairs when none; the first drawing is the one with the fewest votes that has at least one pair in that set (random among ties via `random`), the opponent its closest Elo in that set (random among ties). Eligible = neither drawing has `playerId === voterId`, ids differ, `pairKey` not in `voted`. Pools are small (a Request has dozens of drawings), so building all pairs is fine. // shortcut: O(n^2) pair scan, switch to a query-side pick if a Request passes ~500 approved drawings.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(ad-bounties): add duel pair selection`
  - _Requirements: 4.4, 4.5, 4.8, 4.9, 5.2_

- [x] 5.1 Property test: duels respect eligibility (P5)
  - For any pool, voter, voted set and skip set, `pickDuel` returns null or two different drawings, neither authored by the voter, whose pair key is not in `voted`; it returns a skipped pair only when every eligible pair is skipped. As a property-based test in `ABD/lib/pairing.test.ts` with an injected `random`.
  - _Validates: 4.4, 4.5, 4.8_

- [x] 5.2 Property test: pair keys are order-free (P6)
  - For any two different ids, `canonicalPair(a, b)` equals `canonicalPair(b, a)`, `low < high`, and `pairKey` is identical for both orders, as a property-based test in `ABD/lib/pairing.test.ts`.
  - _Validates: 5.2, 5.3_

- [x] 6. Input schemas, shared types and constants
  - Files: create `ABD/schemas/ad-bounties.ts` (planned), `ABD/types.ts` (planned); test `ABD/schemas/ad-bounties.test.ts` (planned)
  - Consumes: `drawingSchema`, `Drawing` from `~/features/canvas-engine`; `CampaignStatus` (task 3)
  - Produces, in `schemas/ad-bounties.ts`: `AD_ROUND_MS = 30_000`, `MAX_AD_DURATION_MS = 35_000`, `MAX_SLOTS = 12`, `MAX_SKIP_KEYS = 20`; zod `z.strictObject` inputs `submitAdInput` (`{ campaignId: uuid, strokes }`), `reportAdInput` (`{ adId }`), `duelInput` (`{ campaignId, skip?: string[] }`, at most `MAX_SKIP_KEYS`, each matching `^[0-9a-f-]{36}:[0-9a-f-]{36}$`), `castVoteInput` (`{ campaignId, winnerId, loserId }`, `winnerId !== loserId`), `adminAdInput` (`{ adId }`, used by approve, reject and hide), `listAdsInput` (`{ campaignId?: uuid }`, optional whole input), `advanceCampaignInput` (`{ campaignId, expectedStatus?: CampaignStatus }`), `seedCampaignInput` (`{ brand, brief, link, rewardCosmeticId, startsAt: Date, endsAt: Date, votingEndsAt: Date, slots }`) and their inferred input types `SubmitAdInput`, `SeedCampaignInput`. In `types.ts`: `BillboardCampaign = { id: string; brand: string; brief: string; link: string; reward: { id: string; name: string }; status: "live" | "voting" | "pinned"; endsAt: Date; votingEndsAt: Date; slots: number }`; `BillboardAd = { id: string; campaignId: string; rank: number; strokes: Drawing; brand: string; link: string; reward: { id: string; name: string }; artistHandle: string; artistCharacter: string }`; `BillboardResult = { campaigns: BillboardCampaign[]; ads: BillboardAd[] }`; `DuelAd = { adId: string; strokes: Drawing }`; `Duel = { done: true } | { done: false; left: DuelAd; right: DuelAd; brand: string; brief: string }`; `ReportedAd = { adId: string; reports: number; state: "pending" | "approved" | "rejected" | "hidden"; strokes: Drawing }`; `SubmitAdResult = { adId: string; moderationState: "approved" | "pending" | "rejected" }`.
  - Step 1: write failing tests (valid inputs built with `makeFakeDrawing(1)`): `it("accepts a drawing whose last point is at exactly 35000 ms")`, `it("rejects 35001 ms")`, `it("rejects [] and a drawing whose only stroke has no points")`, `it("rejects an extra playerId, elo, moderationState or pinned key")` (3.9), `it("rejects a non-uuid campaignId")`, `it.each(["javascript:alert(1)", "data:text/html,x", "http://example.com", "https://", " https://x.test", ""])("seedCampaignInput rejects link %s")`, `it("accepts https://brand.test/path?x=1")`, `it("rejects an empty or whitespace-only brand and brief")`, `it("rejects endsAt not after startsAt, and votingEndsAt not after endsAt")`, `it("rejects slots 0 and 13 and accepts 1 and 12")`, `it("duelInput rejects 21 skip keys and a malformed key")`, `it("castVoteInput rejects winnerId equal to loserId")`
  - Step 2: run `bun run test:unit ABD/schemas/ad-bounties.test.ts`; expected FAIL with "Cannot find module"
  - Step 3: implement. Use `z.uuid()`, `z.strictObject`, `.refine` for the duration (the last point of the last stroke, `t` is monotone) and for date order. The link check is `new URL(value)` in a refine with `protocol === "https:"` and `value === value.trim()`. // decision: a drawing with no points at all is rejected as well as `[]` (3.3 names only "no strokes"; a stroke without points is no ink).
  - Step 4: run the same command, then `make typecheck`; expected PASS
  - Step 5: commit `feat(ad-bounties): add input schemas and shared types`
  - _Requirements: 1.4, 3.3, 3.7, 3.9, 4.8, 5.4, 10.4_

- [ ] 7. Moderation
  - Files: create `ABD/server/moderation.ts` (planned); test `ABD/server/moderation.test.ts` (planned)
  - Consumes: nothing
  - Produces: `type ModerationVerdict = "approved" | "pending" | "rejected"`, `moderateAd(entry: { strokes: unknown; playerId: string; campaignId: string }, deps: { render(strokes): Uint8Array; moderate(png): Promise<{ flagged: boolean }> }): Promise<ModerationVerdict>` (flagged gives `rejected`, clean gives `approved`, a thrown or timed-out call gives `pending`), `REPORT_AUTO_HIDE_THRESHOLD = 3`
  - Step 1: write failing tests: `it("a flagged drawing is rejected")`, `it("a clean drawing is approved")`, `it("a failed or slow call gives pending")`, `it("the auto-hide threshold is 3")`, `it("only the PNG is sent to the service")` (8.9)
  - Step 2: run `bun run test:unit ABD/server/moderation.test.ts`; expected FAIL
  - Step 3: implement with the injected `deps` so tests need no network; the default `moderate` posts to the omni-moderation endpoint with a 3-second timeout
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(ad-bounties): add the moderation seam`
  - _Requirements: 8.1, 8.2, 8.8, 8.9_

- [x] 8. Public barrel (pure exports) and client rules
  - Files: create `ABD/index.ts` (planned), `ABD/index.test.ts` (planned), `ABD/lib/client-rules.ts` (planned), `ABD/lib/client-rules.test.ts` (planned)
  - Consumes: tasks 3, 5, 6, 7
  - Produces: in `lib/client-rules.ts`, the plain functions the frontend hooks call so their logic has a unit test (the repo has no DOM test project): `appendSkipKey(keys: readonly string[], key: string): string[]` (appends, drops an existing copy of `key`, keeps the `MAX_SKIP_KEYS` newest, never mutates its input; 4.8, 5.9), `castOutcome(errorCode: string | undefined): "next" | "error"` (`undefined` and `"CONFLICT"` give `"next"`: a repeat vote on a pair is already counted; anything else gives `"error"`), `slotSizeForRank(rank: number): "1x1" | "2x1" | "2x2"` (default mapping: rank 1 is `2x2`, ranks 2 and 3 are `2x1`, the rest `1x1`; 2.10, A5; Zhong Yan may change the mapping, and then changes this test with it). `index.ts` re-exporting, with `export type` for types: `CampaignStatus`, `BillboardCampaign`, `BillboardAd`, `BillboardResult`, `Duel`, `DuelAd`, `ReportedAd`, `SubmitAdInput`, `SubmitAdResult`, `SeedCampaignInput`, `ModerationVerdict`; and values `AD_ROUND_MS`, `MAX_AD_DURATION_MS`, `MAX_SLOTS`, `MAX_SKIP_KEYS`, `pairKey`, `appendSkipKey`, `castOutcome`, `slotSizeForRank`. It has the line `// UI exports` after the pure exports: the frontend plan adds only UI export lines below it. No server file, no zod input schema and no React is exported (client code imports this barrel).
  - Step 1: write failing tests in `client-rules.test.ts`: `it("appendSkipKey keeps the 20 newest keys")` (21 appends leave keys 2..21), `it("appendSkipKey moves a repeated key to the end without a duplicate")`, `it("appendSkipKey does not mutate its input")`, `it.each([[undefined, "next"], ["CONFLICT", "next"], ["BAD_REQUEST", "error"], ["FORBIDDEN", "error"]])("castOutcome(%s) is %s")`, `it.each([[1, "2x2"], [2, "2x1"], [3, "2x1"], [4, "1x1"], [12, "1x1"]])("slotSizeForRank(%i) is %s")`; and in `index.test.ts` `it("exports the names the frontend contract lists and nothing from server/")` (dynamic import; check each value name; read the file and assert it has no `from "./server`, contains the line `// UI exports`, and no line above that comment re-exports from `./components/` or `./hooks/`). Never assert that the file ends with the comment: the frontend plan appends below it.
  - Step 2: run `bun run test:unit ABD/index.test.ts ABD/lib/client-rules.test.ts`; expected FAIL with "Cannot find module"
  - Step 3: write `client-rules.ts` and `index.ts`
  - Step 4: run the same command and `make typecheck`; expected PASS. `make knip` unused-export hits on this barrel are expected until the frontend imports it; do not silence them.
  - Step 5: commit `feat(ad-bounties): add the public barrel and client rules`
  - _Requirements: 2.9, 2.10, 4.8, 5.9_

- [x] 9. Request service
  - Files: create `ABD/server/campaigns.ts` (planned); test `ABD/server/campaigns.db.test.ts` (planned)
  - Consumes: `nextCampaignStatus`, `canAdvance` (task 3), `pickPinned` (task 4), `SeedCampaignInput` (task 6), `earnPoints`, `Tx`, `campaigns`, `adEntries` tables, `Db = typeof db` from `~/server/db`
  - Produces: `seedCampaign(db: Db, input: SeedCampaignInput): Promise<{ id: string }>` (status `draft`); `advanceCampaign(db: Db, campaignId: string, now: Date, expectedStatus?: CampaignStatus): Promise<CampaignStatus>` (one step per call, returns the new status; when `expectedStatus` is given and differs from the status read under the row lock, it changes nothing and returns the stored status, so a double click is harmless, 1.9, 1.10; `draft` to `live` is allowed here only; `pinned` is `CONFLICT`; the `voting` step runs `pinCampaign` and returns `"pinned"`; unknown id `NOT_FOUND`); `runCampaignTransitions(db: Db, now: Date): Promise<{ advanced: number; failures: { id: string; message: string }[] }>` (every non-draft, non-pinned Request, one transaction per step, a Request whose `now` is past both ends moves through every step the clock allows, one failing Request does not stop the others); `pinCampaign(tx: Tx, campaignId: string): Promise<{ pinned: number }>`. Each transition locks the Request row `for update` and re-reads its status inside the transaction, so a concurrent caller that finds it already moved changes nothing (the cron path) or gets `CONFLICT` (the admin path when the status is `pinned`).
  - Step 1: write failing db tests with explicit `now`: `it("seedCampaign creates a draft and stores the reward cosmetic id and rejects an id outside the catalogue")` (1.3, 9.1), `it("advanceCampaign publishes a draft, then moves live to voting to pinned, and a fourth call is CONFLICT")` (1.2, 1.5, 1.9), `it("advanceCampaign moves a campaign before its end time")` (1.9), `it("advanceCampaign with expectedStatus live on a campaign already in voting changes nothing and returns voting")` (1.10), `it("two advanceCampaign calls with the same expectedStatus move one step")` (`Promise.all`; 1.10), `it("runCampaignTransitions never publishes a draft")` (1.5), `it("runCampaignTransitions moves live to voting only after endsAt")`, `it("a live campaign past both ends ends pinned in one call")`, `it("closing pins the top slots by Elo among approved ads and ranks them 1..n")` (7.1), `it("an unapproved or hidden ad is never pinned")`, `it("an approved ad with no votes is not pinned when ads are at least slots, and is pinned when there are fewer ads than slots")` (7.2), `it("closing awards 500 points with reason ad_pinned and ref key ad id to each pinned artist")` (7.3), `it("closing with no ads, or only pending ads, ends pinned with nothing pinned and no points")` (7.4), `it("a campaign with a reward cosmetic creates no claim or notification row")` (7.5, 9.2, assert no new rows in any table other than ad_entries, Requests, points_ledger, inventory), `it("a second runCampaignTransitions changes nothing and awards nothing twice")` (1.10), `it("a failure while pinning leaves the campaign in voting with no pins and no points")` (1.11; `vi.spyOn` on `earnPoints` to throw on the second pinned artist), `it("one failing campaign does not stop another from advancing and is listed in failures")`
  - Step 2: run `bun run test --project=db ABD/server/campaigns.db.test.ts` (full path); expected FAIL with "seedCampaign is not defined"
  - Step 3: implement the four functions. `pinCampaign` loads the Request's drawings with `moderation_state = 'approved'` and each drawing's vote count (votes where it is `ad_low_id` or `ad_high_id`), calls `pickPinned(ads, campaign.slots)`, sets `pinned = true` and `pin_rank` 1..n, then `earnPoints(tx, { playerId, amount: 500, reason: "ad_pinned", refKey: adId })` per pinned drawing, then inserts one `inventory` row with source `campaign` for the artist and `campaign.reward_cosmetic_id` (on conflict do nothing), then sets the Request `status = 'pinned'`. `closed` is never written; it is the first half of this transaction (design "Lifecycle").
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(ad-bounties): add the campaign service with pinning`
  - _Requirements: 1.1, 1.2, 1.3, 1.5, 1.6, 1.7, 1.9, 1.10, 1.11, 7.1, 7.2, 7.3, 7.4, 7.5, 9.1_

- [x] 9.1 Property test: pinning pays once (P9)
  - For any Request with random approved drawings and slots 1 to 12, running `pinCampaign` or `runCampaignTransitions` n times (1 to 4) leaves exactly `min(slots, ads)` pinned drawings, one `ad_pinned` ledger row per pinned artist, and later runs change nothing, as a property-based test (db, `numRuns` 25) in `ABD/server/campaigns.db.test.ts`.
  - _Validates: 1.10, 7.3, 7.4_

- [x] 10. Request cron route
  - Files: create `src/app/api/cron/campaigns/route.ts` (planned), `src/app/api/cron/campaigns/route.test.ts` (planned); modify `README.md` (one line next to the platform's retention-route paragraph: call `GET /api/cron/campaigns` by hand with `curl -H "Authorization: Bearer $CRON_SECRET"`; no scheduler is registered, T12)
  - Consumes: `runCampaignTransitions` (task 9), `cronAuthorized`, `unauthorized` from `~/server/cron`, `db` from `~/server/db`
  - Produces: `GET /api/cron/campaigns`: `unauthorized()` (401) when `cronAuthorized(request)` is false, otherwise `Response.json(report)` with 200, or 500 with the same body when `failures` is non-empty (mirrors platform retention route). No scheduler and no `vercel.json` cron entry (T12).
  - Step 1: write failing unit tests mocking `~/features/ad-bounties/server/campaigns` and `~/server/db`: `it("answers 401 without the secret and runs nothing")`, `it("answers 200 with the advanced count")` (`Authorization: Bearer test-cron-secret`, the secret `vitest.config.ts` sets), `it("answers 500 with the failures listed when one campaign failed")`, `it("never publishes a draft")` is task 9's test; here assert `runCampaignTransitions` is called once with a `Date`
  - Step 2: run `bun run test:unit src/app/api/cron/campaigns/route.test.ts`; expected FAIL
  - Step 3: implement the route; export only `GET`
  - Step 4: run the same command and `make anti-slop`; expected PASS
  - Step 5: commit `feat(ad-bounties): add the campaign cron route`
  - _Requirements: 1.5, 1.8, 1.10_

- [x] 11. Drawings service: billboard, submit, report
  - Files: create `ABD/server/ads.ts` (planned); test `ABD/server/ads.db.test.ts` (planned)
  - Consumes: `submitAdInput` types (task 6), `BillboardResult`, `SubmitAdResult` (task 6), `moderateAd`, `REPORT_AUTO_HIDE_THRESHOLD` (task 7), `earnPoints`, tables. Functions take `db: Db | Tx` so a test can pass a transaction.
  - Produces: `listBillboard(db, campaignId?: string): Promise<BillboardResult>`; `submitAd(db, playerId: string, input: SubmitAdInput, now: Date): Promise<SubmitAdResult>`; `reportAd(db, reporterId: string, adId: string): Promise<void>`
  - Step 1: write failing db tests for `submitAd`: `it("stores one entry with Elo 1000, not pinned, state pending, for the session player")` (3.2, 3.10), `it("refuses after the draw end even when status is still live: FORBIDDEN 'This campaign is not accepting drawings', nothing stored")` (3.4), `it("refuses before the draw start")`, `it("refuses a campaign in draft, voting and pinned")`, `it("NOT_FOUND for an unknown campaign")` (3.5), `it("a second entry by the same player is CONFLICT 'You already entered this campaign'")` (3.6), `it("two simultaneous submissions store one row")` (`Promise.allSettled` of two calls), `it("a moderateAd verdict of approved stores approved and awards 50 once; rejected stores rejected and awards nothing")` (8.1, 8.4; `vi.mock` of `./moderation`)
  - Step 2: write failing db tests for `listBillboard`: `it("with no id returns live and voting campaigns and the pinned ads of pinned campaigns, newest campaign first")` (2.2), `it("with an id returns that campaign and, when pinned, its ads in rank order")` (2.3), `it("never returns a draft campaign, an unpinned ad or a hidden ad")` (2.5), `it("an unknown or draft campaign id is NOT_FOUND")` (2.6), `it("an empty billboard returns { campaigns: [], ads: [] }")` (2.7), `it("an ad has exactly the keys id, campaignId, rank, strokes, brand, link, reward, artistHandle, artistCharacter")` (2.4, `Object.keys(...).sort()` equality), `it("the reward cosmetic is returned unchanged")` (9.5), `it("an artist whose players row is gone shows handle 'Unknown ghost' and character 'ghost'")` (2.8; run inside a transaction that sets `session_replication_role = replica` to delete the players row, then rolls back), `it("strokes come back as the stored Drawing")` (2.9)
  - Step 3: write failing db tests for `reportAd`: `it("a second report by the same player changes nothing")` (8.6), `it("reporting a pending, rejected, hidden or draft-campaign ad is NOT_FOUND")` (8.6), `it("the report that reaches REPORT_AUTO_HIDE_THRESHOLD distinct reporters hides the ad in the same transaction")` (8.8), `it("a duplicate report never counts toward the threshold")`
  - Step 4: run `bun run test --project=db ABD/server/ads.db.test.ts` (full path); expected FAIL with "submitAd is not defined"
  - Step 5: implement. Selects are explicit column lists, never `select *`. The player id is an argument. Time checks use the injected `now`. A unique violation (`error.cause?.code === "23505"`, since Drizzle wraps Postgres errors) maps to `CONFLICT`. `reportAd` treats a drawing as visible when `moderation_state = 'approved'` and its Request status is `voting` or `pinned`; it inserts with `on conflict do nothing`, then counts reports and hides at the threshold, all in one transaction.
  - Step 6: run the same command; expected PASS
  - Step 7: commit `feat(ad-bounties): add billboard, submit and report services`
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.9, 3.10, 8.1, 8.4, 8.6, 8.8, 9.4_

- [x] 11.1 Property test: public billboard never leaks (P10)
  - For any mix of Requests, drawings, moderation states, pinned flags and votes, `listBillboard(db)` called with no player context returns objects whose keys are a subset of the 2.4 set and never a drawing that is hidden, not pinned or in a `draft` Request, as a property-based test (db, `numRuns` 25) in `ABD/server/ads.db.test.ts`.
  - _Validates: 2.4, 2.5_

- [x] 12. Votes service: duel and cast
  - Files: create `ABD/server/votes.ts` (planned); modify `packages/shared/analytics.ts`; test `ABD/server/votes.db.test.ts` (planned)
  - Consumes: `pickDuel`, `pairKey`, `canonicalPair` (task 5), `applyVote` (task 2), `Duel`, schemas (task 6), `trackServer` from `~/server/analytics`
  - Produces: `getDuel(db, voterId: string, input: { campaignId: string; skip?: string[] }, random?: () => number): Promise<Duel>`; `castVote(db: Db, voterId: string, input: { campaignId: string; winnerId: string; loserId: string }): Promise<{ ok: true }>`. `packages/shared/analytics.ts` gains `"vote"` in `serverAnalyticsEvents` (the taxonomy rejects any other name, so without it `trackServer` silently drops the event); it stays server-only so browsers cannot forge it.
  - Step 1: write failing db tests for `getDuel`: `it("returns two approved ads as { adId, strokes } plus description, reference picture and requester name, and no artist, Elo, count or player id")` (4.2, 4.7; assert exact keys), `it("is done when no pair remains, for 0 ads, 1 ad, only the voter's own ads, and every pair voted")` (4.5), `it("FORBIDDEN 'Voting is not open' outside voting, NOT_FOUND for an unknown campaign")` (4.6), `it("never offers the voter's own ad or an unapproved or hidden ad")` (4.3, 4.4), `it("never offers a pair already voted, in either order")` (4.4), `it("prefers the ad with the fewest votes")` (4.9), `it("avoids skipped pair keys unless nothing else is eligible")` (4.8)
  - Step 2: write failing db tests for `castVote`: `it("stores the canonical pair, the winner and the session voter, and updates both ratings by applyVote")` (5.2), `it("rejects a pair containing the voter's own ad: BAD_REQUEST, nothing changed")` (5.4), `it("rejects an ad from another campaign, a pending ad and a hidden ad")` (5.4), `it("FORBIDDEN 'Voting is not open' when the campaign is not voting")` (5.5), `it("a repeat of the same pair in either order is CONFLICT with no Elo change")` (5.3), `it("returns exactly { ok: true }")` (5.7), `it("records one vote analytics event with the campaign id and no ad id")` (5.8; `__setAnalyticsAdapterForTests` from `~/server/analytics`), `it("a failing analytics capture does not fail the vote")` (5.8)
  - Step 3: run `bun run test --project=db ABD/server/votes.db.test.ts` (full path); expected FAIL with "getDuel is not defined"
  - Step 4: implement. `getDuel` loads the Request, then the approved drawings with their vote counts (one query) and the voter's voted pair keys, calls `pickDuel` with `skip` as a set, and maps ids to `{ adId, strokes }`. `castVote` runs in one transaction: select the Request `for share` (a close in progress, which takes `for update`, serialises with it), check `voting`, validate the two drawings by a plain select, insert the vote (canonical order; `23505` becomes `CONFLICT`), lock the two drawing rows `for update` ordered by id, re-read their Elo, `applyVote`, update both. Capture the analytics event after the transaction commits, inside `try/catch`, `distinctId` = voter id, properties `{ campaignId }`.
  - Step 5: run the same command and `bun run test:unit src/app/api/analytics/route.test.ts` (the taxonomy file's existing test); expected PASS
  - Step 6: commit `feat(ad-bounties): add duel and vote services`
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8_

- [x] 12.1 Property test: duplicate votes change Elo once (P8)
  - For any pair and n = 1 to 8 simultaneous `castVote` calls by one voter on that pair (`Promise.allSettled`, random winner/loser order across calls), exactly one `votes` row exists, exactly one call succeeds, the rest reject with `CONFLICT`, and the two ratings equal `applyVote` applied once, as a property-based test (db, `numRuns` 25) in `ABD/server/votes.db.test.ts`. Add `it("two voters voting on overlapping pairs at once lose no update and do not deadlock")` as a plain test: three drawings, voter A on (1,2) and voter B on (2,3) in parallel, final Elo equals both updates applied (5.6).
  - _Validates: 5.2, 5.3, 5.6_

- [x] 13. Admin service
  - Files: create `ABD/server/admin.ts` (planned); test `ABD/server/admin.db.test.ts` (planned)
  - Consumes: `earnPoints`, tables, `ReportedAd` (task 6)
  - Produces: `approveAd(db: Db, adId: string): Promise<void>`; `rejectAd(db: Db, adId: string): Promise<void>`; `hideAd(db: Db, adId: string): Promise<void>`; `reviewReports(db: Db): Promise<ReportedAd[]>`
  - Step 1: write failing db tests: `it("approveAd moves pending to approved and awards 50 with reason ad_entry_approved and the ad id as ref key")` (8.3, 8.4), `it("approveAd twice: the second is CONFLICT and the ledger has one row")` (8.4), `it("approveAd on rejected or hidden is CONFLICT")` (8.3), `it("rejectAd moves pending to rejected and awards nothing; from any other state is CONFLICT")` (8.3, 8.4), `it("an unknown ad id is NOT_FOUND for approve, reject and hide")`, `it("hideAd works from every state and twice without error")` (8.5), `it("hiding a pinned ad removes it from listBillboard, promotes no other ad and keeps the points")` (7.6), `it("reviewReports lists reported ads most reported first with count, state and strokes")` (8.7), `it("reviewReports also lists a pending ad with no report, count 0, after the reported ones")` (8.7, the demo path submit then approve), `it("reviewReports omits an approved, rejected or hidden ad with no report")`
  - Step 2: run `bun run test --project=db ABD/server/admin.db.test.ts` (full path); expected FAIL with "approveAd is not defined"
  - Step 3: implement each transition as a conditional `update ... where id = $1 and moderation_state = 'pending' returning player_id` and check the returned row count, so a race cannot award twice; when zero rows return, read the drawing to choose `NOT_FOUND` or `CONFLICT`. Approve and its `earnPoints` share one transaction. `reviewReports` left-joins `ad_reports` with `group by`, keeps rows where the count is at least 1 or the state is `pending`, and orders by count descending, then oldest first (oldest report, or the drawing's `created_at` when it has none).
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(ad-bounties): add the admin moderation service`
  - _Requirements: 7.6, 8.3, 8.4, 8.5, 8.7_

- [x] 14. Router wiring and guards
  - Files: modify `ABD/server/ads-router.ts`, `ABD/server/votes-router.ts`, `ABD/server/admin-router.ts` (stubs from platform, exporting `adsRouter`, `votesRouter`, `adminRouter`; keep those names), `src/server/api/routes.test.ts` (remove the eleven Doodle Requests routes from its `unbuilt` list, platform task 13); test `ABD/server/routers.db.test.ts` (planned). Never edit `src/server/api/root.ts`.
  - Consumes: services (tasks 9, 11, 12, 13), schemas (task 6), `callerAs`, `limits`, `linkedProcedure`, `adminProcedure`, `publicProcedure`
  - Produces: the eleven routes of requirement 10.1 with those levels and limit classes: `ads.list(listAdsInput) -> BillboardResult`, `ads.submit(submitAdInput) -> SubmitAdResult`, `ads.report(reportAdInput) -> { ok: true }`, `votes.duel(duelInput) -> Duel`, `votes.cast(castVoteInput) -> { ok: true }`, `admin.seedCampaign(seedCampaignInput) -> { id: string }`, `admin.advanceCampaign(advanceCampaignInput) -> { status: CampaignStatus }`, `admin.approveAd`, `admin.rejectAd`, `admin.hideAd` (`adminAdInput`) `-> { ok: true }`, `admin.reviewReports() -> ReportedAd[]`. Every body passes `ctx.session.id` (never input) to the service.
  - Step 1: write failing db tests with `callerAs`: `it("ads.list works with a null session")` (2.1), `it("ads.submit, ads.report, votes.duel and votes.cast as a guest are FORBIDDEN 'Link your account to do this' and run no body")` (3.8, 8.6, 10.2), `it("every non-public route with no session is UNAUTHORIZED")`, `it("every admin route as a linked non-admin is NOT_FOUND")` (8.10), `it("the 6th ads.submit in an hour is TOO_MANY_REQUESTS and stores nothing")` (10.3), `it("the 31st votes.cast in a minute is TOO_MANY_REQUESTS")`, `it("ads.list and votes.duel share one read bucket")` (10.1), `it("an input with a playerId, elo or moderationState key is rejected")` (3.9, 10.4), `it("a submit stores the session player id, not an input one")`, `it("ads, votes and admin routers together expose exactly the eleven routes and no claim, reward-claim or spend route")` (9.2, 9.3; compare `Object.keys(appRouter._def.procedures)` filtered by those three prefixes)
  - Step 2: run `bun run test --project=db ABD/server/routers.db.test.ts` (full path); expected FAIL with `NOT_IMPLEMENTED`
  - Step 3: replace the stub bodies. Keep each route's existing procedure level and `.use(limits.<class>)` line; change only `.input(...)` and the body. Add no second router and no route. `admin.advanceCampaign` passes `input.expectedStatus` through. Remove the Doodle Requests paths from `unbuilt` in `src/server/api/routes.test.ts`.
  - Step 4: run the same command, `make test-unit` (includes `routes.test.ts`) and `make typecheck`; expected PASS
  - Step 5: commit `feat(ad-bounties): replace the stub routes with real bodies`
  - _Requirements: 1.3, 2.1, 3.1, 3.8, 3.9, 4.1, 5.1, 8.6, 8.10, 9.2, 9.3, 10.1, 10.2, 10.3, 10.4_

- [x] 15. Required demo seed script
  - Files: create `scripts/seed-campaign.ts` (planned), `scripts/seed-campaign.test.ts` (planned), `scripts/seed-campaign.db.test.ts` (planned)
  - Consumes: `makeFakeDrawing` from `~/features/canvas-engine`, tables `players` and `campaigns` (each with platform's `isSeed` column), `adEntries`, `Db`, `unseed` (all platform task 18)
  - Produces: `assertSeedAllowed(environment: { nodeEnv: string | undefined; vercelEnv: string | undefined }): void` (throws when `nodeEnv` is `production` or `vercelEnv` is `production` or `preview`, the same rule as platform `assertNotProductionEnv` in `scripts/unseed.ts`, task 18); `seedDemoCampaign(db: Db, now: Date): Promise<{ campaignId: string; created: boolean }>`; `SEED_BRAND = "Gloomy Gum"` (a fictional brand). Runs as `bun scripts/seed-campaign.ts` through an `import.meta.main` guard that calls `assertSeedAllowed` first. It writes `players.is_seed = true` for 6 fixed-uuid demo players with fixed handles, one `voting` Request with `campaigns.is_seed = true` (so platform `unseed` removes it, 1.13) (draw ended an hour before `now`, voting ends 48 hours after `now`; slots 3; a fictional https link and a catalogue cosmetic as the reward), and 6 `approved` drawings at Elo 1000 with `makeFakeDrawing(1..6)`. It inserts drawings directly (no `earnPoints`, no `submitAd`) and writes no ledger rows. It is the only code that writes `is_seed`, and no file under `src/` reads it (1.14).
  - Step 1: write failing unit tests in `scripts/seed-campaign.test.ts`: `it("assertSeedAllowed throws for production NODE_ENV and for VERCEL_ENV production or preview, and passes for development and test")` (1.15), `it("no file under src/ mentions isSeed or is_seed except schema.ts and tests")` (1.14; walk `src/` with `node:fs`, platform's task 18 has the same scan, this one pins this spec's side)
  - Step 2: write failing db tests in `scripts/seed-campaign.db.test.ts`: `it("creates one voting campaign with 6 approved ads by 6 is_seed players")` (1.12, 1.13), `it("running twice leaves exactly one seeded campaign and 6 seeded ads")` (1.15), `it("after platform unseed, no seeded campaign is left, and running again restores one campaign with 6 ads")` (call `unseed(db)` from `scripts/unseed.ts`; 1.13), `it("the seeded campaign is listed by listBillboard with status voting and no ad is leaked")`, `it("the seeded ads are all eligible for votes.duel for a different linked player")`, `it("seeding writes no points_ledger row")`
  - Step 3: run `bun run test:unit scripts/seed-campaign.test.ts` and `bun run test --project=db scripts/seed-campaign.db.test.ts`; expected FAIL with "Cannot find module"
  - Step 4: implement. Find the Request by `brand = SEED_BRAND` (a script may filter on `is_seed` too; 1.14 binds app code only); create it with `is_seed = true` if absent; then insert the 6 players `on conflict do nothing` and the 6 drawings `on conflict (campaign_id, player_id) do nothing`, all in one transaction, so a re-run converges to the same state even after `unseed`. Fixed player uuids are constants in the file. Read env through `{ env }` from `~/shared/config/env`.
  - Step 5: run both commands, `make anti-slop`, `make knip` (`scripts/*.{ts,mjs}` is already a knip entry); expected PASS
  - Step 6: commit `feat(ad-bounties): add the demo campaign seed script`
  - _Requirements: 1.12, 1.13, 1.14, 1.15_

- [x] 16. Final gates
  - Files: none (fix only what a gate reports, inside this plan's files)
  - Consumes: everything above
  - Step 1: run `make test-unit`; expected all Doodle Requests unit tests PASS
  - Step 2: run `bun run test --project=db` on the six db files (`preconditions`, `campaigns`, `ads`, `votes`, `admin`, `routers`) and `scripts/seed-campaign.db.test.ts`; expected PASS
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`, `make policy`; expected exit 0 each
  - Step 4: run `make knip`; expected no unused file among this plan's files. Unused-export hits on `ABD/index.ts` are expected until the frontend plan imports it: record them in the commit body.
  - Step 5: run `git grep -n "console\." ABD` and `git grep -n "isSeed\|is_seed" src -- ':!src/server/db/schema.ts' ':!*.test.ts'`; expected no output from either. Run `git status --short` and confirm only paths from this plan changed.
  - Step 6: if a gate forced a change, commit `fix(ad-bounties): satisfy backend gates` with the exact changed paths; otherwise no commit.
  - _Requirements: 1.14, 10.1_

- [ ] 17. Request description, requester name and Request-worded messages
  - Files: modify `src/server/db/schema.ts` and the migration made by `make db-generate` (platform-owned file, changed here under platform requirement 6.8 and this spec's requirement 11.1), `ABD/schemas/ad-bounties.ts`, `ABD/types.ts`, `ABD/server/campaigns.ts`, `ABD/server/ads.ts`, `ABD/server/votes.ts`, `scripts/seed-campaign.ts`, their tests; create `ABD/lib/request-fields.ts` (planned) and `ABD/lib/request-fields.test.ts` (planned)
  - Consumes: the built tasks 6, 9, 11, 12 and 15
  - Produces: in `campaigns`, `brand` becomes `requester_name` (nullable), `brief` becomes `description` (text, not null) and `link` becomes nullable; a check that `link` is null when `requester_name` is null. `REQUEST_DESCRIPTION_MAX_CHARS = 140` in `schemas/ad-bounties.ts`. `parseDescription(input: string): { ok: true; value: string } | { ok: false; reason: "empty" | "too_long" | "control_characters" | "multiline" }` in `lib/request-fields.ts`. `seedCampaignInput` becomes `{ description, requesterName?, link?, rewardCosmeticId, startsAt, endsAt, votingEndsAt, slots }` (the picture field arrives in task 18). `BillboardCampaign` and `BillboardAd` carry `description`, `requesterName: string | null` and `link: string | null` instead of `brand`, `brief` and `link`; `Duel` carries `description` and `requesterName` instead of `brand` and `brief`. The two player-facing messages become `This Request is not accepting drawings` and `You already drew this Request`. The demo seed constant `SEED_BRAND` becomes `SEED_REQUESTER = "Gloomy Gum"` and the seeded Request gets a description of at most 140 characters.
  - Step 1: write failing tests: `it("parseDescription accepts exactly REQUEST_DESCRIPTION_MAX_CHARS code points and rejects one more")` (12.1), `it("parseDescription trims, rejects empty, newline and control characters")` (12.1), `it("seedCampaign rejects an empty description, a description over the limit, a link without a requester name and a non-https link: BAD_REQUEST and no row")` (1.4), `it("seedCampaign stores a Request with no requester name and no link")` (1.3), `it("listBillboard returns description, requesterName and link and never brand or brief")` (2.2, 2.4; exact keys), `it("getDuel returns description and requesterName")` (4.2), `it("the not-accepting and already-entered messages use the Request wording")` (3.4, 3.6), `it("the seeded Request has a description within the limit")` (1.12)
  - Step 2: run `bun run test:unit ABD/lib/request-fields.test.ts` and `bun run test --project=db ABD/server`; expected FAIL
  - Step 3: change the schema and run `make db-generate`; implement `parseDescription` with `Array.from(value).length` for the code-point count; change the types, services, seed script and every test that names `brand` or `brief`. Renders are text only (12.2), so no service builds markup.
  - Step 4: run the same commands, `make typecheck`, `make db-check` and `make anti-slop`; expected PASS
  - Step 5: commit `feat(ad-bounties): add Request description and requester name`
  - _Requirements: 1.3, 1.4, 1.12, 2.2, 2.4, 3.4, 3.6, 4.2, 11.1, 12.1, 12.2_

- [ ] 17.1 Property test: description parsing is total and bounded (P11)
  - Files: modify `ABD/lib/request-fields.test.ts`
  - Step 1: write the property with `fast-check`: for any string including emoji, combining marks, tabs and newlines, `parseDescription` either returns a trimmed single-line value of 1 to `REQUEST_DESCRIPTION_MAX_CHARS` code points with no control characters, or an error; a generated string of exactly the limit passes and one code point more fails
  - Step 2: run `bun run test:unit ABD/lib/request-fields.test.ts`; expected PASS
  - _Requirements: 12.1_

- [ ] 18. Optional reference picture
  - Files: create `ABD/lib/image-sniff.ts` (planned), `ABD/lib/image-sniff.test.ts` (planned), `src/app/api/requests/[id]/reference/route.ts` (planned), `src/app/api/requests/[id]/reference/route.test.ts` (planned); modify `src/server/db/schema.ts` and the migration (table `campaign_images`), `ABD/schemas/ad-bounties.ts`, `ABD/server/moderation.ts`, `ABD/server/campaigns.ts`, `ABD/server/ads.ts`, `ABD/server/votes.ts`, `ABD/types.ts`, `ABD/index.ts` (pure exports only), their tests
  - Consumes: task 17, `moderateAd`'s injected `deps` pattern from task 7, the app's route helpers `parseJsonBody` and `readRawBody` where a body is read, `{ env }` from `~/shared/config/env`
  - Produces: constants `REFERENCE_ALT_MAX_CHARS = 140`, `REFERENCE_IMAGE_MAX_BYTES = 262_144`, `REFERENCE_IMAGE_MAX_SIDE_PX = 1024`; `sniffImage(bytes: Uint8Array): { type: "image/png" | "image/jpeg" | "image/webp"; width: number; height: number } | null` (magic bytes and header size, no dependency); `moderateImage(image: { bytes: Uint8Array; contentType: string }, deps: { moderate(image): Promise<{ flagged: boolean }> }): Promise<"clean" | "flagged">`, which throws on a failed or timed-out call; `seedCampaignInput` gains `referenceImage?: { dataBase64: string; altText: string }`; table `campaign_images (campaign_id pk fk on delete cascade, content_type, bytes bytea check size, alt_text not null, created_at)`; `seedCampaign` runs `parseDescription`, decode, `sniffImage`, limits, `moderateImage`, then one transaction for both inserts; `BillboardCampaign` and `Duel` gain `referenceImage: { url: string; alt: string } | null` and never the bytes or content type; the `GET /api/requests/[id]/reference` route.
  - Step 1: write failing unit tests: `it("sniffImage reads PNG, JPEG and WebP from their bytes and returns null for GIF, SVG, HTML, an empty array and a truncated header")` (12.4), `it("sniffImage ignores any claimed type")` (12.4), `it("the route answers the stored content type with nosniff and a cache header")` (12.8). Write failing db tests: `it("seedCampaign with a PNG stores one campaign_images row and listBillboard returns { url, alt }")` (12.3, 12.9), `it("seedCampaign rejects an SVG, a GIF, an oversize file, a side over the limit and a missing alt text: BAD_REQUEST and no row")` (12.5), `it("a flagged picture is BAD_REQUEST 'That picture was flagged by moderation' and nothing is stored")` (12.6), `it("a failed moderation call is INTERNAL_SERVER_ERROR and nothing is stored")` (12.7), `it("only the image is sent to the moderation service")` (8.9), `it("a Request with no picture lists referenceImage null and the route answers 404")` (12.8, 12.10), `it("the route answers 404 for a draft Request")` (12.8), `it("list queries never select the bytes column")` (11.6), `it("ads.submit input rejects a referenceImage key")` (12.11)
  - Step 2: run `bun run test:unit ABD/lib/image-sniff.test.ts src/app/api/requests` and `bun run test --project=db ABD/server`; expected FAIL
  - Step 3: implement. `sniffImage` reads the PNG IHDR, the JPEG start-of-frame marker and the WebP VP8, VP8L and VP8X headers. The route loads only the picture columns of a Request whose status is not `draft`, and sets `Content-Type`, `X-Content-Type-Options: nosniff` and `Cache-Control: public, max-age=86400`. Add no dependency; if one proves necessary, give its rationale in the pull request description (AGENTS.md).
  - Step 4: run the same commands, `make typecheck`, `make db-check`, `make anti-slop` and `make knip`; expected PASS
  - Step 5: commit `feat(ad-bounties): add the optional Request reference picture`
  - _Requirements: 8.9, 11.6, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10, 12.11_

- [ ] 18.1 Property tests: image sniffing and rejected Requests (P12, P13)
  - Files: modify `ABD/lib/image-sniff.test.ts`, `ABD/server/campaigns.db.test.ts`
  - Step 1: write P12 with `fast-check`: for any bytes, `sniffImage` returns a type only on matching magic bytes and a size within the limit, and for generated valid PNG, JPEG and WebP headers the result does not depend on the claimed type. Write P13 (db, `numRuns` 25): for any seed input with one invalid field or a moderation stub that flags or throws, `seedCampaign` rejects and the `campaigns` and `campaign_images` row counts do not change
  - Step 2: run `bun run test:unit ABD/lib/image-sniff.test.ts` and `bun run test --project=db ABD/server/campaigns.db.test.ts`; expected PASS
  - _Requirements: 1.4, 12.4, 12.5, 12.6, 12.7_

- [ ] 19. Admin request form route input
  - Files: modify `ABD/server/admin-router.ts`, `ABD/server/routers.db.test.ts`
  - Consumes: tasks 17 and 18; the admin-console spec's request form (Requirement 5)
  - Produces: `admin.seedCampaign` takes `seedCampaignInput` with the picture as a base64 string, keeps level `admin` and class `write`, and answers `BAD_REQUEST` with the zod issue path for each invalid field so the form can mark it
  - Step 1: write failing db tests with `callerAs`: `it("admin.seedCampaign creates a draft Request with a description and a picture for an admin")`, `it("a linked non-admin gets NOT_FOUND and nothing is stored")` (8.10), `it("the issue path names the invalid field")`
  - Step 2: run `bun run test --project=db ABD/server/routers.db.test.ts`; expected FAIL, then PASS after wiring
  - Step 3: run `make typecheck` and `make anti-slop`; expected PASS
  - Step 4: commit `feat(ad-bounties): accept the request form input in admin.seedCampaign`
  - _Requirements: 1.3, 1.4, 8.10, 12.4, 12.5_

- [ ] 20. Final gates for tasks 17 to 19
  - Files: none (fix only what a gate reports, inside this plan's files)
  - Step 1: run `make test-unit`, then `bun run test --project=db` on the six ad-bounties db files and `scripts/seed-campaign.db.test.ts`; expected PASS
  - Step 2: run `make typecheck`, `make lint`, `make anti-slop`, `make policy`, `make db-check` and `make knip`; expected exit 0 each
  - Step 3: run `git grep -n "brief\b\|\bbrand\b" ABD scripts/seed-campaign.ts`; expected no output outside comments naming the commercial purpose
  - Step 4: if a gate forced a change, commit `fix(ad-bounties): satisfy Request field gates` with the exact changed paths; otherwise no commit
  - _Requirements: 1.14, 12.1_
