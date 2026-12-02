# Implementation Plan: Doodle Requests and Billboard (backend)

**Goal:** Build the server half of pillar 3. That covers the Request lifecycle, Request fields with prizes and the reference picture, and submission. It also covers OpenSkill duels with fair pairing and the one-sided rule, the close step, the public wall, the admin routes and the demo seed.

**Architecture:** Pure rule files (lifecycle, ratings, side bias, pairing, ranking, request fields) are written test-first with no database. Thin services in `ABD/server/` run them inside Drizzle transactions. Routers validate with the contract schemas and call the services. Nothing here touches React or the DOM.

**Tech Stack:** TypeScript strict, tRPC 11, Drizzle, zod 4, Vitest, `fast-check`, `openskill` 5, the contract package `@repo/shared/contract`, platform's `earnPoints`.

**Spec:** `.kiro/specs/ad-bounties/requirements.md` and `design.md`. Executors read both.

**Split:** this file is the backend plan (Weishen, `@weishenl`). The frontend plan is `.kiro/specs/ad-bounties/tasks-frontend.md`. The contract changes and their order across specs are in `.kiro/specs/ad-bounties/tasks-backend.md`.

## Global Constraints

- `ABD` means `src/features/ad-bounties`. Paths that do not exist yet are created by the ticket that lists them.
- Auth levels and limit classes exactly as requirement 14.1. This plan adds no route and no limit.
- Route inputs and outputs use the contract schemas from `packages/shared/contract/api/requests.ts` and `admin.ts`. Errors carry the contract app codes (`request_not_open`, `link_required`, `reference_image_invalid`, `moderation_flagged`, `moderation_unavailable`).
- Voter, artist and reporter ids come from the session. The winner's side comes from `duelSides` on the server.
- Points move only through `earnPlayPoints` from `~/features/points` (sponsor-and-cosmetics S6): `ad_approved` (the Request's entry points) and `ad_place` (a place's points), each with ref key = ad id, and `ad_vote` (`VOTE_POINTS` per counted vote) with ref key = campaign id.
- `openskill` is imported only by `ABD/lib/ratings.ts`. The barrel never exports it.
- `*.test.ts` has no database. `*.db.test.ts` runs on compose Postgres: `docker compose up -d postgres` and `make db-migrate` first.
- Commands. One unit file: `bun run test:unit <file>`. One db file: `bun run test --project=db <file>`.
- Tests target public contracts only. A ticket that changes a contract rewrites only the tests of that contract.
- Commits: Conventional Commits, explicit paths, never `git add -A`.

## Review Focus

- A pool where every drawing below `VOTE_MIN_DUELS` is the voter's own: `votes.duel` answers `{ done: true }`.
- A drawing approved late during voting: it joins the pool and blocks drawings at the minimum until it reaches it.
- A voter with 9 left picks, then a 10th left pick: all 10 votes drop. Then an 11th pick on the right: all 11 count again.
- A Request that closes with no ranked drawing: it ends `pinned` with nothing pinned and no prize paid.
- A Request with 2 slots and 3 places: `admin.seedCampaign` rejects it.
- A hostile reference picture: an SVG, HTML renamed `.png`, a GIF, 262 145 bytes or 1025 px wide. Also no alt text, a flagged picture and a moderation timeout.
- Two taps on one duel, in either winner order: one vote, one rating update, the second call `CONFLICT`.

## Tasks

- [x] 1. Lifecycle rules
  - Files: `ABD/lib/lifecycle.ts`, `ABD/lib/lifecycle.test.ts`
  - Produces: `CampaignStatus`, `STATUS_ORDER`, `canAdvance`, `nextCampaignStatus`; property P11
  - Proof: `bun run test:unit src/features/ad-bounties/lib/lifecycle.test.ts`
  - _Requirements: 1.1, 1.2, 1.7, 1.8, 1.9, 1.10_

- [x] 2. Cron route
  - Files: `src/app/api/cron/campaigns/route.ts`, `src/app/api/cron/campaigns/route.test.ts`
  - Produces: `GET /api/cron/campaigns`: 401 without the secret, 200 with the report, 500 when a Request failed
  - Proof: `bun run test:unit src/app/api/cron/campaigns/route.test.ts`
  - _Requirements: 1.10, 1.13_

- [x] 3. Reports and admin moderation transitions
  - Files: `ABD/server/ads.ts` (`reportAd`), `ABD/server/admin.ts` (`rejectAd`, `hideAd`, `reviewReports`), `ABD/server/admin.db.test.ts`, `ABD/server/ads.db.test.ts`
  - Produces: one report per reporter and drawing, auto-hide at `REPORT_AUTO_HIDE_THRESHOLD`, reject and hide transitions, the review list of reported and pending drawings
  - Proof: `bun run test --project=db src/features/ad-bounties/server/admin.db.test.ts`
  - _Requirements: 10.4, 10.5, 10.6, 10.7, 10.8_

- [x] 4. (FE, Opus 5.5) Shared seeded random
  - Files: create `packages/shared/contract/random.ts`, `packages/shared/contract/random.test.ts`; modify `packages/shared/contract/index.ts`, `src/features/daily-dig/run/view.ts`, `run/view.test.ts`, `run/fixture-port.ts`, `components/shaft.tsx` and `components/dig-scene.tsx` (import lines only). This ticket is the only one that moves the generator; daily-dig task 3 (rotation) waits for it and imports it.
  - Produces: `fnv1a32(text: string): number` and `seededRandom(seed: string): () => number`, moved from daily-dig `run/view.ts` with no copy left behind
  - Click-through: at 375 px and 1440 px, in Light and Dark, play one Daily round to the dig animation and open the end-of-day summary. The shaft strata and the badge tilt look as before. Run the axe check on `/daily` at both widths and themes.
  - Proof: `bun run test:unit packages/shared/contract/random.test.ts`
  - _Requirements: 4.10, 6.5_

- [x] 5. (Both) Contract: prizes, places and voting constants
  - Files: modify `packages/shared/contract/api/requests.ts`, `packages/shared/contract/api/admin.ts`, `packages/shared/contract/fixtures/routes.ts` (`requestVariants`), `packages/shared/contract/api/api.test.ts`
  - Produces: the constants `VOTE_MIN_DUELS`, `ONE_SIDED_MIN_VOTES`, `PRIZE_PLACES_MAX`, `REQUEST_ENTRY_POINTS_DEFAULT`, `REQUEST_ENTRY_POINTS_MAX` (200) and `REQUEST_PLACE_POINTS_MAX` (500). `requestPrizesSchema` is new. `requestSchema.prizes` and `pinnedDrawingSchema.place` replace `rewardCosmeticId`. `seedCampaignInputSchema.prizes` is refined so places never outnumber slots. `referenceImageSchema.url` accepts any same-origin path, so fixtures can point at files under `public/`. Tests: places 1..n without gaps; 0 and 4 places rejected; entry points 201 and place points 501 rejected; a seed with 2 slots and 3 places rejected.
  - Proof: `bun run test:unit packages/shared/contract`
  - _Requirements: 2.3, 2.5, 8.1, 8.2, 8.3, 8.4, 8.5_

- [x] 6. Schema for Request fields, prizes and ratings
  - Files: modify `src/server/db/schema.ts`, the migration from `make db-generate`, `src/features/points/server/ledger.ts` (`LEDGER_REASONS`), `ABD/server/preconditions.db.test.ts`
  - Produces: the tables and columns of requirement 15. `campaigns` has `description`, `requester_name`, nullable `link` and `entry_points`. `campaign_places` and `campaign_images` hold places and pictures. `ad_entries` has `mu`, `sigma` and `place`. `votes` has `winner_side`. `LEDGER_REASONS` includes `ad_place` and `ad_vote`. Precondition tests pin each check and the retention of pinned drawings.
  - Proof: `bun run test --project=db src/features/ad-bounties/server/preconditions.db.test.ts`
  - _Requirements: 9.10, 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 15.8_

- [x] 7. OpenSkill ratings
  - Files: add `openskill` to `package.json` (rationale from the design in the pull request description); create `ABD/lib/ratings.ts`, `ABD/lib/ratings.test.ts`; delete `ABD/lib/elo.ts`, `ABD/lib/elo.test.ts`
  - Produces: `START_RATING`, `CONSERVATIVE_SIGMAS = 2`, `REPLAY_ORDERS = 10`, `rateDuel` (`rate([[w], [l]], { tau: 0 })`), `replayVotes(entryIds, votes, seed)`, `conservativeScore`; properties P1, P2 and P3
  - Proof: `bun run test:unit src/features/ad-bounties/lib/ratings.test.ts`
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.7_

- [x] 8. Sides and the one-sided rule
  - Files: create `ABD/lib/side-bias.ts`, `ABD/lib/side-bias.test.ts`; modify `ABD/lib/pairing.ts` (add `duelSides`), `ABD/lib/pairing.test.ts`
  - Produces: `duelSides(voterId, a, b)` from `fnv1a32`; `oneSidedVoters(votes)`; `countedDuels(votes, dropped)`; properties P8 and P9; examples for 9 one-sided votes (kept), 10 (dropped) and 10 plus one other side (kept)
  - Proof: `bun run test:unit src/features/ad-bounties/lib/side-bias.test.ts`
  - _Requirements: 4.10, 6.6, 7.1, 7.2, 7.4, 7.5_

- [x] 9. Duel pairing
  - Files: modify `ABD/lib/pairing.ts`, `ABD/lib/pairing.test.ts`
  - Produces: `pickDuel` with the two-phase rule of the design (entries with `duels`, `mu`, `sigma`; `minDuels`; injected `random`). Examples: own drawing never offered; voted pair never offered; a below-minimum pair beats a mixed pair. Unseen drawings come first, then fewest duels, highest σ and closest mu. Properties P6, P7 and P10.
  - Proof: `bun run test:unit src/features/ad-bounties/lib/pairing.test.ts`
  - _Requirements: 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.11, 4.12_

- [x] 10. Ranking and winners
  - Files: modify `ABD/lib/ranking.ts`, `ABD/lib/ranking.test.ts`
  - Produces: `rankEntries(entries, minDuels)` and `pickWinners(ranked, slots, places)`, replacing `rankAds` and `pickPinned`; properties P4 and P5
  - Proof: `bun run test:unit src/features/ad-bounties/lib/ranking.test.ts`
  - _Requirements: 6.8, 6.9, 9.2, 9.3, 9.4_

- [x] 11. Voting simulations
  - Files: create `ABD/lib/voting-simulation.test.ts`, `ABD/testing/voting-simulation.ts` (the simulated voters, honest and one-sided)
  - Produces: the three simulations of the design. Late entries reach `VOTE_MIN_DUELS`, and a lucky drawing ends in the bottom half. Side bias is caught, with no honest voter dropped.
  - Proof: `bun run test:unit src/features/ad-bounties/lib/voting-simulation.test.ts`
  - _Requirements: 4.5, 6.8, 7.1, 7.2_

- [x] 12. Moderation calls
  - Files: modify `ABD/server/moderation.ts`, `ABD/server/moderation.test.ts`; add server-only `OPENAI_API_KEY` to `src/shared/config/env.js` and `.env.example`, documented where `make policy` expects it
  - Produces: `moderateAd` renders the strokes to a PNG and calls omni-moderation with a 3-second timeout; `moderateImage` sends the picture bytes and throws on failure. Both take injected `deps`, so tests need no network. Tests: flagged, clean, failed and slow calls; only one image per call.
  - Proof: `bun run test:unit src/features/ad-bounties/server/moderation.test.ts`
  - _Requirements: 10.1, 10.2, 10.3, 10.9, 11.6_

- [x] 13. Request creation with fields, prizes and picture
  - Files: modify `ABD/server/campaigns.ts` (`seedCampaign`), `ABD/server/campaigns.db.test.ts`; create `ABD/lib/request-fields.ts`, `ABD/lib/request-fields.test.ts`
  - Produces: `parseDescription`, `sniffImage`; `seedCampaign` validates, decodes, sniffs and moderates, then inserts `campaigns`, `campaign_places` and `campaign_images` in one transaction. Properties P15, P16 and P17.
  - Proof: `bun run test --project=db src/features/ad-bounties/server/campaigns.db.test.ts`
  - _Requirements: 1.3, 1.4, 1.5, 1.6, 8.5, 11.1, 11.2, 11.3, 11.4, 11.5, 11.7, 11.8_

- [x] 14. Reference picture route
  - Files: create `src/app/api/requests/[id]/reference/route.ts`, `src/app/api/requests/[id]/reference/route.db.test.ts`
  - Produces: `GET` with the stored content type, `nosniff` and `Cache-Control: public, max-age=86400`; 404 for a draft, an unknown id or no picture
  - Proof: `bun run test --project=db "src/app/api/requests/[id]/reference/route.db.test.ts"`
  - _Requirements: 11.9, 11.10_

- [x] 15. Submit and entry points
  - Files: modify `ABD/server/ads.ts` (`submitAd`), `ABD/server/admin.ts` (`approveAd`), `ABD/server/ads.db.test.ts`
  - Needs: sponsor-and-cosmetics S6 (`earnPlayPoints`)
  - Produces: `submitAd` rejects outside the draw window with `request_not_open`. The first approval, from `moderateAd` or `approveAd`, pays the Request's `entry_points` with `ad_approved` through `earnPlayPoints`. It pays nothing at 0.
  - Proof: `bun run test --project=db src/features/ad-bounties/server/ads.db.test.ts`
  - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 8.6, 10.4_

- [x] 16. Duel and cast on the new rules
  - Files: modify `ABD/server/votes.ts`, `ABD/server/votes.db.test.ts`
  - Produces: `getDuel` loads entries with cached mu and σ and the Request's votes, runs `oneSidedVoters`, `countedDuels` and `pickDuel`, and returns the contract duel. `castVote` stores `winner_side` from `duelSides`, locks both entries in id order and applies `rateDuel` to the cache. Property P12. Round 1 adds: at most 15 votes per voter per Request, only on pairs the server issued to that voter (5.12 to 5.15).
  - Proof: `bun run test --project=db src/features/ad-bounties/server/votes.db.test.ts`
  - _Requirements: 4.1, 4.2, 4.13, 4.14, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 7.3_

- [x] 17. Close step with prizes
  - Files: modify `ABD/server/campaigns.ts` (`closeCampaign` replaces `pinCampaign`; `advanceCampaign`, `runCampaignTransitions`), `ABD/server/campaigns.db.test.ts`
  - Needs: sponsor-and-cosmetics S6 (`earnPlayPoints`), fe-be-contract task 19.8 (`VOTE_POINTS`)
  - Produces: the close step of the design: replay, rank, pin, places, inventory rows, `ad_place` points and `ad_vote` points, then `pinned`. Tests: nothing ranked ends `pinned` with no prize; a failure midway leaves `voting`; a rerun adds nothing; a voter with 5 counted votes gets 10 points; a one-sided voter gets nothing; a voter who already earned 36 vote points that day gets 4. Property P13.
  - Proof: `bun run test --project=db src/features/ad-bounties/server/campaigns.db.test.ts`
  - _Requirements: 1.9, 1.11, 1.12, 1.14, 7.3, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.11, 9.12, 9.13, 9.14_

- [x] 18. Public wall query
  - Files: modify `ABD/server/ads.ts` (`listBillboard`), `ABD/types.ts`, `ABD/server/ads.db.test.ts`
  - Produces: `ads.list` output in the contract shape: Requests with prizes and `referenceImage`, pinned drawings with `place`, exact key sets asserted. Property P14.
  - Proof: `bun run test --project=db src/features/ad-bounties/server/ads.db.test.ts`
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 11.11_

- [x] 19. Routers on the contract schemas
  - Files: modify `ABD/server/ads-router.ts`, `ABD/server/votes-router.ts`, `ABD/server/admin-router.ts`, `ABD/schemas/ad-bounties.ts` (keeps only server-only helpers), `ABD/server/routers.db.test.ts`
  - Produces: every route validates with the contract schema and raises the contract app codes. Tests: a guest gets `link_required` and a non-admin `NOT_FOUND`. No claim or reward route exists. Rate limits hold. A `playerId` or side key in input is rejected. The issue path names an invalid seed field.
  - Proof: `bun run test --project=db src/features/ad-bounties/server/routers.db.test.ts`
  - _Requirements: 3.1, 3.7, 3.8, 8.7, 10.10, 14.1, 14.2, 14.3, 14.4_

- [x] 20. Demo seed script
  - Files: modify `scripts/seed-campaign.ts`, `scripts/seed-campaign.db.test.ts`
  - Produces: one `voting` Request requested by "Gloomy Gum", with a description under 140 characters, entry points 50 and 3 places that each name a cosmetic prize. It holds 6 approved drawings by 6 seed players and sets no reference picture and no votes. Tests: a rerun converges; the seeded Request is listed on the billboard and its drawings are eligible for duels; no `points_ledger` row is written.
  - Proof: `bun run test --project=db scripts/seed-campaign.db.test.ts`
  - _Requirements: 1.15, 1.16, 1.17_

- [ ] 21. Final gates
  - Files: none; fix only what a gate reports, inside this plan's files
  - Produces: green gates; `git grep -nw -e elo -e brief src/features/ad-bounties scripts/seed-campaign.ts` prints nothing
  - Proof: `make check`
  - _Requirements: 1.16, 14.1_
