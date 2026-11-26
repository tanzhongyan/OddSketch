# Requirements: Ad Bounties and Billboard

Drafted in Kiro Crew with the Superpowers-derived `brainstorming` and `writing-plans` skills (TRACKER row T15), not in Kiro IDE spec mode.

## Intent

Pillar 3 of OddSketch: a sponsor campaign sets a brief, linked players draw a 30-second ad for it, other linked players pick winners in 1v1 duels, Elo ranks the pool, and the top drawings are pinned on a public billboard that replays the drawing and links to the sponsor. This spec writes the route bodies and rules for `ads`, `votes` and the ad-related `admin` routes, plus the campaign lifecycle and the Elo maths. It does not own the stroke format, the schema, auth, the points ledger, moderation policy or prizes.

Source rows: T2, T2b, T3, T3c, T4, T6, T10, T11, T14, T15 in `.kiro/specs/TRACKER.md`. Product sources: `docs/product/game-design.md` (Pillar 3, Points economy), `docs/product/experience.md` (F3, F4, data map), `docs/product/ui-brief.md` (screens 10 to 13 and 17), `docs/product/tech-stack.md`, `docs/product/decisions.md` (S16, S17, S18, A4, A5, A6, A7).

## How the brainstorming questions were answered

The brainstorming skill asks the owner questions. This draft could not ask, so each question was answered from the repo and the source is quoted. Anything the sources leave open is an Assumption (A) or an Open question (Q) at the end.

| Question the skill would ask | Answer and source                                                                                                                                                                                                                         |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What is it, and why now?     | `hackathon-plan.md`: "Brands pay for ads that players draw themselves." TRACKER T11: daily-dig, ghost-rooms and ad-bounties "can then be built side by side" after canvas-engine and platform.                                            |
| Who is it for?               | Linked players who draw and vote, any visitor who looks at the billboard, a sponsor (seeded fictional brand, `decisions.md` S18), and an admin. `experience.md`: Artsy Ari "Gets an ad pinned with their handle".                         |
| What does success look like? | `experience.md` Ship item 3: "A linked player submits an ad. It passes moderation and gets voted on, and the billboard shows it pinned with replay and sponsor link." Demo script `hackathon-plan.md` 1:45 to 2:25.                       |
| Who can do what?             | T3c: ads (billboard list public per platform req. 4; submit needs linked), votes (get duel, cast; linked), admin (hide ad, review reports); reporting an ad needs linked. `decisions.md` A4: submission and voting need a linked account. |
| What are the limits?         | T4: ad submit 5 per hour, vote 30 per minute, reads 120 per minute. T2: drawing limits come from canvas-engine.                                                                                                                           |
| How is the winner decided?   | `game-design.md` step 4 and `decisions.md` A7: pairwise votes scored with Elo; the top drawings take the billboard slots. T6: votes unique per voter and pair.                                                                            |
| What is on hold?             | T14 (Q2): moderation and prizes. Both are written as placeholders with a seam (requirements 8 and 9).                                                                                                                                     |
| What proves it?              | T10: "Elo stays in a sane range (ad-bounties)" as a property-based test.                                                                                                                                                                  |
| Which approach?              | `design.md` "Approaches" compares three ways to run the lifecycle and two to compute Elo. Drafter picks, listed as assumptions.                                                                                                           |

## Goals

- An admin can seed a campaign and move it through Draft, Live, Voting, Closed and Pinned.
- A linked player can submit one ad drawing to a live campaign, within the drawing limits, and nobody else can submit as them.
- A linked player can vote on duels that never include their own ad and never repeat a pair; the same pair can never be counted twice, even with two taps at once.
- Ratings move by Elo, stay finite and conserve the total (T10).
- When voting closes, the top ads take the campaign's slots, artists are paid through the ledger exactly once, and the public billboard shows them.
- Every route has the auth level and rate limit in T3c and T4.

## Non-goals

- The stroke format, the drawing limits and the replay, rasteriser and canvas UI (canvas-engine; T2). This spec imports `drawingSchema` and replay and never redefines them.
- Table definitions, auth, `linkedProcedure`, the admin allowlist, the points ledger and the shop (platform; T3b, T6). This spec states requirements on them in the section "Requirements on the platform schema".
- Moderation policy and prize claims (T14, Q2): placeholders only.
- Spending points, the shop and cosmetics. Inventory is written only by `points.spend` (platform); this spec reads the artist's selected `character` for the credit and nothing else.
- Payments from sponsors, sponsor accounts, brand self-service, real sponsor trademarks (S18: seeded fictional brands).
- Deployment and the scheduler that calls the cron route (T12, Parked).
- All UI components and styling (screens 10 to 13 and 17 of `ui-brief.md`). This spec delivers server contracts and pure functions only.

## Anti-goals

- A client-supplied id or rating ever trusted: the voter and artist are always the verified session id, and Elo is only ever changed by the server.
- Any response that lets a voter or visitor learn who voted for what, who the other voters are, or an ad's artist before the campaign is pinned (blind duels).
- A points award that can be collected twice, or a pin that can happen twice.
- A sponsor link that can run script in the player's browser.
- Deciding moderation policy or prize copy while T14 is on hold.

## Constraints

- tRPC routers per T3c, in `src/features/ad-bounties/server/` (planned), in `ads-router.ts`, `votes-router.ts` and `admin-router.ts` there. The platform creates stubs at exactly these paths and registers them; platform requirement 4.3 leaves unbuilt routes answering `NOT_IMPLEMENTED`. This spec replaces the stub bodies, never adds a second router, and keeps each route's auth level and limit class.
- Rate limits are the platform's one `limits.<class>` set in `src/server/api/rate-limit.ts`: adSubmit 5 per hour, vote 30 per minute, read 120 per minute shared, write 30 per minute (T4 and platform A4). This spec adds no new limits.
- Strokes arrive and leave as canvas-engine `Drawing`, validated by `drawingSchema` at the tRPC boundary (T2). Saved ads hold final strokes only.
- Stack per `tech-stack.md`: tRPC 11, Drizzle, zod. New direct dependencies: none planned. `fast-check` is added by platform task 1 (owner approved); this spec's task 1 only checks it is there.
- Tests per `.kiro/steering/testing.md`: `*.test.ts` has no database, `*.db.test.ts` runs on compose Postgres.
- Product copy uses fictional seeded brands (S18) and avoids Nintendo, Microsoft and Krillion names and look-alikes (A13).

## Requirements

### 1. Campaign lifecycle

_As an admin, I want a campaign to move through a fixed lifecycle, so that drawing, voting and pinning never overlap._

1.1 THE SYSTEM SHALL give every campaign exactly one status from `draft`, `live`, `voting`, `closed`, `pinned` (`game-design.md`: "Draft → Live (accepting drawings) → Voting → Closed → Pinned").
1.2 THE SYSTEM SHALL allow only forward transitions along that order, one step at a time, and SHALL reject any other transition with `CONFLICT`.
1.3 WHEN an admin calls `admin.seedCampaign` with a brand, a one-line brief, a sponsor link, a prize line, a draw start, a draw end, a voting end and a slot count THE SYSTEM SHALL create the campaign in `draft`.
1.4 IF a seeded campaign has an empty brand or brief, a link that is not an absolute `https` URL, a draw end not after the draw start, a voting end not after the draw end, or fewer than 1 slot or more than 12 slots THEN THE SYSTEM SHALL reject it with `BAD_REQUEST` and create nothing. (Assumption A3 for the 12.)
1.5 THE SYSTEM SHALL move a `draft` campaign to `live` only through `admin.advanceCampaign`; the cron route SHALL never publish a draft. (Assumption A1.)
1.6 WHEN the draw end passes on a `live` campaign THE SYSTEM SHALL move it to `voting`.
1.7 WHEN the voting end passes on a `voting` campaign THE SYSTEM SHALL move it to `closed` and then run the pin step of requirement 7 in the same transaction, ending in `pinned`.
1.8 THE SYSTEM SHALL expose the time-driven transitions as one pure function `nextCampaignStatus(campaign, now)` and one cron route `GET /api/cron/campaigns` (planned) guarded by `cronAuthorized`, answering 401 with `unauthorized()` otherwise. It SHALL NOT register a scheduler (T12).
1.9 THE SYSTEM SHALL provide `admin.advanceCampaign` so an admin can publish a draft or move any campaign to its next status by hand before its time, for the demo and while no scheduler exists. Each call moves one step. It takes an optional `expectedStatus`; WHEN `expectedStatus` is given and differs from the stored status THE SYSTEM SHALL change nothing and return the stored status. (Assumption A2.)
1.10 WHEN the cron route runs twice in a row, or an admin call that names `expectedStatus` is repeated (a double click), THE SYSTEM SHALL change nothing the second time. An admin call without `expectedStatus` is a request for the next step and moves again.
1.11 IF a transition fails in the middle THEN THE SYSTEM SHALL leave the campaign in its previous status with no ads pinned and no points awarded.
1.12 THE SYSTEM SHALL provide a seed script `scripts/seed-campaign.ts` (planned) that inserts one `voting` campaign with 6 approved ads drawn by fictional demo players, so the demo has a populated billboard and duel pool.
1.13 THE seed script SHALL mark every fake demo player it creates with `players.is_seed = true` and the campaign it creates with `campaigns.is_seed = true` (columns the platform adds in its own migration), so the platform `scripts/unseed.ts` removes the demo campaign as well.
1.14 THE ad-bounties application code (routers and `src/features/ad-bounties/**`) SHALL NOT read `players.is_seed` or `campaigns.is_seed`; only the seed script writes them. Removing seed data is done by the platform script `scripts/unseed.ts`, not by this feature.
1.15 WHEN the seed script runs twice THE SYSTEM SHALL leave exactly one seeded campaign and 6 seeded ads, and the script SHALL refuse to run against a production database.

### 2. Reading campaigns and the billboard (public)

_As any visitor, I want to see live campaigns and the pinned ads, so that I know what to draw and what won._

2.1 `ads.list` SHALL be a `publicProcedure` with the `read` limit class and SHALL work with no session.
2.2 WHEN called with no campaign THE SYSTEM SHALL return the live and voting campaigns (brand, brief, link, prize line, status, draw end, voting end, slot count) and the pinned ads of all `pinned` campaigns, newest campaign first.
2.3 WHEN called with a campaign id THE SYSTEM SHALL return that campaign and, if it is `pinned`, its pinned ads in rank order.
2.4 THE SYSTEM SHALL return for each pinned ad: its id, campaign id, rank, strokes, the campaign's brand, link and prize line, the artist's handle and selected character, and nothing else about the artist.
2.5 THE SYSTEM SHALL NOT return `draft` campaigns, ads that are not pinned, hidden ads, Elo values, vote counts, moderation states, report counts or any player id.
2.6 IF the campaign id does not exist or is `draft` THEN THE SYSTEM SHALL return `NOT_FOUND`.
2.7 THE SYSTEM SHALL return the same shape for an empty billboard (no pinned ads) as for a full one, as empty lists.
2.8 A pinned ad whose artist has deleted their account SHALL show the handle `Unknown ghost`. (Assumption A4.)
2.9 The returned strokes SHALL be the canvas-engine `Drawing` type so the billboard replays them with canvas-engine replay unchanged.
2.10 The slot size of each pinned ad (1×1, 2×1, 2×2) SHALL be decided by the UI from its rank; the server returns rank only. (Assumption A5.)

### 3. Submitting an ad

_As a linked player, I want to submit my 30-second drawing to a live campaign, so that it can win a slot._

3.1 `ads.submit` SHALL be a `linkedProcedure` with the `adSubmit` limit class (5 per hour) taking `{ campaignId, strokes }`.
3.2 WHEN a linked player submits a valid drawing to a `live` campaign before its draw end THE SYSTEM SHALL store one ad entry for the verified session id with the final strokes, Elo 1000, not pinned, and moderation state per requirement 8, and return the ad id.
3.3 THE SYSTEM SHALL validate `strokes` with canvas-engine's `drawingSchema` in one place at the boundary (T2), and SHALL additionally reject a drawing with no strokes.
3.4 IF the campaign is not `live`, or the current time is outside its draw start and draw end even if the status has not yet advanced, THEN THE SYSTEM SHALL reject with `FORBIDDEN` and the message `This campaign is not accepting drawings`, and store nothing (`experience.md` F3: "Submission refused with a clear message").
3.5 IF the campaign does not exist THEN THE SYSTEM SHALL reject with `NOT_FOUND`.
3.6 IF the player already has an ad entry in the campaign THEN THE SYSTEM SHALL reject with `CONFLICT` and the message `You already entered this campaign`, and the database SHALL enforce this by a unique constraint, so two simultaneous submissions store one row. (Assumption A6; Q3.)
3.7 THE SYSTEM SHALL reject a drawing whose last point time is more than 35 000 ms with `BAD_REQUEST` (30-second round plus 5 seconds of grace; Assumption A7).
3.8 IF the caller is a guest THEN THE SYSTEM SHALL reject with `FORBIDDEN` and the message `Link your account to do this` (platform 3.5) before reading anything.
3.9 THE SYSTEM SHALL NOT trust any client-sent player id, Elo, moderation state or pinned flag; the input schema SHALL NOT accept them.
3.10 WHEN the submit succeeds THE SYSTEM SHALL return the ad id and the moderation state only, never the Elo.

### 4. Voting duels

_As a linked player, I want to pick between two ads, so that the best ones rise._

4.1 `votes.duel` SHALL be a `linkedProcedure` with the `read` limit class taking `{ campaignId, skip? }` and returning either a pair of ads or `{ done: true }`.
4.2 WHEN the campaign is `voting` and at least one eligible pair exists THE SYSTEM SHALL return two ads, each as `{ adId, strokes }` in random left and right order, and the campaign brand and brief.
4.3 An ad SHALL be eligible only if its moderation state is `approved` and it is not hidden.
4.4 A pair SHALL be eligible for a voter only if neither ad was submitted by that voter and the voter has not already voted on that pair, in either order.
4.5 WHEN no eligible pair remains THE SYSTEM SHALL return `{ done: true }` (`experience.md` F4: "until the pool runs out").
4.6 IF the campaign is not in `voting` THEN THE SYSTEM SHALL reject with `FORBIDDEN` and the message `Voting is not open`; IF it does not exist THEN `NOT_FOUND`.
4.7 THE SYSTEM SHALL NOT return the artist, Elo, vote counts or any player id in a duel (blind duels).
4.8 WHEN the caller passes `skip` (up to 20 pair keys the client has skipped this visit) THE SYSTEM SHALL avoid returning those pairs unless nothing else is eligible. Skips SHALL NOT be stored. (Assumption A8.)
4.9 THE SYSTEM SHALL choose pairs so that ads with fewer votes are shown first, so every approved ad gets duels before any gets many. The exact rule is the builder's.

### 5. Casting a vote

_As a linked player, I want my pick counted once, so that nobody can stuff the ballot._

5.1 `votes.cast` SHALL be a `linkedProcedure` with the `vote` limit class (30 per minute) taking `{ campaignId, winnerId, loserId }`.
5.2 WHEN the pair is eligible for the voter under 4.3 and 4.4 and the campaign is `voting` THE SYSTEM SHALL store one vote with the pair in canonical order (lower ad id first, T6), the winner, and the verified session id as voter, and update both ads' Elo by requirement 6, in one transaction.
5.3 THE SYSTEM SHALL rely on the database unique constraint `(voter_id, ad_low_id, ad_high_id)` (T6) so that two simultaneous casts of the same pair by the same voter store one vote and change Elo once; the loser of that race SHALL receive `CONFLICT` and no Elo change.
5.4 IF `winnerId` equals `loserId`, either ad is not in the campaign, not approved or hidden, or one is the voter's own THEN THE SYSTEM SHALL reject with `BAD_REQUEST` and change nothing.
5.5 IF the campaign is not in `voting` THEN THE SYSTEM SHALL reject with `FORBIDDEN` and the message `Voting is not open`.
5.6 THE SYSTEM SHALL update the two ads' ratings under row locks taken in ad-id order so two concurrent votes on overlapping ads neither deadlock nor lose an update.
5.7 THE SYSTEM SHALL return `{ ok: true }` and no ratings (blind duels).
5.8 WHEN a vote is stored THE SYSTEM SHALL record one analytics event `vote` through `src/server/analytics.ts` with the campaign id and no ad ids (`experience.md`: "minimal: play, share, room start, vote"). A failed capture SHALL NOT fail the vote. The analytics taxonomy in `packages/shared/analytics.ts` is closed, so this spec adds `vote` to its server events; it is the only spec that edits that file (owner decision 2026-11-26).
5.9 Skipping a duel SHALL NOT call any route; it is client state (game-design: "left or right, or skip").

### 6. Elo

_As a player, I want ratings that stay sensible after any number of votes, so that the ranking is trustworthy._

6.1 THE SYSTEM SHALL start every ad at Elo 1000 (platform `ad_entries.elo` default) and use K = 32 and the standard expected score `1 / (1 + 10^((rb - ra) / 400))`. (Assumption A9.)
6.2 THE SYSTEM SHALL provide a pure function `applyVote(winnerElo, loserElo)` returning both new ratings as integers, where the winner's gain is `round(K * (1 - expectedWinner))` and the loser loses exactly the same amount, so the total of the two never changes.
6.3 For any two ratings the winner's gain SHALL be between 0 and K inclusive, and a win over a higher-rated ad SHALL gain at least as much as a win over a lower-rated one.
6.4 For any sequence of votes among n ads starting at 1000, every rating SHALL be a finite integer, the sum SHALL be exactly `1000 * n`, and each ad's rating SHALL differ from 1000 by at most `K` times the number of votes involving that ad (T10, "Elo stays in a sane range").
6.5 THE SYSTEM SHALL NOT clamp ratings, because clamping would break the conserved total in 6.4. (Assumption A10.)
6.6 THE SYSTEM SHALL rank ads by Elo descending, then by earlier submission time, then by ad id, so the order is total and repeatable.

### 7. Closing and pinning

_As an artist, I want the winning drawings pinned and paid once, so that the billboard and my points are correct._

7.1 WHEN a campaign closes THE SYSTEM SHALL pin the top `slots` ads in the ranking of 6.6, among ads that are `approved` and not hidden, and set each pinned ad's rank 1 to n. IF fewer ads exist than slots THEN THE SYSTEM SHALL pin all of them.
7.2 THE SYSTEM SHALL pin an ad that never received a vote only when there are fewer eligible ads than slots; otherwise an ad with zero votes SHALL NOT be pinned, and the slots go to the voted ads in the ranking of 6.6, which can leave a slot empty. (Q4; owner decision 2026-11-26.)
7.3 WHEN an ad is pinned THE SYSTEM SHALL award its artist 500 points through the platform's `earnPoints` with reason `ad_pinned` and ref key `<ad id>` (`game-design.md`: "Ad pinned to billboard +500"). Awarding twice SHALL add one ledger row (platform 9.4).
7.4 THE SYSTEM SHALL end in status `pinned` after the pin step, also when no ad is pinned.
7.5 WHEN a campaign has a prize line THE SYSTEM SHALL keep the prize line on the campaign and SHALL NOT create any prize claim, payout or winner notification. See requirement 9.
7.6 IF an admin hides a pinned ad after the pin step THEN THE SYSTEM SHALL remove it from `ads.list` and SHALL NOT promote another ad into its slot or take back its points (the ledger is append-only). (Q6.)
7.7 Pinned ads SHALL be kept forever; unpinned ads follow the 90-day retention of platform 8.1.

### 8. Moderation placeholder (T14, on hold)

_As the team, I want a clear seam where moderation plugs in, so that deciding the policy later changes one function._

8.1 THE SYSTEM SHALL pass every new ad through one function `moderateAd(entry)` returning `approved`, `pending` or `rejected`, called inside `ads.submit` after the drawing is validated.
8.2 UNTIL T14 is decided THE SYSTEM SHALL ship `moderateAd` returning `pending` for every ad, so no ad enters the voting pool without an admin (`ui-brief.md` screen 17: "Pending and reported ads, approve, hide"). (Assumption A11.)
8.3 THE SYSTEM SHALL provide `admin.approveAd` (admin, `write` class) that moves a `pending` ad to `approved` and `admin.rejectAd` that moves it to `rejected`; any other source state SHALL reject with `CONFLICT`. (Assumption A2.)
8.4 WHEN an ad becomes `approved` for the first time THE SYSTEM SHALL award its artist 50 points with `earnPoints` reason `ad_approved` and ref key `<ad id>` (`game-design.md`: "Ad entry approved +50"). A `rejected` ad earns nothing (`experience.md` F3).
8.5 `admin.hideAd` SHALL set the ad's state to `hidden` from any state and SHALL be repeatable without error.
8.6 `ads.report` (platform stub, `linked` level, `write` class) SHALL accept only a linked, non-guest account, so that guest accounts, which are free to create, cannot cause an automatic hide (a guest call is rejected as in 3.8), SHALL store one report per reporter and ad, so a second report by the same player changes nothing, and SHALL reject a report on an ad that is not visible to the public or to a voter. (Platform Q7; Assumption A12.)
8.7 `admin.reviewReports` SHALL list every ad with at least one report and every `pending` ad (a pending ad with no report has count 0), with the report count, the ad's state and its strokes, most reported first, then oldest first. This is how an admin finds a new ad to approve (8.2); no other route lists pending ads.
8.8 THE SYSTEM SHALL read the automatic-hide report count from one constant `REPORT_AUTO_HIDE_THRESHOLD` and hide an ad when its report count reaches it. The value is not decided: T14 is on hold and `decisions.md` A5 ("auto-hides after 3 reports") is an unconfirmed assumption. Default 3. (Q1.)
8.9 THE SYSTEM SHALL NOT call any external moderation service, render a PNG for moderation, or add the OpenAI environment variable in this spec. That work is deferred until T14 is decided.
8.10 Admin routes SHALL require the admin level (platform 3.6). A linked non-admin SHALL get `FORBIDDEN`.

### 9. Prizes placeholder (T14 / Q2, on hold)

_As the team, I want prizes visible but not built, so that nothing promises what is not decided._

9.1 THE SYSTEM SHALL store and show the campaign's prize line as plain text (a campaign field, `game-design.md`: "a prize line").
9.2 THE SYSTEM SHALL NOT implement a prize claim route, claim form, shipping data, or winner contact, and SHALL NOT write prize copy beyond the seeded prize line.
9.3 THE SYSTEM SHALL NOT let points buy or unlock any prize (platform 9.10; `decisions.md` A6).
9.4 WHERE a pinned ad's campaign has a prize line THE SYSTEM SHALL return it in `ads.list` unchanged, so the UI can show a placeholder such as "Prize claim opens soon" once the owner settles Q2. This spec does not write that copy.

### 10. Access and rate limits (T3c, T4)

_As the operator, I want each route's access and limit fixed, so that the floor from the platform holds._

10.1 THE SYSTEM SHALL implement exactly these routes with these levels and limit classes:

| Route                   | Kind     | Level  | Limit class |
| ----------------------- | -------- | ------ | ----------- |
| `ads.list`              | query    | public | read        |
| `ads.submit`            | mutation | linked | adSubmit    |
| `ads.report`            | mutation | linked | write       |
| `votes.duel`            | query    | linked | read        |
| `votes.cast`            | mutation | linked | vote        |
| `admin.seedCampaign`    | mutation | admin  | write       |
| `admin.advanceCampaign` | mutation | admin  | write       |
| `admin.approveAd`       | mutation | admin  | write       |
| `admin.rejectAd`        | mutation | admin  | write       |
| `admin.hideAd`          | mutation | admin  | write       |
| `admin.reviewReports`   | query    | admin  | read        |

10.2 THE SYSTEM SHALL apply auth first and the limit second, so the limit key is the player id (platform 5.5), and a rejected call SHALL run no body code.
10.3 IF a caller exceeds a limit THEN THE SYSTEM SHALL reject with `TOO_MANY_REQUESTS` (platform 5.4).
10.4 All ad and vote routes SHALL take their ids as uuid strings validated by zod and SHALL ignore any other field.

### 11. Requirements on the platform schema

This spec does not own the schema. It requires the platform spec's tables to provide the following; the platform spec adds all of them (decided, Q9). This spec edits neither `src/server/db/schema.ts` nor `drizzle/`.

11.1 `campaigns` SHALL provide: `id`, `brand`, `brief`, `link`, `prize`, `slots`, a draw start and draw end (`starts_at`, `ends_at`), a **voting end**, and a **status** with the five values of 1.1. These go beyond T6's list; the platform adds them.
11.2 `ad_entries` SHALL provide: `id`, `campaign_id`, `player_id`, `strokes` (jsonb), `moderation_state` (`pending`, `approved`, `rejected`, `hidden`), `elo` (integer, default 1000), `pinned`, `created_at`, plus a **pin rank** (nullable) and a **unique `(campaign_id, player_id)`** (3.6).
11.3 `votes` SHALL provide: `campaign_id`, `voter_id`, `ad_low_id`, `ad_high_id`, `winner_id`, with unique `(voter_id, ad_low_id, ad_high_id)` and the checks in platform requirement 6 (T6).
11.4 A new table `ad_reports (ad_id, reporter_id, created_at)` with unique `(ad_id, reporter_id)` is needed for 8.6. The platform adds it.
11.5 Vote retention SHALL count from the **voting end**, not the draw end: votes live until the campaign's voting end plus 30 days (T6: "kept until campaign end plus 30 days"). Platform 8.1 deletes `votes` whose campaign's `voting_ends_at` is more than 30 days ago, so votes are never deleted while voting is open. (Q9.)
11.6 `points_ledger`, `earnPoints`, `linkedProcedure`, `adminProcedure`, `limits.<class>` (`src/server/api/rate-limit.ts`) and the Drizzle `db`/transaction type SHALL be used as the platform defines them (`.kiro/specs/platform/design.md`).

## Assumptions

- **A1. Publishing is an admin action.** TRACKER and `game-design.md` list `Draft` but not who leaves it. Why: a draft campaign is unfinished; a clock alone should never expose it.
- **A2. Extra admin routes (decided: the platform route table now includes them).** `admin.advanceCampaign`, `admin.approveAd` and `admin.rejectAd` are added to T3c's `admin` router (T3c names hide ad and review reports; platform A6 already adds `seedCampaign` the same way). Why: `ui-brief.md` screen 17 has "approve, hide", and the lifecycle needs a manual step while no scheduler exists (T12).
- **A3. Slots between 1 and 12.** Why: the billboard is "a fixed grid of slots in three sizes" with no count; a cap stops absurd input. Easy to change in one constant.
- **A4. Deleted artist shows `Unknown ghost`.** Why: retention lets pinned ads outlive players (platform deletes players on account deletion).
- **A5. Slot size is a UI decision from rank.** Why: the docs name three sizes but no rule; the server's job is the ranking.
- **A6. One ad per player per campaign.** Why: the docs do not say. One entry stops a player filling the pool and farming duels, and keeps `+50` and `+500` bounded. The 5 per hour limit then guards across campaigns and retries. Q3.
- **A7. Server rejects drawings that run past 35 s.** Why: the 30 s round is a client timer; canvas-engine only caps at 10 minutes (its Q6). Grace of 5 s covers latency. Q8.
- **A8. Skips are client state.** Why: T6 has no skip table and the `votes` check requires a winner. The client passes recent pair keys so it does not see the same pair twice in one visit.
- **A9. K = 32, start 1000.** Why: the docs say "Elo" only; 1000 is the platform column default; 32 is the common default for small pools.
- **A10. No rating clamp.** Why: clamping breaks the conserved sum that the T10 property relies on; the bound in 6.4 is the sanity check.
- **A11. `moderateAd` defaults to `pending`.** Why: T14 is on hold, and the safest default is that an admin approves every ad. The cost is that the demo needs an admin click per seeded ad (or seeded approved ads).
- **A12. Reports exist as storage plus an admin list.** Why: `tech-stack.md` says "Any player can report" and `ui-brief.md` lists "reported ads", but T6 has no table. The threshold and what happens after are not decided (Q1).
- **A13. Voting phase is separate and sequential.** Why: `game-design.md` lists `Live` and `Voting` as separate steps. Players cannot vote during `live`, so no ad is judged against a half-filled pool.

## Open questions

Each has a recommended default that the design and tasks follow. The owner can overrule any without changing the other requirements.

- **Q1. Moderation policy and report threshold (T14 / `decisions.md` Q2, A5).** On hold. Default: `moderateAd` returns `pending` (8.2); report threshold constant 3 (8.8); no external moderation call (8.9).
- **Q2. Prize claim flow and copy (T14 / `decisions.md` Q2).** On hold. Default: only the seeded prize line is stored and shown (requirement 9); no claim route.
- **Q3. One ad per player per campaign (A6)?** Default: yes. Alternative: up to N per campaign, which needs a different unique key and a cap per player.
- **Q4. Minimum votes before an ad can be pinned?** Decided 2026-11-26: one vote, unless there are fewer eligible ads than slots (7.2). This avoids pinning an unseen ad and can leave slots empty. Alternative: require at least 3 duels.
- **Q5. Length of the voting phase.** Not in any doc. Default: the admin sets the voting end per campaign (1.3); seed data uses 48 hours; the demo uses `admin.advanceCampaign`.
- **Q6. Admin hides a pinned ad: re-pin the next ad?** Default: no, the slot stays empty and points stay (7.6).
- **Q7. Seeded demo ads.** The demo needs approved ads in the pool. Default: a seed script `scripts/seed-campaign.ts` (required, 1.12) inserts one `voting` campaign with 6 approved seeded ads by fictional players. Required, see 1.12.
- **Q8. Enforce the 30 s limit on the server?** Default: yes with 5 s grace (3.7).
- **Q9 (decided). Platform schema gaps (11.1, 11.2, 11.4, 11.5).** Campaign status and voting end, ad pin rank, unique `(campaign_id, player_id)`, `ad_reports`, and vote retention from the voting end. **Decided:** the platform spec adds all of them before ad-bounties is built (T11 order); this spec does not migrate.
- **Q10. Who builds ad-bounties (T9 / `decisions.md` Q3)?** Only decides who runs this spec; the content does not depend on it.
