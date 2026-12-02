# Requirements: Doodle Requests and Billboard

## Intent

Pillar 3 of OddSketch, named Doodle Requests and shown under the Draw tab (decisions S52, S58). A Request asks players to draw something. It has a short description and, optionally, a reference picture. Linked players draw a 30-second answer. When submissions close, voting opens. Other linked players judge blind 1v1 duels, OpenSkill rates the drawings, and the top drawings are pinned on a public wall that replays them. Every approved drawing earns points, and the top 3 win cosmetics (A32).

A Request is created by a brand or by the team. It may carry a fictional requester name, shown small ("Requested by Grave Grounds Coffee"), and an optional requester link. The commercial purpose stays internal. Player-facing copy on the home page and the Draw tab never uses the words ad, ads, advert, sponsor, brand or bounty (S58).

This spec owns the `ads`, `votes` and Request-related `admin` route bodies, the Request lifecycle, the voting rules and the Draw tab screens. It does not own the stroke format, the schema file, auth, the points ledger, the cosmetics catalogue or the admin screens.

Product sources: `docs/product/game-design.md` (Pillar 3), `docs/product/experience.md` (F3, F4), `docs/product/ui-brief.md` (screens 10 to 13) and `docs/product/tech-stack.md` (moderation pipeline). Decision rows: S16, S17, S18, S27, S52, S55, S58, S62, A4, A5, A7 and A32.

## Goals

- Staff create a Request with a description, an optional reference picture and a prize list, and move it through Draft, Live, Voting, Closed and Pinned.
- A linked player submits one drawing to a live Request, and nobody can submit as them.
- Every approved drawing reaches `VOTE_MIN_DUELS` duels before any drawing gets more, including drawings approved late.
- A few lucky wins cannot carry a drawing into the top 3, and a voter who always picks one side has no effect.
- At close, the top drawings are pinned, prizes are paid exactly once, and the wall shows them.
- `/board` leads with the open Requests, and each Request screen shows its reference picture large beside the canvas or the duel.

## Non-goals

- The stroke format, drawing limits, replay and canvas (canvas-engine). This spec imports `drawingSchema` and replay.
- Table definitions, `linkedProcedure`, the points ledger and `earnPoints` (platform). This spec states needs in requirement 15.
- Admin auth, the allowlist and the audit log (admin-access). The admin Requests screen and the request form (admin-console Requirement 4) and the moderation queue (admin-console Requirement 5).
- The cosmetics catalogue and inventory rules (sponsor-and-cosmetics). This spec only creates an inventory row for a winner.
- The home page notice board (app-shell-and-comfort). This spec shares the cork board look with it.
- The house card and impression rules of a billboard slot (adblock-monetisation Requirement 2).
- The swap from the fixture port to tRPC (fe-be-contract).
- Brand self-service, payments from requesters and real trademarks (S18).

## Anti-goals

- Trusting a client-sent player id, rating, side or moderation state.
- Any response that shows a voter an artist, a rating or a vote count before the Request is pinned.
- A prize that can be paid twice, or a pin that can happen twice.
- A requester link that can run script, or a description that renders as markup.
- Any claim form, shipping address, fulfilment queue or points-to-money rate (S17).

## Constraints

- Routers live in `src/features/ad-bounties/server/` as `ads-router.ts`, `votes-router.ts` and `admin-router.ts`. Each route keeps its auth level and limit class from requirement 14.
- Route shapes and constants come from the contract, `packages/shared/contract/api/requests.ts` and `admin.ts`. The routers validate with those schema objects.
- Constants live once in the contract:
  - Request fields: `REQUEST_DESCRIPTION_MAX_CHARS` (140), `REFERENCE_ALT_MAX_CHARS` (140), `REFERENCE_IMAGE_MAX_BYTES` (262 144), `REFERENCE_IMAGE_MAX_SIDE_PX` (1024), `MAX_SLOTS` (12).
  - Drawing and duels: `MAX_AD_DURATION_MS` (35 000), `MAX_SKIP_KEYS` (20), `VOTE_MIN_DUELS` (10), `ONE_SIDED_MIN_VOTES` (10).
  - Prizes: `PRIZE_PLACES_MAX` (3), `REQUEST_ENTRY_POINTS_DEFAULT` (50), `REQUEST_ENTRY_POINTS_MAX` (200), `REQUEST_PLACE_POINTS_MAX` (500) (A34).
  - Vote points: `VOTE_POINTS` (2) and `VOTE_POINTS_DAILY_MAX` (40), from the contract economy module (A34).
- Ratings use the `openskill` package on the server only. The design records the dependency rationale.
- Tests follow `.kiro/steering/testing.md`: `*.test.ts` has no database and `*.db.test.ts` runs on compose Postgres.
- Product copy uses fictional requester names (S18) and avoids Nintendo, Microsoft and Krillion names and look-alikes (A13).
- Player-facing copy says "Request", "Doodle Requests", "drawing" and "Requested by <name>". Internal ids (`ads.*`, `ad_entries`, `campaigns`, the folder name) keep their names.
- UI work is built by Claude Opus 5.5 (S55), with tokens from `packages/shared/tokens.ts` and primitives from `src/shared/components/`.

## Requirements

### 1. Request lifecycle

_As staff, I want a Request to move through a fixed lifecycle, so that drawing, voting and pinning never overlap._

1.1 THE SYSTEM SHALL give every Request exactly one status from `draft`, `live`, `voting`, `closed` and `pinned`.
1.2 THE SYSTEM SHALL allow only forward transitions, one step at a time, and SHALL reject any other transition with `CONFLICT`.
1.3 WHEN staff call `admin.seedCampaign` with valid fields THE SYSTEM SHALL create the Request in `draft`. Required fields: description, prize list, draw start, draw end, voting end and slot count. Optional: requester name, requester link and reference picture.
1.4 IF a seeded Request breaks requirement 8 or 11 THEN THE SYSTEM SHALL reject it and store nothing.
1.5 IF the requester link is not an absolute `https` URL, or comes without a requester name, THEN THE SYSTEM SHALL reject with `BAD_REQUEST`.
1.6 IF the dates are out of order, or slots fall outside 1 to `MAX_SLOTS`, THEN THE SYSTEM SHALL reject with `BAD_REQUEST` and store nothing. In order means draw start, draw end, voting end.
1.7 THE SYSTEM SHALL move a `draft` Request to `live` only through `admin.advanceCampaign`. The clock never publishes a draft.
1.8 WHEN the draw end passes on a `live` Request THE SYSTEM SHALL move it to `voting`, so submissions close before voting opens.
1.9 WHEN the voting end passes on a `voting` Request THE SYSTEM SHALL move it to `closed` and run the close step of requirement 9. Both happen in one transaction that ends in `pinned`.
1.10 THE SYSTEM SHALL expose the time-driven transitions as one pure function `nextCampaignStatus(campaign, now)` and one cron route `GET /api/cron/campaigns`, guarded by `cronAuthorized` and answering 401 otherwise.
1.11 THE SYSTEM SHALL let staff move a Request one step early through `admin.advanceCampaign`, which takes an optional `expectedStatus`.
1.12 WHEN `expectedStatus` is given and differs from the stored status THE SYSTEM SHALL change nothing and return the stored status.
1.13 WHEN the cron route runs twice in a row THE SYSTEM SHALL change nothing the second time.
1.14 IF a transition fails midway THEN THE SYSTEM SHALL leave the Request in its previous status with nothing pinned and no prize paid.
1.15 THE SYSTEM SHALL provide `scripts/seed-campaign.ts`, which inserts one `voting` Request with 6 approved drawings by fictional players. Its mixed-side votes take each drawing past `VOTE_MIN_DUELS`.
1.16 THE seed script SHALL mark its players with `players.is_seed` and its Request with `campaigns.is_seed`. No code under `src/` SHALL read either column.
1.17 WHEN the seed script runs twice THE SYSTEM SHALL leave one seeded Request. The script SHALL refuse to run against a production or preview database.
1.18 WHILE a Request is `draft`, `admin.requests.updateDraft` SHALL replace its fields under the rules of 1.3 to 1.6; for any other status it SHALL reject with `CONFLICT` and change nothing.

### 2. Public reads

_As any visitor, I want to see open Requests and the pinned drawings, so that I know what to draw and what won._

2.1 `ads.list` SHALL be a public procedure with the `read` limit class and SHALL work with no session.
2.2 WHEN called with no Request id THE SYSTEM SHALL return every `live` and `voting` Request, newest first, and the pinned drawings of every `pinned` Request.
2.3 Each returned Request SHALL carry its id, description, reference picture, requester name, requester link, prize list, status, draw end, voting end and slot count.
2.4 WHEN called with a Request id THE SYSTEM SHALL return that Request and, if it is `pinned`, its pinned drawings in rank order.
2.5 Each pinned drawing SHALL carry its id, Request id, rank, place (1 to 3 or null), strokes, requester name and link. It SHALL also carry the artist's handle and character, and nothing else.
2.6 THE SYSTEM SHALL NOT return `draft` Requests, unpinned or hidden drawings, ratings, duel counts, vote counts, moderation states, report counts or any player id.
2.7 IF the Request id is unknown or `draft` THEN THE SYSTEM SHALL return `NOT_FOUND`.
2.8 THE SYSTEM SHALL return the same shape for an empty wall as for a full one, with empty lists.
2.9 A pinned drawing whose artist deleted their account SHALL show the handle `Unknown ghost`.
2.10 Returned strokes SHALL be the canvas-engine `Drawing` type, so the wall replays them unchanged.

### 3. Submitting a drawing

_As a linked player, I want to submit my 30-second drawing to a live Request, so that it can win._

3.1 `ads.submit` SHALL be a linked procedure with the `adSubmit` limit class, taking `{ campaignId, strokes }`.
3.2 WHEN a linked player submits a valid drawing to a `live` Request in its draw window THE SYSTEM SHALL store one entry for that player. The response holds the entry id and moderation state.
3.3 THE SYSTEM SHALL validate `strokes` with the contract schema at the boundary. It SHALL reject a drawing with no strokes or a last point after `MAX_AD_DURATION_MS`.
3.4 IF the Request is not `live`, or the time is outside its draw window, THEN THE SYSTEM SHALL reject with app code `request_not_open`.
3.5 IF the Request does not exist THEN THE SYSTEM SHALL reject with `NOT_FOUND`.
3.6 IF the player already has an entry in the Request THEN THE SYSTEM SHALL reject with `CONFLICT`. A unique constraint SHALL make two simultaneous submits store one row.
3.7 IF the caller is a guest THEN THE SYSTEM SHALL reject with app code `link_required` before reading anything (A4).
3.8 THE input schema SHALL reject any player id, rating, moderation state or pinned flag.

### 4. Duel pairing

_As a voter, I want fair duels, so that every drawing gets a real chance and none hogs the screen._

4.1 `votes.duel` SHALL be a linked procedure with the `read` limit class, taking `{ campaignId, skip? }` and returning a duel or `{ done: true }`.
4.2 WHEN the Request is `voting` and an allowed pair exists THE SYSTEM SHALL return two drawings as `{ adId, strokes }`. The duel also carries the description, reference picture and requester name.
4.3 A drawing SHALL be eligible only when it is `approved`, not hidden, and not drawn by the voter.
4.4 THE SYSTEM SHALL never offer a voter a pair they already voted on, in either order.
4.5 WHILE any approved, unhidden drawing has fewer than `VOTE_MIN_DUELS` counted duels THE SYSTEM SHALL offer only pairs that hold such a drawing.
4.6 WHILE requirement 4.5 applies THE SYSTEM SHALL prefer a pair of two drawings below `VOTE_MIN_DUELS` over a pair with one drawing at or above it.
4.7 THE SYSTEM SHALL choose the first drawing by fewest counted duels, then highest rating uncertainty σ, then at random.
4.8 THE SYSTEM SHALL choose its opponent by the same order, then by the closest rating mean mu, then at random.
4.9 THE SYSTEM SHALL prefer drawings the voter has not yet judged over drawings they have, before the orders of 4.7 and 4.8.
4.10 THE SYSTEM SHALL place the two drawings on the left and right by `duelSides(voterId, a, b)`, a hash that splits pairs about evenly between the two sides.
4.11 WHEN the caller passes `skip` (up to `MAX_SKIP_KEYS` pair keys) THE SYSTEM SHALL avoid those pairs unless nothing else is allowed. Skips SHALL NOT be stored.
4.12 WHEN no allowed pair remains for the voter THE SYSTEM SHALL return `{ done: true }`.
4.13 IF the Request is not `voting` THEN THE SYSTEM SHALL reject with app code `request_not_open`; IF it does not exist THEN `NOT_FOUND`.
4.14 THE duel SHALL carry no artist, rating, duel count, vote count or player id.

### 5. Casting a vote

_As a linked voter, I want my pick counted once, so that nobody can stuff the ballot._

5.1 `votes.cast` SHALL be a linked procedure with the `vote` limit class, taking `{ campaignId, winnerId, loserId }`.
5.2 WHEN the pair is eligible under 4.3 and 4.4 and the Request is `voting` THE SYSTEM SHALL store one vote in one transaction.
5.3 The stored vote SHALL hold the pair in canonical order (lower id first), the winner, the session voter and the winner's side from `duelSides`.
5.4 THE SYSTEM SHALL derive the side on the server and SHALL NOT accept a side from the client.
5.5 WHEN a vote is stored THE SYSTEM SHALL update both drawings' live rating by one OpenSkill duel in the same transaction.
5.6 THE unique constraint `(voter_id, ad_low_id, ad_high_id)` SHALL make simultaneous casts of one pair store one vote and update ratings once. The loser of the race SHALL receive `CONFLICT`.
5.7 IF `winnerId` equals `loserId`, or either drawing is ineligible under 4.3, THEN THE SYSTEM SHALL reject with `BAD_REQUEST` and change nothing.
5.8 IF the Request is not `voting` THEN THE SYSTEM SHALL reject with app code `request_not_open`.
5.9 THE SYSTEM SHALL lock the two drawing rows in id order, so overlapping votes neither deadlock nor lose an update.
5.10 THE SYSTEM SHALL return `{ ok: true }` and no ratings.
5.11 WHEN a vote is stored THE SYSTEM SHALL record one `vote` analytics event with the Request id and no drawing id. A failed capture SHALL NOT fail the vote.
5.12 THE SYSTEM SHALL accept at most `VOTE_CAP_PER_REQUEST` (15) votes per voter per Request, and only on pairs the server issued to that voter. Votes are no longer unlimited.
5.13 WHEN `votes.duel` returns a pair THE SYSTEM SHALL record it as issued to that voter with an `issued_at` time. An issue SHALL expire 1 hour after `issued_at`.
5.14 IF the pair is not issued to the voter, or its issue has expired, THEN `votes.cast` SHALL reject with error code `PAIR_NOT_ISSUED` and change nothing.
5.15 IF the voter already has `VOTE_CAP_PER_REQUEST` votes in the Request THEN `votes.cast` SHALL reject with error code `VOTE_CAP_REACHED` and change nothing. WHEN the voter has reached the cap THE SYSTEM SHALL answer `votes.duel` with `{ done: true }`.

### 6. Ratings and ranking

_As a player, I want a ranking that rewards steady wins, so that a lucky streak cannot top it._

6.1 THE SYSTEM SHALL rate drawings with OpenSkill, starting each drawing at the library's default rating (mu 25, σ 25/3).
6.2 THE SYSTEM SHALL provide a pure function `rateDuel(winner, loser)` that returns both new ratings from one OpenSkill duel.
6.3 After any duel, the winner's mu SHALL not fall, the loser's mu SHALL not rise, and neither σ SHALL grow.
6.4 For any sequence of duels, every mu and σ SHALL be a finite number and every σ SHALL stay above 0.
6.5 THE SYSTEM SHALL provide a pure function `replayVotes(entries, votes, seed)`. It replays the counted votes in `REPLAY_ORDERS` seeded orders and averages the ratings, so vote order does not matter.
6.6 A drawing's counted duels SHALL be its votes, excluding the votes dropped by requirement 7.
6.7 THE SYSTEM SHALL score a drawing by the conservative score mu − 2σ.
6.8 THE ranking SHALL list only drawings with at least `VOTE_MIN_DUELS` counted duels.
6.9 THE ranking SHALL order by conservative score descending, then earlier submit time, then lower id, so the order is total and repeatable.

### 7. One-sided voters

_As the team, I want button mashing ignored, so that a voter who always taps one side changes nothing._

7.1 WHEN a voter has `ONE_SIDED_MIN_VOTES` or more votes in a Request, all won by one side, THE SYSTEM SHALL drop all those votes (A7).
7.2 A voter with fewer than `ONE_SIDED_MIN_VOTES` votes, or with at least one winner on each side, SHALL keep every vote.
7.3 THE SYSTEM SHALL apply the rule when it counts duels for pairing and when it ranks at close.
7.4 THE SYSTEM SHALL keep dropped votes stored, so the voter still never sees the same pair again.
7.5 THE SYSTEM SHALL provide the rule as one pure function `oneSidedVoters(votes)` that returns the set of dropped voter ids.

### 8. Prizes

_As a requester, I want each Request to say what it pays, so that players know why to draw and nothing ships._

8.1 Every Request SHALL hold a prize list with entry points and 1 to `PRIZE_PLACES_MAX` places.
8.2 Entry points SHALL be an integer from 0 to `REQUEST_ENTRY_POINTS_MAX`, with default `REQUEST_ENTRY_POINTS_DEFAULT` in the request form.
8.3 Each place SHALL hold its place number, a cosmetic id from the catalogue, and optional points from 1 to `REQUEST_PLACE_POINTS_MAX`.
8.4 Place numbers SHALL run from 1 without gaps. The request form defaults to 3 places (A32).
8.5 IF a place names a cosmetic outside the catalogue, or places outnumber slots, THEN THE SYSTEM SHALL reject the Request with `BAD_REQUEST`.
8.6 WHEN a drawing first becomes `approved` and entry points are above 0 THE SYSTEM SHALL pay them through `earnPlayPoints`. The reason is `ad_approved` and the ref key `<ad id>`.
8.7 Points SHALL never buy or unlock a place cosmetic, and THE SYSTEM SHALL implement no claim route or winner contact.

### 9. Closing and pinning

_As an artist, I want winners pinned and paid once, so that the wall and my points are right._

9.1 WHEN a Request closes THE SYSTEM SHALL replay its counted votes with `replayVotes`, seeded by the Request id. It SHALL store each drawing's final mu and σ.
9.2 THE SYSTEM SHALL pin the first `slots` drawings of the ranking and set their ranks 1 to n.
9.3 A drawing outside the ranking SHALL NOT be pinned, so a slot can stay empty.
9.4 THE SYSTEM SHALL give place n of the prize list to the drawing ranked n. A place with no ranked drawing SHALL pay nothing.
9.5 WHEN a drawing wins a place THE SYSTEM SHALL give its artist the place cosmetic. That is one inventory row with source `campaign` and no ledger charge.
9.6 WHEN a place has points THE SYSTEM SHALL pay them through `earnPlayPoints` with reason `ad_place` and ref key `<ad id>`.
9.7 WHEN the close step runs again for a Request THE SYSTEM SHALL add no second inventory row and no second ledger row.
9.8 THE SYSTEM SHALL end in `pinned` after the close step, also when nothing is pinned.
9.9 IF staff hide a pinned drawing THEN THE SYSTEM SHALL remove it from `ads.list`, promote no other drawing and take back no prize.
9.10 Pinned drawings SHALL be kept forever. Unpinned drawings follow the platform's 90-day retention.
9.11 WHEN a Request closes THE SYSTEM SHALL pay each voter `VOTE_POINTS` (2) per counted vote in that Request through `earnPlayPoints`, with reason `ad_vote` and ref key `<campaign id>` (S29, A34).
9.12 Votes dropped by requirement 7 SHALL pay nothing, and a voter with no counted vote SHALL get no ledger row.
9.13 THE vote credit SHALL count toward the `vote` Cap_Group of `VOTE_POINTS_DAILY_MAX` (40) on the UTC day of the close, so a voter is paid only the part up to the cap.
9.14 WHEN the close step runs again THE SYSTEM SHALL pay no vote twice, because the ref key is unique per voter and Request.

### 10. Moderation

_As the team, I want every drawing screened before voting, so that unsafe drawings never reach the wall._

10.1 THE SYSTEM SHALL pass every new drawing through one function `moderateAd(entry)` inside `ads.submit`, returning `approved`, `pending` or `rejected`.
10.2 THE `moderateAd` function SHALL render the strokes to a PNG on the server and call the OpenAI omni-moderation endpoint.
10.3 THE `moderateAd` function SHALL return `rejected` for a flagged drawing, `approved` for a clean one, and `pending` when the call fails or times out.
10.4 THE SYSTEM SHALL provide `admin.approveAd` and `admin.rejectAd`, which move a `pending` drawing to `approved` or `rejected`. Any other source state SHALL reject with `CONFLICT`.
10.5 `admin.hideAd` SHALL set a drawing to `hidden` from any state and SHALL be repeatable without error.
10.6 `ads.report` SHALL accept only a linked account and store one report per reporter and drawing. It SHALL reject a report on a drawing that is not approved in a `voting` or `pinned` Request.
10.7 WHEN a drawing's report count reaches `REPORT_AUTO_HIDE_THRESHOLD` (3, A5) THE SYSTEM SHALL hide it in the same transaction.
10.8 `admin.reviewReports` SHALL list every reported drawing and every `pending` drawing, with its `campaignId`, report count, `latestReportAt`, state and strokes, most reported first, then oldest first, one cursor page at a time.
10.11 `admin.restoreAd` SHALL move a drawing hidden by reports back to `approved`; any other source state SHALL reject with `CONFLICT`.
10.9 THE SYSTEM SHALL read the OpenAI key only through `~/shared/config/env` and SHALL send the moderation service only one image per call.
10.10 Every admin route SHALL answer `NOT_FOUND` to a non-admin and SHALL write its audit row as admin-access defines.

### 11. Description and reference picture

_As a requester, I want every Request to say what to draw and optionally show an example, so that players draw something useful._

11.1 THE SYSTEM SHALL require a description: plain text, trimmed, one line, 1 to `REQUEST_DESCRIPTION_MAX_CHARS` code points, with no control characters.
11.2 THE SYSTEM SHALL return and render the description as text only, never as markup.
11.3 WHERE a Request has a reference picture THE SYSTEM SHALL store its bytes in Postgres with a content type. Its alt text has 1 to `REFERENCE_ALT_MAX_CHARS` characters.
11.4 THE SYSTEM SHALL accept only PNG, JPEG or WebP, decided from the file's own bytes, with at most `REFERENCE_IMAGE_MAX_BYTES` bytes and `REFERENCE_IMAGE_MAX_SIDE_PX` pixels a side.
11.5 IF the picture breaks 11.3 or 11.4 THEN THE SYSTEM SHALL reject the Request with app code `reference_image_invalid` and store nothing.
11.6 THE SYSTEM SHALL moderate the picture with omni-moderation before storing anything.
11.7 IF moderation flags the picture THEN THE SYSTEM SHALL reject with app code `moderation_flagged` and the message `That picture was flagged by moderation`, storing nothing.
11.8 IF the moderation call fails or times out THEN THE SYSTEM SHALL reject with app code `moderation_unavailable` and store nothing, so staff retry.
11.9 THE SYSTEM SHALL serve a stored picture from the app's own domain at `GET /api/requests/[id]/reference`, with its content type, `nosniff` and a long cache lifetime.
11.10 THE picture route SHALL answer 404 for a `draft` Request, an unknown id or a Request with no picture.
11.11 THE `ads.list` and `votes.duel` responses SHALL return `referenceImage` as `{ url, alt }` or null, where `url` is a same-origin path, never bytes or a content type.
11.12 THE reference picture SHALL be display only. It SHALL NOT reach the CNN, the recorder or `ads.submit`, and players never upload images.

### 12. Board and Request screens

_As a player, I want the open Requests first and the picture beside my canvas, so that I can pick one and draw it well._

12.1 `/board` SHALL show the open Requests (`live` and `voting`) as its main column, ordered by time left, soonest first.
12.2 Each open Request card SHALL show a large reference picture, the description and "Requested by <name>" when present. It also shows the prize list, time left and one primary action.
12.3 The primary action SHALL read "Draw it" for a `live` Request and "Vote" for a `voting` one.
12.4 A Request with no picture SHALL show a plain crayon frame of the same size in its place, so the layout never shifts.
12.5 The pinned wall SHALL be a secondary section after the open Requests, styled as the cork board of the home page.
12.6 WHEN the wall has no pinned drawing THE wall SHALL show the house card (adblock-monetisation 2.4).
12.7 A pinned drawing SHALL replay on hover and on keyboard focus, and SHALL show its final frame under `prefers-reduced-motion`.
12.8 WHEN no Request is open THE main column SHALL say so and point to the pinned wall.
12.9 The Request page `/board/[campaign]` SHALL show the reference picture large, the description and the requester. It also shows the prize list, time left and the phase's action.
12.10 The draw screen SHALL show the reference picture large beside the canvas from 1024 px wide, and above the canvas below that width.
12.11 On a phone the picture SHALL collapse to a thumbnail with a "Show picture" toggle once drawing starts, so the canvas stays in view.
12.12 WHEN a Request is `live` its page SHALL say "Voting opens when drawing closes" with the time left until then.
12.13 Prize copy SHALL name points as points and cosmetics by their catalogue names, and SHALL never imply cash or physical goods.
12.14 Every screen SHALL have ready, loading, empty and error states, keyboard access and accessible names. It SHALL pass axe at 375 px and 1440 px in Light and Dark.

### 13. Vote screen

_As a voter, I want to see what was asked and how voting works, so that I judge fairly and trust the result._

13.1 The vote screen SHALL show the reference picture and the description beside the two drawings from 1024 px wide, and above them below that width.
13.2 The vote screen SHALL show the two drawings side by side from 640 px wide, and stacked below that width.
13.3 The vote screen SHALL show a "How voting works" note, open on a player's first visit and collapsible after.
13.4 The note SHALL say, in plain words, that sides are random and you never see your own drawing or the same pair twice.
13.5 The note SHALL also say that every drawing gets `VOTE_MIN_DUELS` duels before any gets more, and that a few lucky wins cannot top the ranking.
13.6 The note SHALL also say that votes from someone who always taps the same side do not count.
13.7 The note SHALL read `VOTE_MIN_DUELS` from the contract, never a hard-coded number.
13.8 The vote screen SHALL show how many duels the player judged this visit. WHEN the pool runs out it SHALL show a done state with a way back.
13.9 A double tap on a drawing SHALL send one `votes.cast` call, and a `CONFLICT` answer SHALL move to the next duel.
13.10 The vote screen SHALL never show an artist, a rating or a count of votes, in the page, the props or the story data.
13.11 The note SHALL also say that each counted vote earns `VOTE_POINTS` points when the Request closes, up to `VOTE_POINTS_DAILY_MAX` a day, with both numbers read from the contract.

### 14. Access and limits

_As the operator, I want each route's access and limit fixed, so that the platform floor holds._

14.1 THE SYSTEM SHALL implement exactly these routes with these levels and limit classes:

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

14.2 THE SYSTEM SHALL apply auth first and the limit second, and a rejected call SHALL run no body code.
14.3 IF a caller exceeds a limit THEN THE SYSTEM SHALL reject with `TOO_MANY_REQUESTS`.
14.4 Every input SHALL be a strict object with uuid ids, so unknown fields are rejected.

### 15. Requirements on the platform schema

This spec changes `src/server/db/schema.ts` only through its own tickets, with `make db-generate`.

15.1 `campaigns` SHALL hold `id`, `description`, `requester_name`, `link`, `entry_points`, `slots`, `starts_at`, `ends_at`, `voting_ends_at`, `status` and `is_seed`. Only `requester_name` and `link` are nullable, and `link` is null when `requester_name` is.
15.2 A table `campaign_places (campaign_id, place, cosmetic_id, points)` SHALL hold the places, with primary key `(campaign_id, place)`, place 1 to `PRIZE_PLACES_MAX` and nullable positive points.
15.3 A table `campaign_images (campaign_id, content_type, bytes, alt_text, created_at)` SHALL hold the picture, keyed by `campaign_id` with cascade delete and a byte-size check. List queries SHALL NOT select `bytes`.
15.4 `ad_entries` SHALL hold `id`, `campaign_id`, `player_id`, `strokes`, `moderation_state`, `mu`, `sigma`, `pinned`, `pin_rank`, `place`, `created_at` and a unique `(campaign_id, player_id)`.
15.5 `votes` SHALL hold `campaign_id`, `voter_id`, `ad_low_id`, `ad_high_id`, `winner_id`, `winner_side` (`left` or `right`) and `created_at`, with unique `(voter_id, ad_low_id, ad_high_id)`.
15.6 `ad_reports (ad_id, reporter_id, created_at)` SHALL have unique `(ad_id, reporter_id)`.
15.7 Votes SHALL live until the Request's voting end plus 30 days.
15.8 The ledger reasons SHALL include `ad_approved`, `ad_place` and `ad_vote`.

## Assumptions

1. **Publishing is a staff action.** A draft is unfinished, so a clock alone never exposes it.
2. **One drawing per player per Request.** It stops a player filling the pool and bounds the prizes.
3. **Slots between 1 and 12.** The wall is a fixed grid; one constant changes it.
4. **The server rejects drawings that run past 35 s.** The 30 s round is a client timer; 5 s of grace covers latency.
5. **Skips are client state.** The client sends recent pair keys so it does not see a skipped pair again this visit.
6. **A failed drawing moderation gives `pending`.** When the free service is down, staff decide. Seeded demo drawings are inserted as approved.
7. **A failed picture moderation rejects the Request.** Staff can retry at once, and a Request has no `pending` state.
8. **Sides come from a hash of the voter and the pair.** The server needs no store of issued duels to know which side won.
9. **Live ratings are a cache.** Pairing reads the cached mu and σ. The close step replays the counted votes, so dropped votes never reach the final ranking.
10. **Pinned and placed drawings come from the ranking only.** A drawing below `VOTE_MIN_DUELS` is never pinned, even when slots stay empty (S62).
11. **Entry points default to 50; place points are off by default.** This matches A32. Staff set place points per Request.

## Open questions

Each has a default that the design and tasks follow.

1. **How strict is "no entry repeats for a voter"?** Default: a voter never sees the same pair twice. Pairing prefers drawings they have not judged (4.9). Alternative: a voter never sees any drawing twice, which caps their duels at half the pool.
2. **What if every drawing below `VOTE_MIN_DUELS` is the voter's own or already judged by them?** Default: that voter gets `{ done: true }` until others catch up. Alternative: let them judge drawings at the minimum.
3. **What if voting ends before drawings reach `VOTE_MIN_DUELS`?** Default: they stay unranked and their slots stay empty (assumption 10). Alternative: rank them below the ranked drawings.
4. **Hiding a pinned drawing: promote the next drawing?** Default: no; the slot stays empty and its prizes stay paid (9.9).
5. **Length of the voting phase.** Default: staff set it per Request; the seed uses 48 hours.
