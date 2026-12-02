# Design: Doodle Requests and Billboard

Requirements: `.kiro/specs/ad-bounties/requirements.md`. Numbers like 5.3 refer to it. `ABD` means `src/features/ad-bounties`.

## Approaches

### Request lifecycle: who moves the status

| Approach                                                                                                          | Trade-off                                                                                      |
| ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| A. Derive status from the clock only                                                                              | Nothing to drift, but Draft and a staff-published start cannot be expressed                    |
| B. Stored status, moved only by cron                                                                              | Simple, but no scheduler is registered, so the demo could not move a Request                   |
| C. Stored status; one pure `nextCampaignStatus(campaign, now)` used by the cron route and `admin.advanceCampaign` | One column and one admin route. Both callers and the unit tests share one function. **Chosen** |

The close step runs inside the `voting` to `closed` transition, so a Request is never `closed` without its winners pinned (1.14).

### Ratings: when they change

| Approach                                                                                 | Trade-off                                                                                                              |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| A. Update stored ratings on every vote and rank from them                                | One write path, but a one-sided voter's dropped votes (7.1) are already baked into the ratings and cannot be taken out |
| B. Replay the vote log on every duel request                                             | One source of truth, but each `votes.duel` replays thousands of votes                                                  |
| C. Update a cached mu and σ on every vote for pairing; replay the counted votes at close | Pairing stays one cheap query. The final ranking comes from the log, so dropped votes never count. **Chosen**          |

Both paths call the same pure `rateDuel`. It uses the library's default Plackett-Luce model with `tau: 0`, because a drawing's quality does not drift, so σ only shrinks.

An online rating weighs early duels most, because σ is large then. A drawing that wins its first 3 duels by luck keeps much of that lift, even after 200 duels. So `replayVotes` replays the counted votes in `REPLAY_ORDERS` (10) shuffled orders and averages mu and σ. The shuffles are seeded by the Request id, so the result is repeatable. A prototype run of the lucky-win simulation below moved the lucky drawing from as high as 8th of 20 to never above 12th.

### Knowing which side won

The one-sided rule (7.1) needs the side the winner sat on, and the client must not supply it (5.4).

| Approach                                                        | Trade-off                                                                                   |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| A. The client sends the side with the vote                      | No server state, but a client can report any side                                           |
| B. Store every issued duel and look it up on cast               | Exact, but one more table and a cleanup job for unanswered duels                            |
| C. Signed duel token returned by `votes.duel`                   | Exact and stateless, but a new secret and a contract change to `votes.cast`                 |
| D. Sides from a hash of the voter id and the pair (`duelSides`) | No table, no secret, no contract change. The server recomputes the side on cast. **Chosen** |

The hash is not secret. A script that reads the source can predict sides, but such a script can vote at random anyway. The rule targets button mashing, and a masher's taps all land on one computed side.

### Duel pairing

Picked a two-phase rule. While any approved drawing sits below `VOTE_MIN_DUELS`, every duel holds at least one such drawing (4.5). After that, pairing favours high σ and close mu, which is where a duel teaches the ranking most. A pure random pick is left out: it leaves a long tail of unseen drawings. A full schedule is left out: it needs per-voter state.

## Dependency: `openskill`

- Package: `openskill` (openskill.js by Philihp Busby), MIT licence, version 5. It implements the Weng-Lin Bayesian rating, a TrueSkill-style model without the TrueSkill patent.
- Why: it gives each drawing a mean and an uncertainty, so few votes still give an order. σ steers pairing, and mu − 2σ resists lucky streaks (S62).
- Size: about 190 KB unpacked, with `ramda`, `sort-unwind` and two `@stdlib` math packages. It runs on the server only, so it adds nothing to the browser bundle.
- Alternatives: a hand-written Elo has no uncertainty; a hand-written Glicko or TrueSkill is more code to test than one maintained package.
- The pull request that adds it repeats this rationale (AGENTS.md dependency rule). Renovate keeps it current.

## Where the code goes

Routers stay thin. Rules sit in pure files that the unit project tests without a database.

| Path                                           | Responsibility                                                                                                               | DB? |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | --- |
| `ABD/lib/lifecycle.ts`                         | `CampaignStatus`, `STATUS_ORDER`, `canAdvance`, `nextCampaignStatus`                                                         | no  |
| `ABD/lib/ratings.ts`                           | `START_RATING`, `CONSERVATIVE_SIGMAS`, `REPLAY_ORDERS`, `rateDuel`, `replayVotes`, `conservativeScore` (imports `openskill`) | no  |
| `packages/shared/contract/random.ts`           | `fnv1a32`, `seededRandom`, moved from daily-dig `run/view.ts` so pairing, replay and daily-dig share one generator           | no  |
| `ABD/lib/side-bias.ts`                         | `oneSidedVoters`, `countedDuels`                                                                                             | no  |
| `ABD/lib/pairing.ts`                           | `canonicalPair`, `pairKey`, `duelSides`, `pickDuel`                                                                          | no  |
| `ABD/lib/ranking.ts`                           | `rankEntries`, `pickWinners`                                                                                                 | no  |
| `ABD/lib/request-fields.ts`                    | `parseDescription`, `sniffImage`                                                                                             | no  |
| `ABD/lib/client-rules.ts`                      | `appendSkipKey`, `castOutcome`, `slotSizeForRank`, `formatPrizes`                                                            | no  |
| `ABD/server/moderation.ts`                     | `moderateAd`, `moderateImage`, `REPORT_AUTO_HIDE_THRESHOLD`                                                                  | no  |
| `ABD/server/campaigns.ts`                      | `seedCampaign`, `advanceCampaign`, `runCampaignTransitions`, `closeCampaign`                                                 | yes |
| `ABD/server/ads.ts`                            | `listBillboard`, `submitAd`, `reportAd`                                                                                      | yes |
| `ABD/server/votes.ts`                          | `getDuel`, `castVote`                                                                                                        | yes |
| `ABD/server/admin.ts`                          | `approveAd`, `rejectAd`, `hideAd`, `reviewReports`                                                                           | yes |
| `ABD/server/{ads,votes,admin}-router.ts`       | Route bodies calling the services above                                                                                      | no  |
| `src/app/api/cron/campaigns/route.ts`          | `GET`, guarded by `cronAuthorized`, calls `runCampaignTransitions`                                                           | yes |
| `src/app/api/requests/[id]/reference/route.ts` | `GET`, serves the stored picture                                                                                             | yes |
| `scripts/seed-campaign.ts`                     | The demo Request with drawings and votes                                                                                     | yes |
| `ABD/index.ts`                                 | Barrel: pure client-safe names above `// UI exports`, screens below. Never `ratings.ts` or anything in `server/`             | no  |

## Lifecycle

```mermaid
stateDiagram-v2
    [*] --> draft: admin.seedCampaign
    draft --> live: admin.advanceCampaign
    live --> voting: draw end passes, or admin.advanceCampaign
    voting --> closed: voting end passes, or admin.advanceCampaign
    closed --> pinned: same transaction, closeCampaign
    pinned --> [*]
```

`nextCampaignStatus` returns the next status only when the clock allows it, and never for `draft`. `closed` is never stored on its own. Each Request moves in its own transaction, so one failure does not stop the others.

## Voting flow

```mermaid
sequenceDiagram
    participant V as Linked voter
    participant S as votes router
    participant D as Postgres
    V->>S: votes.duel {campaignId, skip}
    S->>D: Request, approved entries (mu, sigma), this Request's votes (voter, pair, side)
    S->>S: oneSidedVoters, countedDuels, pickDuel, duelSides
    S-->>V: {left, right, description, referenceImage, requesterName}
    V->>S: votes.cast {campaignId, winnerId, loserId}
    S->>D: tx: Request for share, check entries, insert vote with winner_side
    S->>D: lock both entries by id, rateDuel, update mu and sigma
    Note over S,D: voting end passes
    S->>D: tx: replayVotes over counted votes, rankEntries, pickWinners
    S->>D: pin ranks, set places, inventory rows, earnPoints ad_place
```

## Pairing rule

`pickDuel` takes every approved, unhidden entry with its counted duels and cached mu and σ. It also takes the voter's voted pair keys, the skip keys and an injected `random`.

1. Eligible entries: not drawn by the voter. Allowed pairs: two different eligible entries whose pair key the voter has not voted.
2. Phase: some approved entry, the voter's own included, may have fewer than `VOTE_MIN_DUELS` counted duels. Then keep only pairs that hold such an entry (4.5).
3. Skips: drop skipped pairs unless no pair would remain (4.11). No pair left gives `null`, which the router returns as `{ done: true }`.
4. First entry: sort the entries in the remaining pairs by below-minimum first, unseen by this voter first, fewest counted duels, highest σ, then `random`.
5. Opponent: among the first entry's partners, sort by the same keys, then smallest gap in mu, then `random` (4.6 to 4.9).
6. Sides: `duelSides(voterId, first, opponent)`.

`duelSides` hashes `${voterId}:${low}:${high}` with `fnv1a32` from the contract. The top bit decides whether `low` sits on the left. The same voter and pair always get the same sides, in either argument order.

`oneSidedVoters` groups the Request's votes by voter. A voter with at least `ONE_SIDED_MIN_VOTES` votes and one distinct `winner_side` is dropped. `countedDuels` counts each entry's votes from the remaining voters. Pools are small (dozens to a few hundred entries), but `getDuel` still reads only the vote columns it needs and fetches strokes for the two chosen drawings alone.

Votes are capped at 15 per voter per Request (5.12) and only on pairs the server issued (5.13 to 5.15). `getDuel` stores each issued pair with `issued_at` in the vote issue table, and `castVote` checks the cap and the issue inside its transaction. An issue older than 1 hour is ignored. This replaces approach D's "no table" property for the cast check only; sides still come from `duelSides`.

## Ranking and close

- `conservativeScore(r) = r.mu - CONSERVATIVE_SIGMAS * r.sigma`, with `CONSERVATIVE_SIGMAS = 2`.
- `rankEntries` keeps entries with at least `VOTE_MIN_DUELS` counted duels and orders them by score descending, `createdAt` ascending, id ascending. Ids compare with `<` to match Postgres byte order.
- `pickWinners(ranked, slots, places)` returns the first `min(slots, ranked.length)` as pinned, and pairs place n with the ranked entry n while one exists.
- `closeCampaign(tx, id)` locks the Request `for update`, loads entries and votes, runs `oneSidedVoters`, `replayVotes` and `rankEntries`, then writes final mu, σ, `pinned`, `pin_rank` and `place`. It inserts inventory rows `on conflict do nothing`, pays place points with `earnPlayPoints` (ref key = ad id, so a rerun adds nothing), pays vote points, and sets `pinned`.
- Vote points: for each voter not in `oneSidedVoters`, `earnPlayPoints(tx, { playerId: voter, source: "ad_vote", amount: VOTE_POINTS * counted, refKey: campaignId })`. `counted` is that voter's votes in the Request. The `vote` Cap_Group stops the credit at `VOTE_POINTS_DAILY_MAX` for the day.

## Prizes

| Prize          | Stored as                                            | Paid when                                  | Ledger                                           |
| -------------- | ---------------------------------------------------- | ------------------------------------------ | ------------------------------------------------ |
| Entry points   | `campaigns.entry_points` (0 to 200, form default 50) | A drawing first becomes `approved`         | `ad_approved`, ref key ad id, skipped at 0       |
| Place cosmetic | `campaign_places.cosmetic_id` for places 1 to 3      | Close, to the drawing ranked at that place | none; one inventory row, source `campaign`       |
| Place points   | `campaign_places.points`, nullable, 1 to 500         | Close, with the place cosmetic             | `ad_place`, ref key ad id                        |
| Vote points    | `VOTE_POINTS` (2) per counted vote, in code          | Close, to each voter with counted votes    | `ad_vote`, ref key campaign id; at most 40 a day |

The wire shape is `prizes: { entryPoints: number; places: { place: number; cosmeticId: string; points: number | null }[] }`. The seeded fictional Requests use the Request rewards of `docs/design/cosmetics.md`. Grave Grounds Coffee gives Espresso Auger, Bonebreak Bikes gives Spoke Pick and Mothball Laundromat gives Suds Scoop. Each gives its reward to places 1 to 3. `formatPrizes(prizes, catalogue)` turns the list into the lines the screens show, such as "50 points for every approved drawing" and "1st: Espresso Auger + 300 points".

## Description and reference picture

| Choice             | Pick                                                                                                                                 | Why                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Description        | `campaigns.description`, parsed by the contract schema and `parseDescription`, rendered as a text node                               | One field, one limit; React escapes it                                       |
| Picture storage    | `campaign_images` with a `bytea` column, one row per Request                                                                         | Keeps bytes out of list queries; no storage bucket in the stack              |
| Picture checks     | `sniffImage` reads magic bytes and pixel size from the PNG, JPEG and WebP headers                                                    | The claimed type is untrusted; header parsing is short and pure              |
| Picture delivery   | `GET /api/requests/[id]/reference`, stored `Content-Type`, `X-Content-Type-Options: nosniff`, `Cache-Control: public, max-age=86400` | First-party URL (adblock-monetisation 1.1); `nosniff` stops content sniffing |
| Picture moderation | `moderateImage` before the insert; flagged is `moderation_flagged`, a failed call is `moderation_unavailable`                        | Staff can retry at once                                                      |

`admin.seedCampaign` runs the contract schema, decodes the base64, runs `sniffImage`, runs `moderateImage`, then inserts `campaigns`, `campaign_places` and `campaign_images` in one transaction. Any failure before the transaction leaves no row.

## Screens

Every screen uses the draw-mode header (`ModeHeader mode="draw"`) and the crayon primitives. Copy follows S58. The admin Requests screen and the request form belong to admin-console Requirement 4, and the moderation queue to Requirement 5. That spec replaces the `admin-ad-*` components and the `/admin` page in this feature.

### `/board`

| Width        | Layout                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------- |
| Below 700 px | One column: open Request cards stacked, then the pinned wall                                |
| 700–1179 px  | Open Request cards in 2 columns, then the pinned wall full width                            |
| 1180 px up   | Open Request cards in 3 columns inside a 1440 px max width, then the pinned wall full width |

- `RequestCard` (new): the reference picture at 4:3 on a paper frame, filling the card width. Below it: the description as the card heading, `RequesterLine`, the prize lines, the time left and one `CrayonLink` ("Draw it" or "Vote"). Without a picture, the same 4:3 frame shows a crayon "?" doodle and no alt text.
- `CorkBoard` (new, `src/shared/components/crayon/cork-board.tsx`): the cork panel, wooden frame and posts lifted out of the home page `NoticeBoard`. The home board and the pinned wall both render it, so the look has one source.
- The pinned wall: `CorkBoard` titled "Pinned on the wall", holding `BillboardGrid`. A place 1 to 3 drawing shows a crayon ribbon with its place. An empty wall renders `<AdSlot slot="board-wall" drawing={null} />` from app-shell-and-comfort, which shows the house card.
- `RequestScreen` holds the header and a single content column. Delete `CampaignStrip` and `RequestsWorkspace`.

### Request page, draw screen and vote screen

| Width        | Request page                                    | Draw screen                                                                                 | Vote screen                                               |
| ------------ | ----------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Below 640 px | Picture full width, then details and the action | Picture above the canvas; after Start it collapses to a 64 px thumbnail with "Show picture" | Picture and description above; drawings stacked           |
| 640–1023 px  | Same as the phone, picture capped at 560 px     | Picture above the canvas at up to 320 px tall                                               | Picture above; drawings side by side                      |
| 1024 px up   | Picture left at 480 px, details right           | Picture column left at 360 to 440 px, sticky; canvas right                                  | Picture and description column left at 320 px; duel right |

- `RequestDetail` (replaces `CampaignPanel`): picture, description, requester, prize lines, time left, the phase action, and "Voting opens when drawing closes" while `live`.
- `ReferencePicture` (new): one component for all three screens, with `size` `large` or `thumb` and the given `alt`. The "Show picture" toggle is a `Button` with `aria-expanded`.
- `HowVotingWorks` (new): a disclosure on the vote screen. It is open on the first visit, remembered in `localStorage` under `oddsketch.howVotingWorks.seen`. Copy, with the numbers from `VOTE_MIN_DUELS`, `VOTE_POINTS` and `VOTE_POINTS_DAILY_MAX`:
  - "Sides are shuffled, and you never see your own drawing or the same pair twice."
  - "Every drawing gets 10 duels before any drawing gets more."
  - "The ranking counts steady wins, so a few lucky wins cannot reach the top."
  - "If someone taps the same side every time, none of their votes count."
  - "Each counted vote earns 2 points when the Request closes, up to 40 a day."

## Interfaces

```ts
// packages/shared/contract/api/requests.ts (additions)
export const VOTE_MIN_DUELS = 10;
export const ONE_SIDED_MIN_VOTES = 10;
export const PRIZE_PLACES_MAX = 3;
export const REQUEST_ENTRY_POINTS_DEFAULT = 50;
export const REQUEST_ENTRY_POINTS_MAX = 200;
export const REQUEST_PLACE_POINTS_MAX = 500;
export const requestPrizesSchema: z.ZodType<{
  entryPoints: number;
  places: { place: number; cosmeticId: string; points: number | null }[];
}>; // places 1..n without gaps, n in 1..PRIZE_PLACES_MAX
// requestSchema: rewardCosmeticId is replaced by prizes. pinnedDrawingSchema: rewardCosmeticId is replaced by place (1..3 | null).
// admin.ts seedCampaignInputSchema: rewardCosmeticId is replaced by prizes, refined so places.length <= slots.

// ABD/lib/ratings.ts
export type Rating = { mu: number; sigma: number };
export const START_RATING: Rating;              // openskill rating(): mu 25, sigma 25 / 3
export const CONSERVATIVE_SIGMAS = 2;
export function rateDuel(winner: Rating, loser: Rating): { winner: Rating; loser: Rating }; // rate([[winner], [loser]], { tau: 0 })
export const REPLAY_ORDERS = 10;
export function replayVotes(
  entryIds: readonly string[],
  votes: readonly { id: number; winnerId: string; loserId: string }[],
  seed: string,                                 // the Request id
): Map<string, Rating>;                         // sorts by id, then averages REPLAY_ORDERS seeded shuffles
export function conservativeScore(r: Rating): number;

// ABD/lib/side-bias.ts
export type SidedVote = { voterId: string; adLowId: string; adHighId: string; winnerSide: "left" | "right" };
export function oneSidedVoters(votes: readonly SidedVote[]): Set<string>;
export function countedDuels(votes: readonly SidedVote[], dropped: ReadonlySet<string>): Map<string, number>;

// ABD/lib/pairing.ts
export function canonicalPair(a: string, b: string): { low: string; high: string };
export function pairKey(a: string, b: string): string; // `${low}:${high}`
export function duelSides(voterId: string, a: string, b: string): { left: string; right: string };
export function pickDuel(input: {
  entries: readonly { id: string; playerId: string; duels: number; mu: number; sigma: number }[];
  voterId: string;
  voted: ReadonlySet<string>;   // pair keys this voter voted, dropped votes included
  skip: ReadonlySet<string>;
  minDuels: number;             // VOTE_MIN_DUELS
  random: () => number;
}): { left: string; right: string } | null;

// ABD/lib/ranking.ts
export type RankableEntry = { id: string; mu: number; sigma: number; duels: number; createdAt: Date };
export function rankEntries<T extends RankableEntry>(entries: readonly T[], minDuels: number): T[];
export function pickWinners<T extends RankableEntry>(
  ranked: readonly T[],
  slots: number,
  places: readonly { place: number; cosmeticId: string; points: number | null }[],
): { pinned: T[]; placed: { entry: T; place: number; cosmeticId: string; points: number | null }[] };

// ABD/server/moderation.ts
export type ModerationVerdict = "approved" | "pending" | "rejected";
export function moderateAd(entry: { strokes: Drawing }, deps?: ModerationDeps): Promise<ModerationVerdict>;
export function moderateImage(image: { bytes: Uint8Array; contentType: string }, deps?: ModerationDeps): Promise<"clean" | "flagged">; // throws when the call fails
export const REPORT_AUTO_HIDE_THRESHOLD = 3;
```

## Decisions

- `advanceCampaign(db, campaignId, expectedStatus?)` moves one step per call. A different stored status returns it unchanged; `pinned` is `CONFLICT`.
- `castVote` locks the Request `for share`, so a close (`for update`) serialises with votes.
- "Visible" for a report means an approved drawing in a `voting` or `pinned` Request. Anything else is `NOT_FOUND`.
- A deleted artist shows `Unknown ghost` and the default character `ghost`.
- The draw timer starts when the player presses Start, so a recorded time never passes 30 000 ms.
- The seed inserts 10 fictional voters who each vote all 15 pairs of the 6 drawings. Winners follow a fixed order with two upsets, and sides come from `duelSides`. Each drawing gets 50 counted duels.

## Security notes

- Blind duels: `votes.duel` and `votes.cast` return no artist, rating or count (4.14, 5.10).
- Every write takes the voter or artist from the session (3.8). The side comes from the server (5.4).
- `ads.list` is the only public route. Its select list is explicit, and a test asserts the exact key set (2.5, 2.6).
- `ads.report` is linked-only, so free guest accounts cannot auto-hide a drawing (10.6).
- Seeded links must be `https`, so a Request cannot hold a `javascript:` URL. The UI opens links with `rel="noopener noreferrer"`.

## Correctness properties

Each becomes a property-based test with `fast-check`. Properties marked db run against compose Postgres with `numRuns` 25.

- **P1. Ratings stay finite.** Take any sequence of up to 500 duels among 2 to 40 entries from `START_RATING`. Every mu and σ is finite, and every σ is above 0. _Validates: 6.4._
- **P2. A duel moves ratings the right way.** For any two ratings, `rateDuel` never lowers the winner's mu or raises the loser's. It never grows either σ. _Validates: 6.3._
- **P3. Replay is repeatable.** For any votes and seed, `replayVotes` returns the same ratings whatever the input order. Every rating is finite with σ above 0. _Validates: 6.5._
- **P4. Ranking is total and filtered.** For any entries, `rankEntries` returns only entries with at least `minDuels` duels. It sorts by score, time and id, gives one order for every input permutation, and never mutates its input. _Validates: 6.7, 6.8, 6.9._
- **P5. Winners are the top of the ranking.** Take any ranked list, 1 to 12 slots and 1 to 3 places. `pickWinners` pins the first `min(slots, n)` entries. It gives place k to entry k only when that entry exists. _Validates: 9.2, 9.3, 9.4._
- **P6. Pairing respects eligibility.** For any pool, `pickDuel` returns null or two different entries, neither the voter's, with an unvoted pair key. It returns a skipped pair only when no other pair is allowed. _Validates: 4.3, 4.4, 4.11, 4.12._
- **P7. Pairing holds the minimum.** For any pool where some entry is below `minDuels`, every returned pair holds at least one such entry. _Validates: 4.5._
- **P8. Sides are stable and fair.** `duelSides(v, a, b)` equals `duelSides(v, b, a)` and returns `a` and `b` once each. It puts `low` on the left for 45% to 55% of 10 000 random pairs. _Validates: 4.10._
- **P9. The one-sided rule is exact.** For any votes, a voter is in `oneSidedVoters` exactly when they have `ONE_SIDED_MIN_VOTES` or more votes, all on one side. _Validates: 7.1, 7.2._
- **P10. Pair keys are order-free.** `canonicalPair(a, b)` equals `canonicalPair(b, a)` with `low < high`. _Validates: 5.3._
- **P11. Lifecycle moves forward by one.** `canAdvance` is true exactly for the next status. `nextCampaignStatus` is null for `draft`, `closed` and `pinned`, and before each end time. _Validates: 1.2, 1.7, 1.8, 1.9._
- **P12. Duplicate votes rate once (db).** Run 1 to 8 simultaneous casts of one pair by one voter. One vote row exists and one call succeeds; the rest get `CONFLICT`. The cache equals one `rateDuel`. _Validates: 5.5, 5.6, 5.9._
- **P13. Close pays once (db).** Running the close step 1 to 4 times leaves the same pins and places. Each placed artist has one inventory row, each paid place one `ad_place` row, and each voter with counted votes one `ad_vote` row of at most `VOTE_POINTS` times those votes. _Validates: 9.5, 9.6, 9.7, 9.11, 9.14._
- **P14. The public wall never leaks (db).** For any mix of Requests, entries and votes, `ads.list` with no session returns only the keys of 2.5. It never returns a hidden, unpinned or draft-Request drawing. _Validates: 2.5, 2.6._
- **P15. Description parsing is bounded.** For any string, `parseDescription` returns an error or a trimmed single line. That line has 1 to 140 code points and no control characters. _Validates: 11.1._
- **P16. Image sniffing ignores the claimed type.** For any bytes, `sniffImage` returns a type only on matching magic bytes within the size limit. _Validates: 11.4._
- **P17. A rejected Request leaves nothing (db).** Take any seed input with one invalid field, or a moderation stub that flags or throws. No `campaigns`, `campaign_places` or `campaign_images` row is added. _Validates: 1.4, 1.5, 1.6, 8.5, 11.5, 11.7, 11.8._

## Voting simulations

Plain unit tests in `ABD/lib/voting-simulation.test.ts`. They drive `pickDuel`, `rateDuel`, `oneSidedVoters`, `countedDuels` and `rankEntries` with no database. Randomness comes from `seededRandom` with a fixed seed, so every run is the same. Each entry has a hidden true strength, and an honest voter picks the stronger drawing with Bradley-Terry odds.

- **Late entries reach the minimum.** 30 entries and 30 voters with up to 15 duels each; 8 entries are approved after 40% of the voters. Every entry ends with at least `VOTE_MIN_DUELS` counted duels. While any entry is below the minimum, every duel holds one.
- **Lucky wins do not lift a drawing.** 20 entries have strengths spread evenly over 4 logistic units. The weakest wins its first 3 duels by force. After 200 voters with 10 duels each, it ranks in the bottom half. An entry with 3 wins and no losses is not ranked at all.
- **Side bias is caught.** 40 honest voters and 6 voters who always tap left, 12 duels each, over 20 entries. All 6 are in `oneSidedVoters`, no honest voter is, and the final ratings equal a replay of the honest votes alone.

These stay plain examples, not properties: error codes and messages, the picture route's headers and 404 cases, and auth levels. So do limit classes, the 35 000 and 35 001 ms edges and the `https` link check.
