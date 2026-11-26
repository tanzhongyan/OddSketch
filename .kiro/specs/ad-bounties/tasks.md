# Implementation Plan: Ad Bounties and Billboard

**Goal:** Build pillar 3 on the platform floor: campaign lifecycle, ad submission, blind Elo duels, the public billboard and the admin routes that feed them.

**Architecture:** Pure rule files (Elo, lifecycle, ranking, pairing) are written test-first and tested without a database. Thin server services run them inside Drizzle transactions. The platform's `ads`, `votes` and `admin` router stubs are replaced by calls to those services, keeping their auth level and limit class. Moderation and prizes are placeholders behind one seam (T14).

**Tech Stack:** TypeScript strict, tRPC 11, Drizzle, zod, Vitest, `fast-check`, canvas-engine's `drawingSchema`.

**Spec:** `.kiro/specs/ad-bounties/requirements.md` and `design.md`. The plan argues from the spec, so executors read both.

Paths marked (planned) do not exist yet. Platform and canvas-engine are built first (TRACKER T11), so tasks 2 to 14 assume `callerAs` (`src/server/api/test-session.ts`), `linkedProcedure`, `limits` (`src/server/api/limits.ts`), `earnPoints` (`src/features/points/server/ledger.ts`) and `drawingSchema` (`~/features/canvas-engine`) exist as the platform and canvas-engine designs define them. If one is missing, stop and report; do not recreate it here.

## Global Constraints

- Auth levels and limit classes exactly as in requirement 10.1; limits are `adSubmit` 5 per hour, `vote` 30 per minute, `read` 120 per minute shared, `write` 30 per minute (T4).
- Elo: start 1000, K = 32, integer ratings, loser loses exactly the winner's gain, no clamp (6.1, 6.2, 6.5).
- Saved ads store final strokes only, validated by canvas-engine `drawingSchema` plus at least one stroke and a last point time of at most 35 000 ms (3.3, 3.7).
- Votes are unique on `(voter_id, ad_low_id, ad_high_id)` with `ad_low_id < ad_high_id` (T6).
- Blind duels: no artist, Elo, count or player id in `votes.duel`, `votes.cast` or `ads.list` for non-pinned data (2.5, 4.7, 5.7).
- Points go through `earnPoints` only: `ad_approved` 50, `ad_pinned` 500, ref key = ad id.
- No moderation service call, no prize claim, no new environment variable (8.9, 9.2).
- Voter and artist ids come from the verified session, never from input (3.9).
- Tests: `*.test.ts` has no database; `*.db.test.ts` runs on compose Postgres (`.kiro/steering/testing.md`).
- Commits: Conventional Commits, no AI trailers; stage explicit paths only; run `make verify` before the last task's commit.

## Review Focus

Failure modes the spec implies that are most likely to bite, each pinned by a test in the owning task:

1. A player votes on a pair containing their own ad (task 11, test `rejects a pair with the voter's own ad`).
2. Two taps on the same duel at once double-count the Elo change (task 11, P8).
3. A campaign whose status is still `live` but whose draw end just passed still accepts a drawing (task 10, test `refuses a drawing after the draw end even if status is live`).
4. A cron run or admin click done twice pays 500 points twice, or pins twice (task 9, P9).
5. A hidden, unpinned or draft-campaign ad shows up in the public `ads.list` (task 10, P10).

## Tasks

- [ ] 1. Test tooling check
  - Files: modify `package.json`, `bun.lock`, `docs/dependencies.md` only if needed
  - Consumes: nothing
  - Produces: `fast-check` and `callerAs` available to tests
  - Step 1: check `package.json` for `fast-check` and `src/server/api/test-session.ts` for `callerAs`; if both exist, do nothing else and tick the task
  - Step 2: if `fast-check` is missing, follow platform task 1 steps 2 and 3 (add it, one ledger row, `make policy` PASS); if `callerAs` is missing, stop and report (platform not built)
  - _Requirements: Constraints_

- [ ] 2. Platform schema gaps
  - Files: modify `src/server/db/schema.ts`; generate `drizzle/NNNN_ad_bounties.sql` (planned); test `src/features/ad-bounties/server/schema.db.test.ts` (planned)
  - Consumes: platform tables `campaigns`, `ad_entries`, `votes`, `players` (requirement 11)
  - Produces: columns and constraints of requirement 11 that the platform did not already add: `campaigns.status` (the five values of 1.1, default `draft`), `campaigns.voting_ends_at`, `ad_entries.pin_rank` (nullable integer), unique `(campaign_id, player_id)` on `ad_entries`, table `ad_reports (ad_id, reporter_id, created_at)` unique `(ad_id, reporter_id)` with RLS enabled and no policy; and `runRetention` (platform 8.1) counting votes from `voting_ends_at`
  - Step 1: write failing db tests: inserting a second `ad_entries` row for the same campaign and player fails with code `23505`; inserting a campaign with status `"bogus"` fails; two `ad_reports` rows for the same ad and reporter fail with `23505`; `ad_reports` has `relrowsecurity` true and no `pg_policies` rows
  - Step 2: run `make test`; expected FAIL on the missing columns or table (skip any assertion the platform already satisfies)
  - Step 3: add only the missing parts to `src/server/db/schema.ts` in the existing style (`.enableRLS()` on the new table); run `make db-generate` and `make db-migrate`
  - Step 4: if `src/server/retention.ts` keys vote deletion on `campaigns.ends_at`, change it to `voting_ends_at` and update its db test to a campaign whose draw end is 40 days ago but whose voting end is yesterday (votes kept)
  - Step 5: run `make test` and `make db-check`; expected PASS
  - _Requirements: 3.6, 8.6, 11.1, 11.2, 11.3, 11.4, 11.5_

- [ ] 3. Elo
  - Files: create `src/features/ad-bounties/lib/elo.ts` (planned); test `src/features/ad-bounties/lib/elo.test.ts` (planned)
  - Consumes: nothing
  - Produces: `K = 32`, `START_ELO = 1000`, `expectedScore(own: number, other: number): number`, `applyVote(winner: number, loser: number): { winner: number; loser: number }`
  - Step 1: write failing tests `applyVote moves equal ratings by 16` (`applyVote(1000, 1000)` equals `{ winner: 1016, loser: 984 }`), `an upset gains more than an expected win` (`applyVote(800, 1200).winner - 800 > applyVote(1200, 800).winner - 1200`), `expectedScore of equal ratings is 0.5`
  - Step 2: run `make test-unit`; expected FAIL with "applyVote is not defined"
  - Step 3: implement both functions; the winner's gain is `Math.round(K * (1 - expectedScore(winner, loser)))` and the loser loses the same integer
  - Step 4: run `make test-unit`; expected PASS
  - _Requirements: 6.1, 6.2_

- [ ] 3.1 Property test: Elo conserves the total and stays sane (P1)
  - For any ratings in 1 to 4000, the sum is unchanged, outputs are integers and the winner's gain is 0 to 32; for any sequence of up to 500 votes among 2 to 12 ads from 1000, ratings are finite integers, the sum is `1000 * n`, and each is within `32 * votesInvolved` of 1000; as a property-based test in `src/features/ad-bounties/lib/elo.test.ts`
  - _Validates: 6.2, 6.3, 6.4_

- [ ] 3.2 Property test: upset gain is monotonic (P2)
  - For any `a <= b`, `gain(a beats b) >= gain(b beats a)`, as a property-based test in `src/features/ad-bounties/lib/elo.test.ts`
  - _Validates: 6.3_

- [ ] 4. Lifecycle rules
  - Files: create `src/features/ad-bounties/lib/lifecycle.ts` (planned); test `src/features/ad-bounties/lib/lifecycle.test.ts` (planned)
  - Consumes: nothing
  - Produces: `CampaignStatus`, `STATUS_ORDER`, `canAdvance(from, to): boolean`, `nextCampaignStatus(c: { status; endsAt: Date; votingEndsAt: Date }, now: Date): CampaignStatus | null`
  - Step 1: write failing tests `live moves to voting at the draw end` (null one millisecond before `endsAt`, `"voting"` at `endsAt`), `voting moves to closed at the voting end`, `draft never advances on its own` (null at any time), `pinned never advances`, `canAdvance rejects a skip` (`canAdvance("live", "closed")` is false)
  - Step 2: run `make test-unit`; expected FAIL with "canAdvance is not defined"
  - Step 3: implement both functions over `STATUS_ORDER`; `nextCampaignStatus` returns `"closed"` from `voting` and the caller runs the pin step in the same transaction (task 9)
  - Step 4: run `make test-unit`; expected PASS
  - _Requirements: 1.1, 1.2, 1.5, 1.6, 1.7_

- [ ] 4.1 Property test: lifecycle moves forward one step (P7)
  - For any two statuses `canAdvance` is true exactly for the next one; for any dates and `now`, `nextCampaignStatus` is null for `draft` and `pinned`, never skips a status and is null before the relevant end, as a property-based test in `src/features/ad-bounties/lib/lifecycle.test.ts`
  - _Validates: 1.2, 1.5, 1.6, 1.7_

- [ ] 5. Ranking and pinning order
  - Files: create `src/features/ad-bounties/lib/ranking.ts` (planned); test `src/features/ad-bounties/lib/ranking.test.ts` (planned)
  - Consumes: nothing
  - Produces: `RankableAd`, `rankAds<T extends RankableAd>(ads: readonly T[]): T[]`, `pickPinned<T extends RankableAd>(ads: readonly T[], slots: number): T[]`
  - Step 1: write failing tests `ties on Elo rank the earlier submission first`, `ties on Elo and time rank the lower id first`, `pickPinned returns all ads when there are fewer than slots`, `rankAds does not mutate its input`
  - Step 2: run `make test-unit`; expected FAIL with "rankAds is not defined"
  - Step 3: implement with a copied array and one comparator (Elo desc, `createdAt` asc, `id` asc)
  - Step 4: run `make test-unit`; expected PASS
  - _Requirements: 6.6, 7.1, 7.2_

- [ ] 5.1 Property test: ranking is total and repeatable (P3)
  - For any ads with many Elo ties and any permutation, `rankAds` gives the same sequence, does not mutate, and is sorted by the three keys, as a property-based test in `src/features/ad-bounties/lib/ranking.test.ts`
  - _Validates: 6.6_

- [ ] 5.2 Property test: pinning takes the top slots (P4)
  - For any ads and `slots` 1 to 12, `pickPinned` returns `min(slots, n)` distinct ads, each ranked at or above every ad not returned, as a property-based test in `src/features/ad-bounties/lib/ranking.test.ts`
  - _Validates: 7.1_

- [ ] 6. Pair selection
  - Files: create `src/features/ad-bounties/lib/pairing.ts` (planned); test `src/features/ad-bounties/lib/pairing.test.ts` (planned)
  - Consumes: nothing
  - Produces: `canonicalPair(a, b): { low: string; high: string }`, `pairKey(a, b): string` (`${low}:${high}`), `pickDuel(input): { left: string; right: string } | null` with the input type in design.md "Interfaces"
  - Step 1: write failing tests `pickDuel never returns the voter's own ad` (pool of 3 where the voter owns one: the other two are paired), `returns null when every pair is voted`, `returns null with fewer than two eligible ads`, `prefers the ad with the fewest votes`, `returns a skipped pair only when nothing else is eligible`
  - Step 2: run `make test-unit`; expected FAIL with "pickDuel is not defined"
  - Step 3: implement: filter to ads not owned by the voter, choose the least-voted (random among ties via `random()`), pair with the closest-rated remaining ad whose key is not in `voted`, avoiding `skip` first; left and right order by `random()`
  - Step 4: run `make test-unit`; expected PASS
  - _Requirements: 4.4, 4.5, 4.8, 4.9_

- [ ] 6.1 Property test: duels respect eligibility (P5)
  - For any pool, voter, voted and skip sets, `pickDuel` returns null or two different ads not owned by the voter whose key is not in `voted`, and a skipped pair only when all eligible pairs are skipped, as a property-based test in `src/features/ad-bounties/lib/pairing.test.ts`
  - _Validates: 4.4, 4.5, 4.8_

- [ ] 6.2 Property test: pair keys are order-free (P6)
  - For any two different ids, `canonicalPair(a, b)` equals `canonicalPair(b, a)`, `low < high`, and `pairKey` matches in both orders, as a property-based test in `src/features/ad-bounties/lib/pairing.test.ts`
  - _Validates: 5.2, 5.3_

- [ ] 7. Input schemas
  - Files: create `src/features/ad-bounties/schemas/ad-bounties.ts` (planned); test `src/features/ad-bounties/schemas/ad-bounties.test.ts` (planned)
  - Consumes: `drawingSchema` from `~/features/canvas-engine`
  - Produces: `MAX_AD_DURATION_MS = 35_000`, `MAX_SLOTS = 12`, `seedCampaignInput`, `submitAdInput`, `duelInput`, `castVoteInput`, `reportAdInput`, `adIdInput`, `advanceCampaignInput`, all `z.strictObject`
  - Step 1: write failing tests: `submitAdInput rejects an empty drawing`; `rejects a last point time of 35001` and `accepts 35000`; `rejects an unknown field such as playerId or elo` (3.9); `seedCampaignInput rejects an http link, a javascript: link and a relative link`; `rejects slots 0 and 13, accepts 1 and 12`; `rejects votingEndsAt not after endsAt`; `castVoteInput rejects winnerId equal to loserId`; `duelInput accepts at most 20 skip keys`
  - Step 2: run `make test-unit`; expected FAIL with "submitAdInput is not defined"
  - Step 3: implement with `z.uuid()` ids; `submitAdInput.strokes` is `drawingSchema` plus `.min(1)` and a refine on the last point's `t`; link is `new URL` with protocol `https:`
  - Step 4: run `make test-unit`; expected PASS
  - _Requirements: 1.4, 3.3, 3.7, 3.9, 4.8, 5.4, 10.4_

- [ ] 8. Moderation seam
  - Files: create `src/features/ad-bounties/server/moderation.ts` (planned); test `src/features/ad-bounties/server/moderation.test.ts` (planned)
  - Consumes: nothing
  - Produces: `ModerationVerdict`, `moderateAd(entry): Promise<ModerationVerdict>`, `REPORT_AUTO_HIDE_THRESHOLD = 3`
  - Step 1: write failing tests `moderateAd returns pending for any entry` and `the module imports no network client` (reads the file text and asserts it contains no `fetch(` and no `openai`)
  - Step 2: run `make test-unit`; expected FAIL with "moderateAd is not defined"
  - Step 3: implement the placeholder with a comment `shortcut: placeholder until T14 is decided; replace the body only, keep the signature`
  - Step 4: run `make test-unit`; expected PASS
  - _Requirements: 8.1, 8.2, 8.8, 8.9_

- [ ] 9. Campaign service and cron route
  - Files: create `src/features/ad-bounties/server/campaigns.ts`, `src/features/ad-bounties/server/campaigns.db.test.ts`, `src/app/api/cron/campaigns/route.ts`, `src/app/api/cron/campaigns/route.test.ts` (all planned)
  - Consumes: `nextCampaignStatus`, `canAdvance` (task 4), `pickPinned` (task 5), `seedCampaignInput` (task 7), `earnPoints`, the schema from task 2, `cronAuthorized` and `unauthorized` from `src/server/cron.ts`
  - Produces: `seedCampaign(db, input): Promise<{ id: string }>`, `advanceCampaign(db, campaignId, now): Promise<CampaignStatus>`, `runCampaignTransitions(db, now): Promise<{ advanced: number; failures: { id: string; message: string }[] }>`, `pinCampaign(tx, campaignId): Promise<void>`
  - Step 1: write failing db tests: `seedCampaign creates a draft`; `advanceCampaign publishes a draft, then goes live to voting to pinned in order and rejects a fifth call with CONFLICT`; `runCampaignTransitions never publishes a draft`; `closing pins the top slots by Elo among approved, not hidden ads and ranks them 1..n`; `closing awards 500 points per pinned artist with reason ad_pinned`; `closing with no ads ends pinned with nothing pinned`; `a failure while pinning leaves the campaign in voting with no pins and no points` (force the failure by stubbing `earnPoints` to throw once)
  - Step 2: write failing route tests: `GET without the cron secret answers 401`; `GET with it answers 200 and the advanced count`; `one failing campaign still lets the others advance and answers 500 with the failure listed`
  - Step 3: run `make test`; expected FAIL with "seedCampaign is not defined"
  - Step 4: implement the four functions: each transition in its own transaction; `closed` and `pinned` happen in one transaction (`pinCampaign` inside it); read the campaign `for update` first so concurrent callers serialise and the second sees the new status
  - Step 5: implement the route `GET`, guarded by `cronAuthorized`, answering 500 when any failure exists (mirrors platform 8.5)
  - Step 6: run `make test`; expected PASS
  - _Requirements: 1.2, 1.3, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 7.1, 7.2, 7.3, 7.4, 7.5_

- [ ] 9.1 Property test: pinning pays once (P9)
  - For any campaign with random approved ads and slots, running `runCampaignTransitions` or `pinCampaign` n times (1 to 4) leaves `min(slots, ads)` pinned ads and one `ad_pinned` ledger row per pinned artist, with runs after the first changing nothing, as a property-based test in `src/features/ad-bounties/server/campaigns.db.test.ts`
  - _Validates: 1.10, 7.3, 7.4_

- [ ] 10. Ads service: billboard, submit, report
  - Files: create `src/features/ad-bounties/server/ads.ts`, `src/features/ad-bounties/server/ads.db.test.ts` (planned)
  - Consumes: `submitAdInput`, `moderateAd`, schema from task 2, `callerAs`
  - Produces: `listBillboard(db, campaignId?): Promise<{ campaigns: BillboardCampaign[]; ads: BillboardAd[] }>`, `submitAd(db, playerId, input, now): Promise<{ adId: string; moderationState: ModerationVerdict }>`, `reportAd(db, reporterId, adId): Promise<void>`; types exported from `src/features/ad-bounties/index.ts` (planned)
  - Step 1: write failing db tests for `submitAd`: `stores one entry with Elo 1000, not pinned, state pending`; `refuses a drawing after the draw end even if status is live` (`FORBIDDEN`, message `This campaign is not accepting drawings`, nothing stored); `refuses before the draw start`; `refuses a campaign in voting`; `NOT_FOUND for an unknown campaign`; `a second entry by the same player is CONFLICT`; `two simultaneous submissions store one row`; `the stored row ignores any client Elo or player id`
  - Step 2: write failing db tests for `listBillboard`: `returns pinned ads in rank order with brand, link, handle and character`; `returns live and voting campaigns, never draft`; `an empty billboard returns empty lists`; `a deleted artist shows "Unknown ghost"`; `the exact key set of an ad is {id, rank, strokes, brand, link, prize, artistHandle, artistCharacter, campaignId}` (assert with `Object.keys`)
  - Step 3: write failing db tests for `reportAd`: `a second report by the same player changes nothing`; `reporting an ad that is draft, rejected or hidden is NOT_FOUND`; `reaching REPORT_AUTO_HIDE_THRESHOLD distinct reporters hides the ad`
  - Step 4: run `make test`; expected FAIL with "submitAd is not defined"
  - Step 5: implement; select lists are explicit column lists, never `select *`; the player id comes from the argument; time checks use the injected `now`
  - Step 6: run `make test`; expected PASS
  - _Requirements: 2.1 to 2.10, 3.1 to 3.10, 8.6, 8.8_

- [ ] 10.1 Property test: public billboard never leaks (P10)
  - For any mix of campaigns, ads, states and votes, `listBillboard` returns only keys from the allowed set and never a hidden, unpinned or draft-campaign ad, as a property-based test in `src/features/ad-bounties/server/ads.db.test.ts`
  - _Validates: 2.4, 2.5_

- [ ] 11. Votes service: duel and cast
  - Files: create `src/features/ad-bounties/server/votes.ts`, `src/features/ad-bounties/server/votes.db.test.ts` (planned)
  - Consumes: `pickDuel`, `pairKey`, `canonicalPair` (task 6), `applyVote` (task 3), schema from task 2
  - Produces: `getDuel(db, voterId, input): Promise<{ done: true } | { done: false; left: DuelAd; right: DuelAd; brand: string; brief: string }>` with `DuelAd = { adId: string; strokes: Drawing }`, `castVote(db, voterId, input): Promise<{ ok: true }>`
  - Step 1: write failing db tests: `getDuel returns two approved ads and no artist, Elo or count`; `done when no pair remains`; `FORBIDDEN "Voting is not open" outside voting`; `never offers the voter's own ad`; `never offers a pair already voted, in either order`; `castVote stores the canonical pair and updates both ratings by applyVote`; `rejects a pair with the voter's own ad` (BAD_REQUEST, no Elo change); `rejects winner equal to loser`; `rejects an unapproved or hidden ad`; `rejects when voting is not open`; `a repeated vote on the same pair is CONFLICT with no Elo change`; `returns only { ok: true }`; `a failed analytics capture does not fail the vote`
  - Step 2: run `make test`; expected FAIL with "getDuel is not defined"
  - Step 3: implement `castVote` in one transaction: insert the vote first (unique violation `23505` maps to `CONFLICT`), then lock the two ads `for update` ordered by id, then update both Elo values; capture analytics `vote` with the campaign id after the commit
  - Step 4: run `make test`; expected PASS
  - _Requirements: 4.1 to 4.9, 5.1 to 5.9_

- [ ] 11.1 Property test: duplicate votes change Elo once (P8)
  - For any pair and n = 1 to 8 simultaneous `castVote` calls by one voter on that pair, exactly one vote row exists, one call succeeds, the rest are `CONFLICT`, and the ratings equal `applyVote` applied once, as a property-based test in `src/features/ad-bounties/server/votes.db.test.ts`
  - _Validates: 5.2, 5.3, 5.6_

- [ ] 12. Admin service
  - Files: create `src/features/ad-bounties/server/admin.ts`, `src/features/ad-bounties/server/admin.db.test.ts` (planned)
  - Consumes: `earnPoints`, schema from task 2
  - Produces: `approveAd(db, adId): Promise<void>`, `rejectAd(db, adId): Promise<void>`, `hideAd(db, adId): Promise<void>`, `reviewReports(db): Promise<{ adId: string; reports: number; state: string; strokes: Drawing }[]>`
  - Step 1: write failing db tests: `approveAd moves pending to approved and awards 50 once` (call twice: one ledger row, second call `CONFLICT`); `approveAd on a rejected ad is CONFLICT`; `rejectAd awards nothing`; `hideAd works from any state and twice`; `hiding a pinned ad removes it from listBillboard and keeps the points`; `reviewReports lists the most reported first and omits ads with no reports`
  - Step 2: run `make test`; expected FAIL with "approveAd is not defined"
  - Step 3: implement each with a conditional `update ... where moderation_state = 'pending'` and check the row count, so races do not double-award
  - Step 4: run `make test`; expected PASS
  - _Requirements: 7.6, 8.3, 8.4, 8.5, 8.7_

- [ ] 13. Router wiring and guards
  - Files: modify `src/features/ads/server/router.ts`, `src/features/votes/server/router.ts`, `src/features/admin/server/router.ts` (all planned by platform); test `src/features/ad-bounties/server/routers.db.test.ts` (planned)
  - Consumes: services from tasks 9 to 12, `callerAs`, `limits`, `linkedProcedure`, `adminProcedure`
  - Produces: the eleven routes of requirement 10.1 with those levels and limit classes
  - Step 1: write failing db tests with `callerAs`: `ads.list works with a null session`; `ads.submit, votes.duel and votes.cast as a guest are FORBIDDEN "Link your account to do this"`; `as no session are UNAUTHORIZED`; `every admin.* route as a linked non-admin is FORBIDDEN`; `ads.report as a guest succeeds` (protected level); `the 6th ads.submit in an hour is TOO_MANY_REQUESTS and runs no body` (assert no row stored); `the 31st votes.cast in a minute is TOO_MANY_REQUESTS`; `ads.list and votes.duel share one read bucket`; `an input with a playerId field is rejected`
  - Step 2: run `make test`; expected FAIL with `NOT_IMPLEMENTED`
  - Step 3: replace the stubs; keep each route's existing procedure level and `.use(limits.<class>)` line; change only the `.input(...)` and the body
  - Step 4: run `make test`; expected PASS
  - _Requirements: 3.1, 3.8, 4.1, 5.1, 10.1, 10.2, 10.3, 10.4_

- [ ] 14. Optional demo seed (Q7, only if the owner agrees)
  - Files: create `scripts/seed-campaign.ts` (planned); test `scripts/seed-campaign.test.ts` (planned)
  - Consumes: `seedCampaign`, `submitAd`, `approveAd`, `advanceCampaign`
  - Produces: one fictional-brand campaign in `voting` with 6 approved seeded ads by fictional players, so the demo can show duels and pinning without waiting
  - Step 1: write a failing test `seed is idempotent: running it twice leaves one campaign`; run `make test`; expected FAIL
  - Step 2: implement it, using fictional brands only (S18, A13); run `make test`; expected PASS
  - _Requirements: Open question Q7_

- [ ] 15. Final check
  - Files: none
  - Consumes: everything above
  - Produces: a green tree
  - Step 1: run `make verify`; expected PASS
  - Step 2: run `make knip`; expected no unused exports from `src/features/ad-bounties/`
  - Step 3: grep `src/features/ad-bounties` for `select *`, `fetch(`, `openai` and `localStorage`; expected no matches
  - _Requirements: all_
