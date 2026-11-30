# Design: Ad Bounties and Billboard

Requirements: `.kiro/specs/ad-bounties/requirements.md`. Numbers like 5.3 refer to it. Platform and canvas-engine names come from `.kiro/specs/platform/design.md` and `.kiro/specs/canvas-engine/design.md` (both drafts). Paths marked (planned) do not exist yet.

## Approaches

The brainstorming skill asks the owner to pick. This draft could not ask, so each pick is a drafter pick (assumptions A1 to A13 in requirements.md) and the owner can overrule it.

### Campaign lifecycle: who moves the status

| Approach                                                                                                                  | Trade-off                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Derive status from the clock only (no status column)                                                                   | No cron and nothing to drift, but Draft and an admin-published start cannot be expressed, and "Closed then Pinned" has no place to record that pinning happened. |
| B. Stored status, advanced only by cron                                                                                   | Simple and testable, but T12 parks the scheduler, so the demo could not move a campaign.                                                                         |
| C. Stored status; a pure `nextCampaignStatus(campaign, now)` used by a cron route and by `admin.advanceCampaign` (chosen) | Costs one column and one extra admin route. The same function serves both callers and unit tests, and the demo can advance by hand.                              |

Picked **C**. The pin step runs inside the `voting` to `closed` transition so a campaign is never `closed` without its ads pinned or the pin step rolled back (1.11).

### Elo: when ratings change

| Approach                                                                   | Trade-off                                                                                                                                                                   |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Recompute all ratings from the vote log at close                        | Order-independent and easy to audit, but ratings cannot be stored per ad while voting runs, and votes are deleted 30 days after voting ends (T6), so a late audit is lossy. |
| B. Update both ratings in the same transaction as the vote insert (chosen) | One write path, matches the platform's `ad_entries.elo` column, and the unique vote constraint makes a repeated vote a no-op. Needs row locks (5.6).                        |

Picked **B**. Rounding is done once, on the winner's gain, and the loser loses exactly the same integer, so the sum is conserved without any clamp (6.2, 6.5).

### Duel selection

Picked "least-voted first": choose the eligible ad with the fewest votes (random among ties), then its closest-rated eligible opponent the voter has not paired with. Alternatives (pure random, full pairing schedule) are left out: random gives a long tail of unseen ads; a schedule needs state that T6 has no table for. The exact query is the builder's (4.9).

## Where the code goes

Routers per platform requirement 4.1 stay thin; rules sit in pure files that the unit project can test without a database.

| Path                                                                                                              | Responsibility                                                                                                          | DB? |
| ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --- |
| `src/features/ad-bounties/lib/elo.ts` (planned)                                                                   | `K`, `START_ELO`, `expectedScore`, `applyVote`                                                                          | no  |
| `src/features/ad-bounties/lib/lifecycle.ts` (planned)                                                             | `CampaignStatus`, `nextCampaignStatus`, `canAdvance`                                                                    | no  |
| `src/features/ad-bounties/lib/ranking.ts` (planned)                                                               | `rankAds`, `pickPinned`                                                                                                 | no  |
| `src/features/ad-bounties/lib/pairing.ts` (planned)                                                               | `pairKey`, `canonicalPair`, `pickDuel`                                                                                  | no  |
| `src/features/ad-bounties/lib/client-rules.ts` (planned)                                                          | `appendSkipKey`, `castOutcome`, `slotSizeForRank` (pure rules the frontend hooks call)                                  | no  |
| `src/features/ad-bounties/schemas/ad-bounties.ts` (planned)                                                       | zod inputs for every route, `MAX_AD_DURATION_MS`, `MAX_SLOTS`                                                           | no  |
| `src/features/ad-bounties/server/moderation.ts` (planned)                                                         | `moderateAd` (render PNG, omni-moderation call), `REPORT_AUTO_HIDE_THRESHOLD`                                                                         | no  |
| `src/features/ad-bounties/server/campaigns.ts` (planned)                                                          | `seedCampaign`, `advanceCampaign`, `runCampaignTransitions`, `pinCampaign`                                              | yes |
| `src/features/ad-bounties/server/ads.ts` (planned)                                                                | `listBillboard`, `submitAd`, `reportAd`                                                                                 | yes |
| `src/features/ad-bounties/server/votes.ts` (planned)                                                              | `getDuel`, `castVote`                                                                                                   | yes |
| `src/features/ad-bounties/server/admin.ts` (planned)                                                              | `approveAd`, `rejectAd`, `hideAd`, `reviewReports`                                                                      | yes |
| `src/features/ad-bounties/server/ads-router.ts`, `votes-router.ts`, `admin-router.ts` (stubs planned by platform) | Replace the `NOT_IMPLEMENTED` stub bodies with calls to the files above. Auth level and `limits.<class>` are untouched. | no  |
| `src/app/api/cron/campaigns/route.ts` (planned)                                                                   | `GET`, `cronAuthorized` guard, calls `runCampaignTransitions`                                                           | yes |
| `src/features/ad-bounties/index.ts` (planned)                                                                     | Barrel of types the UI needs: `CampaignStatus`, `BillboardAd`, `Duel`, input types                                      | no  |

No UI files. The billboard, campaign, draw-ad, duel and admin screens are separate work and import the barrel and canvas-engine.

## Lifecycle

```mermaid
stateDiagram-v2
    [*] --> draft: admin.seedCampaign
    draft --> live: admin.advanceCampaign (publish)
    live --> voting: draw end passes (cron) or admin.advanceCampaign
    voting --> closed: voting end passes (cron) or admin.advanceCampaign
    closed --> pinned: same transaction, pinCampaign
    pinned --> [*]
```

`nextCampaignStatus(campaign, now): CampaignStatus | null` returns the next status only when the clock allows it and never for `draft`. `canAdvance(from, to)` is true only for the next step. `pinCampaign(tx, campaignId)` ranks, pins, awards 500 points and sets `pinned`, and `closed` exists only as the first half of that transaction. The cron route calls `nextCampaignStatus` for every non-draft, non-pinned campaign. Each campaign is its own transaction, so one failure leaves the others advancing (the response lists failures, as in platform 8.5).

## Data flow

```mermaid
sequenceDiagram
    participant P as Linked player
    participant S as tRPC ads / votes
    participant D as Postgres (platform schema)
    participant L as points ledger
    P->>S: ads.submit {campaignId, strokes}
    S->>S: linked + adSubmit limit, drawingSchema, 35 s check
    S->>D: insert ad_entries (unique campaign+player), moderateAd()
    P->>S: votes.duel {campaignId, skip}
    S->>D: pickDuel over approved, not own, not voted
    P->>S: votes.cast {campaignId, winnerId, loserId}
    S->>D: tx: insert vote (unique), lock 2 ads by id, applyVote, update elo
    Note over S,D: cron or admin: voting end passes
    S->>D: tx: closed, rankAds, pick top slots, set pinned + rank
    S->>L: earnPoints ad_pinned +500 (ref key ad id)
    S->>D: insert inventory row, source campaign (reward cosmetic)
```

## Interfaces

Names and signatures are the contract between tasks. Bodies are the builder's.

```ts
// lib/elo.ts
export const K = 32;
export const START_ELO = 1000;
export function expectedScore(own: number, other: number): number;          // 1 / (1 + 10 ** ((other - own) / 400))
export function applyVote(winner: number, loser: number): { winner: number; loser: number };

// lib/lifecycle.ts
export type CampaignStatus = "draft" | "live" | "voting" | "closed" | "pinned";
export const STATUS_ORDER: readonly CampaignStatus[];
export function canAdvance(from: CampaignStatus, to: CampaignStatus): boolean;
export function nextCampaignStatus(c: { status: CampaignStatus; endsAt: Date; votingEndsAt: Date }, now: Date): CampaignStatus | null;

// lib/ranking.ts
export type RankableAd = { id: string; elo: number; createdAt: Date };
export function rankAds<T extends RankableAd>(ads: readonly T[]): T[];     // elo desc, createdAt asc, id asc; does not mutate
export function pickPinned<T extends RankableAd & { votes: number }>(ads: readonly T[], slots: number): T[]; // all ads when ads.length < slots, else the first `slots` of rankAds among ads with votes >= 1 (7.2)

// lib/client-rules.ts (pure, called by the frontend hooks)
export function appendSkipKey(keys: readonly string[], key: string): string[]; // keeps the MAX_SKIP_KEYS newest, no duplicate
export function castOutcome(errorCode: string | undefined): "next" | "error"; // CONFLICT counts as already voted
export function slotSizeForRank(rank: number): "1x1" | "2x1" | "2x2";        // default 1 -> 2x2, 2-3 -> 2x1, else 1x1 (2.10, UI may change)

// lib/pairing.ts
export function canonicalPair(a: string, b: string): { low: string; high: string };
export function pairKey(a: string, b: string): string;                      // `${low}:${high}`
export function pickDuel(input: {
  ads: readonly { id: string; playerId: string; votes: number; elo: number }[];
  voterId: string;
  voted: ReadonlySet<string>;     // pair keys
  skip: ReadonlySet<string>;      // pair keys, avoided unless nothing else is eligible
  random: () => number;           // injected so tests are repeatable
}): { left: string; right: string } | null;

// server/moderation.ts
export type ModerationVerdict = "approved" | "pending" | "rejected";
export function moderateAd(entry: { strokes: unknown; playerId: string; campaignId: string }): Promise<ModerationVerdict>; // approved, rejected, or pending when the call fails (8.2)
export const REPORT_AUTO_HIDE_THRESHOLD = 3;
```

`pickPinned` takes only ads the caller already filtered to `approved` and not hidden; filtering belongs in the SQL that loads them (7.1), so the pure function stays free of moderation states. The caller passes each ad's vote count, so the zero-vote rule of 7.2 lives in the pure function.

## Decisions

- `advanceCampaign(db, campaignId, expectedStatus?)`: one step per call; with `expectedStatus` given and different from the stored status it changes nothing and returns the stored status (1.9, 1.10); `pinned` is `CONFLICT`. `runCampaignTransitions` moves a campaign through every step the clock allows, one transaction per step.
- `reviewReports` returns reported ads and `pending` ads with 0 reports (8.7), so the demo path "submit, approve, vote" needs no report first.
- A `moderateAd` verdict of `approved` pays the 50 points inside the submit transaction; `rejected` is stored and pays nothing (8.1, 8.4).
- "Visible" in 8.6 means an `approved` ad in a `voting` or `pinned` campaign; anything else is `NOT_FOUND`. A player may report their own ad.
- A deleted artist shows handle `Unknown ghost` and the platform default character `ghost` (2.8).
- The draw timer starts when the artist presses Start, so a recorded `t` never exceeds the 30-second round (3.7 grace stays as the server bound).
- `castVote` locks the campaign row `for share` so a close (`for update`) serialises with votes.
- The demo seed converges after `unseed`: a re-run creates the campaign again (it was removed as `is_seed`) and re-inserts the players and ads.

## Rules left to the builder

- The SQL for `pickDuel` inputs (one query returning each eligible ad with its vote count) and the lock statement for 5.6 (`select ... for update` ordered by id).
- The paging or caching of `ads.list`. The pinned set is small (slots at most 12 per campaign).
- Error message copy beyond the strings fixed in requirements 3, 4 and 5.
- Zod details: `z.uuid()` for ids, `z.strictObject` so unknown fields are rejected (3.9, 10.4).
- The link check in 1.4: parse with `new URL`, require protocol `https:`. The UI opens it with `rel="noopener noreferrer"`.

## Security notes

- Blind duels: `votes.duel` and `votes.cast` return no artist, Elo or counts, so nobody can vote for a friend by name or watch a rating move (4.7, 5.7).
- Every write takes the voter or artist from the session, never from input (3.9).
- `ads.list` is the only public route. Its select list is explicit (2.4, 2.5); a test asserts the exact key set, so a later column cannot leak by accident.
- `ads.report` is linked-only (8.6, 10.1): guest accounts are free, so three of them could otherwise auto-hide any ad (8.8).
- `scripts/seed-campaign.ts` (required, 1.12) is the only writer of `players.is_seed` and `campaigns.is_seed` (1.13). No ad-bounties app code reads it (1.14); `scripts/unseed.ts` (platform) removes seed data.
- Seeded links must be `https` (1.4) so a campaign cannot hold a `javascript:` URL.
- The in-memory rate limiter is per process (platform A10). This is acceptable while there is one instance.

## Correctness properties

Each becomes a property-based test with `fast-check` (T10; `.kiro/steering/testing.md`). Properties marked db run in the db project against compose Postgres.

- **P1. Elo conserves the total and stays sane (T10).** For any starting ratings 1 to 4000 and any winner/loser order, `applyVote` returns integers whose sum equals the input sum, and the winner's gain is between 0 and K. Over any sequence of up to 500 votes among 2 to 12 ads starting at 1000, every rating is a finite integer, the sum is `1000 * n`, and each rating is within `K * votesInvolved` of 1000. _Validates: 6.2, 6.3, 6.4._
- **P2. Elo is monotonic in the upset.** For any ratings `a <= b`, a win by the lower-rated ad gains at least as much as a win by the higher-rated ad against the same opponent pair (`gain(a over b) >= gain(b over a)`). _Validates: 6.3._
- **P3. Ranking is a total, repeatable order.** For any list of ads (random Elo with many ties, random times and ids, any input order), `rankAds` returns the same sequence for every permutation of the input, never mutates its input, and is sorted by Elo descending then time ascending then id ascending. _Validates: 6.6._
- **P4. Pinning takes exactly the top slots.** For any ads (with vote counts) and any `slots` from 1 to 12: when `ads.length < slots`, `pickPinned` returns every ad; otherwise it returns `min(slots, voted)` distinct ads with at least one vote, each ranking at or above every voted ad not returned, and no zero-vote ad. _Validates: 7.1, 7.2._
- **P5. Duels respect eligibility.** For any pool, voter, voted set and skip set, `pickDuel` returns null or two different ads, neither authored by the voter, whose pair key is not in `voted`; and returns a skipped pair only when every eligible pair is skipped. _Validates: 4.4, 4.5, 4.8._
- **P6. Pair keys are order-free.** For any two different ids, `canonicalPair(a, b)` equals `canonicalPair(b, a)`, `low < high`, and `pairKey` is identical for both orders. _Validates: 5.2, 5.3._
- **P7. Lifecycle only moves forward by one step.** For any two statuses, `canAdvance(from, to)` is true exactly when `to` is the next in `STATUS_ORDER`; for any campaign dates and any `now`, `nextCampaignStatus` returns null for `draft` and `pinned`, never skips a status, and is null before the relevant end time. _Validates: 1.2, 1.5, 1.6, 1.7._
- **P8. Duplicate votes change Elo once (db).** For any pair and any number n of 1 to 8 simultaneous `castVote` calls by the same voter with the same pair, exactly one vote row exists, exactly one call succeeds, the others return `CONFLICT`, and the two ratings equal `applyVote` applied once. _Validates: 5.2, 5.3, 5.6._
- **P9. Pinning pays once (db).** For any campaign with random approved ads, running `pinCampaign` or `runCampaignTransitions` n times (1 to 4) leaves exactly `min(slots, ads)` pinned ads, one `ad_pinned` ledger row per pinned artist, and the second and later runs change nothing. _Validates: 1.10, 7.3, 7.4._
- **P10. Public billboard never leaks (db).** For any mix of campaigns, ads, states and votes, `ads.list` called with no session returns objects whose keys are a subset of the allowed set in 2.4, and never an ad that is hidden, not pinned, or in a `draft` campaign. _Validates: 2.4, 2.5._

Examples that stay as plain tests, not properties: the exact error codes and messages, the auth levels, the rate-limit class of each route, the 35 s check at 35 000 and 35 001 ms, and the `https` link check.
