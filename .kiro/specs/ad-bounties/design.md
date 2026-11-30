# Design: Doodle Requests and Billboard

Requirements: `.kiro/specs/ad-bounties/requirements.md`. Numbers like 5.3 refer to it. Platform and canvas-engine names come from `.kiro/specs/platform/design.md` and `.kiro/specs/canvas-engine/design.md` (both drafts). Paths marked (planned) do not exist yet.

## Approaches

The brainstorming skill asks the owner to pick. This draft could not ask, so each pick is a drafter pick (assumptions A1 to A13 in requirements.md) and the owner can overrule it.

### Request lifecycle: who moves the status

| Approach                                                                                                                  | Trade-off                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Derive status from the clock only (no status column)                                                                   | No cron and nothing to drift, but Draft and an admin-published start cannot be expressed, and "Closed then Pinned" has no place to record that pinning happened. |
| B. Stored status, advanced only by cron                                                                                   | Simple and testable, but T12 parks the scheduler, so the demo could not move a campaign.                                                                         |
| C. Stored status; a pure `nextCampaignStatus(campaign, now)` used by a cron route and by `admin.advanceCampaign` (chosen) | Costs one column and one extra admin route. The same function serves both callers and unit tests, and the demo can advance by hand.                              |

Picked **C**. The pin step runs inside the `voting` to `closed` transition so a Request is never `closed` without its drawings pinned or the pin step rolled back (1.11).

### Elo: when ratings change

| Approach                                                                   | Trade-off                                                                                                                                                                        |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Recompute all ratings from the vote log at close                        | Order-independent and easy to audit, but ratings cannot be stored per drawing while voting runs, and votes are deleted 30 days after voting ends (T6), so a late audit is lossy. |
| B. Update both ratings in the same transaction as the vote insert (chosen) | One write path, matches the platform's `ad_entries.elo` column, and the unique vote constraint makes a repeated vote a no-op. Needs row locks (5.6).                             |

Picked **B**. Rounding is done once, on the winner's gain, and the loser loses exactly the same integer, so the sum is conserved without any clamp (6.2, 6.5).

### Duel selection

Picked "least-voted first": choose the eligible drawing with the fewest votes (random among ties), then its closest-rated eligible opponent the voter has not paired with. Alternatives (pure random, full pairing schedule) are left out: random gives a long tail of unseen drawings; a schedule needs state that T6 has no table for. The exact query is the builder's (4.9).

## Where the code goes

Routers per platform requirement 4.1 stay thin; rules sit in pure files that the unit project can test without a database.

| Path                                                                                                              | Responsibility                                                                                                                                                                        | DB? |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| `src/features/ad-bounties/lib/elo.ts` (planned)                                                                   | `K`, `START_ELO`, `expectedScore`, `applyVote`                                                                                                                                        | no  |
| `src/features/ad-bounties/lib/lifecycle.ts` (planned)                                                             | `CampaignStatus`, `nextCampaignStatus`, `canAdvance`                                                                                                                                  | no  |
| `src/features/ad-bounties/lib/ranking.ts` (planned)                                                               | `rankAds`, `pickPinned`                                                                                                                                                               | no  |
| `src/features/ad-bounties/lib/pairing.ts` (planned)                                                               | `pairKey`, `canonicalPair`, `pickDuel`                                                                                                                                                | no  |
| `src/features/ad-bounties/lib/client-rules.ts` (planned)                                                          | `appendSkipKey`, `castOutcome`, `slotSizeForRank` (pure rules the frontend hooks call)                                                                                                | no  |
| `src/features/ad-bounties/schemas/ad-bounties.ts` (planned)                                                       | zod inputs for every route, `MAX_AD_DURATION_MS`, `MAX_SLOTS`, `REQUEST_DESCRIPTION_MAX_CHARS`, `REFERENCE_ALT_MAX_CHARS`, `REFERENCE_IMAGE_MAX_BYTES`, `REFERENCE_IMAGE_MAX_SIDE_PX` | no  |
| `src/features/ad-bounties/server/moderation.ts` (planned)                                                         | `moderateAd` (render PNG, omni-moderation call), `moderateImage` (omni-moderation call on a reference picture), `REPORT_AUTO_HIDE_THRESHOLD`                                          | no  |
| `src/features/ad-bounties/server/campaigns.ts` (planned)                                                          | `seedCampaign` (validates, moderates the picture, then inserts the Request and its image in one transaction), `advanceCampaign`, `runCampaignTransitions`, `pinCampaign`              | yes |
| `src/features/ad-bounties/lib/request-fields.ts` (planned)                                                        | `parseDescription`, `sniffImage` (content type and pixel size read from the file's own bytes), `REFERENCE_TYPES`                                                                      | no  |
| `src/app/api/requests/[id]/reference/route.ts` (planned)                                                          | `GET`: streams the stored picture with its content type, 404 for a draft, unknown or picture-less Request                                                                             | yes |
| `src/features/ad-bounties/server/ads.ts` (planned)                                                                | `listBillboard`, `submitAd`, `reportAd`                                                                                                                                               | yes |
| `src/features/ad-bounties/server/votes.ts` (planned)                                                              | `getDuel`, `castVote`                                                                                                                                                                 | yes |
| `src/features/ad-bounties/server/admin.ts` (planned)                                                              | `approveAd`, `rejectAd`, `hideAd`, `reviewReports`                                                                                                                                    | yes |
| `src/features/ad-bounties/server/ads-router.ts`, `votes-router.ts`, `admin-router.ts` (stubs planned by platform) | Replace the `NOT_IMPLEMENTED` stub bodies with calls to the files above. Auth level and `limits.<class>` are untouched.                                                               | no  |
| `src/app/api/cron/campaigns/route.ts` (planned)                                                                   | `GET`, `cronAuthorized` guard, calls `runCampaignTransitions`                                                                                                                         | yes |
| `src/features/ad-bounties/index.ts` (planned)                                                                     | Barrel of types the UI needs: `CampaignStatus`, `BillboardAd`, `Duel`, input types                                                                                                    | no  |

No UI files. The billboard, Request, draw-drawing, duel and admin screens are separate work and import the barrel and canvas-engine.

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

`nextCampaignStatus(campaign, now): CampaignStatus | null` returns the next status only when the clock allows it and never for `draft`. `canAdvance(from, to)` is true only for the next step. `pinCampaign(tx, campaignId)` ranks, pins, awards 500 points and sets `pinned`, and `closed` exists only as the first half of that transaction. The cron route calls `nextCampaignStatus` for every non-draft, non-pinned campaign. Each Request is its own transaction, so one failure leaves the others advancing (the response lists failures, as in platform 8.5).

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

`pickPinned` takes only drawings the caller already filtered to `approved` and not hidden; filtering belongs in the SQL that loads them (7.1), so the pure function stays free of moderation states. The caller passes each drawing's vote count, so the zero-vote rule of 7.2 lives in the pure function.

## Decisions

- `advanceCampaign(db, campaignId, expectedStatus?)`: one step per call; with `expectedStatus` given and different from the stored status it changes nothing and returns the stored status (1.9, 1.10); `pinned` is `CONFLICT`. `runCampaignTransitions` moves a Request through every step the clock allows, one transaction per step.
- `reviewReports` returns reported drawings and `pending` drawings with 0 reports (8.7), so the demo path "submit, approve, vote" needs no report first.
- A `moderateAd` verdict of `approved` pays the 50 points inside the submit transaction; `rejected` is stored and pays nothing (8.1, 8.4).
- "Visible" in 8.6 means an `approved` drawing in a `voting` or `pinned` Request; anything else is `NOT_FOUND`. A player may report their own drawing.
- A deleted artist shows handle `Unknown ghost` and the platform default character `ghost` (2.8).
- The draw timer starts when the artist presses Start, so a recorded `t` never exceeds the 30-second round (3.7 grace stays as the server bound).
- `castVote` locks the Request row `for share` so a close (`for update`) serialises with votes.
- The demo seed converges after `unseed`: a re-run creates the Request again (it was removed as `is_seed`) and re-inserts the players and drawings.

## Description and reference picture

A Request holds a mandatory description and an optional reference picture (requirement 12). Both are Request fields, so they follow the Request through the lifecycle and are public once the Request is `live`.

| Choice             | Pick                                                                                                                                                               | Why                                                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Description        | Text column `campaigns.description`, parsed by `parseDescription` (trim, one line, code-point count, no control characters) and rendered as a text node            | One field with one limit, `REQUEST_DESCRIPTION_MAX_CHARS`; React escapes it, so nothing renders as markup                |
| Picture storage    | Separate table `campaign_images` with a `bytea` column, one row per Request                                                                                        | Keeps picture bytes out of every list query (11.6); the stack has no storage bucket and the 256 KiB cap keeps rows small |
| Picture checks     | `sniffImage` reads the magic bytes and the pixel size from the header of PNG, JPEG and WebP; no new dependency                                                     | The client-sent type is untrusted (12.4); header parsing is short and pure, so it is unit-testable                       |
| Picture delivery   | `GET /api/requests/[id]/reference` on the app's own domain, `Content-Type` from the row, `X-Content-Type-Options: nosniff`, `Cache-Control: public, max-age=86400` | First-party URL (adblock-monetisation 1.1); `nosniff` keeps the browser from running a mislabelled file                  |
| Picture moderation | `moderateImage(bytes, contentType)` before the insert; flagged is `BAD_REQUEST`, a failed call is `INTERNAL_SERVER_ERROR`, nothing is stored either way            | A Request has no `pending` state and the caller is staff, so a retry is cheap (A16)                                      |

Data flow of `admin.seedCampaign` with a picture: parse the input with zod (base64 string, alt text), run `parseDescription`, decode, run `sniffImage`, run `moderateImage`, then one transaction inserts `campaigns` and `campaign_images`. A failure at any step before the transaction leaves no row.

`ads.list` and `votes.duel` return `referenceImage: { url, alt } | null`, where `url` is the path of the route above. The Draw screen shows the description above the canvas and the picture beside it on 640 px and wider; on a phone the picture sits in a collapsible panel above the canvas so the canvas stays the hero. The picture never enters the recorder, the CNN or `ads.submit` (12.11).

## Rules left to the builder

- The SQL for `pickDuel` inputs (one query returning each eligible drawing with its vote count) and the lock statement for 5.6 (`select ... for update` ordered by id).
- The paging or caching of `ads.list`. The pinned set is small (slots at most 12 per Request).
- Error message copy beyond the strings fixed in requirements 3, 4 and 5.
- Zod details: `z.uuid()` for ids, `z.strictObject` so unknown fields are rejected (3.9, 10.4).
- Pixel-size reading for `sniffImage` (the header layout of each format) and the exact base64 length bound derived from `REFERENCE_IMAGE_MAX_BYTES`.
- The link check in 1.4: parse with `new URL`, require protocol `https:`. The UI opens it with `rel="noopener noreferrer"`.

## Security notes

- Blind duels: `votes.duel` and `votes.cast` return no artist, Elo or counts, so nobody can vote for a friend by name or watch a rating move (4.7, 5.7).
- Every write takes the voter or artist from the session, never from input (3.9).
- `ads.list` is the only public route. Its select list is explicit (2.4, 2.5); a test asserts the exact key set, so a later column cannot leak by accident.
- `ads.report` is linked-only (8.6, 10.1): guest accounts are free, so three of them could otherwise auto-hide any drawing (8.8).
- `scripts/seed-campaign.ts` (required, 1.12) is the only writer of `players.is_seed` and `campaigns.is_seed` (1.13). No Doodle Requests app code reads it (1.14); `scripts/unseed.ts` (platform) removes seed data.
- Seeded links must be `https` (1.4) so a Request cannot hold a `javascript:` URL.
- The in-memory rate limiter is per process (platform A10). This is acceptable while there is one instance.

## Correctness properties

Each becomes a property-based test with `fast-check` (T10; `.kiro/steering/testing.md`). Properties marked db run in the db project against compose Postgres.

- **P1. Elo conserves the total and stays sane (T10).** For any starting ratings 1 to 4000 and any winner/loser order, `applyVote` returns integers whose sum equals the input sum, and the winner's gain is between 0 and K. Over any sequence of up to 500 votes among 2 to 12 drawings starting at 1000, every rating is a finite integer, the sum is `1000 * n`, and each rating is within `K * votesInvolved` of 1000. _Validates: 6.2, 6.3, 6.4._
- **P2. Elo is monotonic in the upset.** For any ratings `a <= b`, a win by the lower-rated drawing gains at least as much as a win by the higher-rated drawing against the same opponent pair (`gain(a over b) >= gain(b over a)`). _Validates: 6.3._
- **P3. Ranking is a total, repeatable order.** For any list of drawings (random Elo with many ties, random times and ids, any input order), `rankAds` returns the same sequence for every permutation of the input, never mutates its input, and is sorted by Elo descending then time ascending then id ascending. _Validates: 6.6._
- **P4. Pinning takes exactly the top slots.** For any drawings (with vote counts) and any `slots` from 1 to 12: when `ads.length < slots`, `pickPinned` returns every drawing; otherwise it returns `min(slots, voted)` distinct drawings with at least one vote, each ranking at or above every voted drawing not returned, and no zero-vote drawing. _Validates: 7.1, 7.2._
- **P5. Duels respect eligibility.** For any pool, voter, voted set and skip set, `pickDuel` returns null or two different drawings, neither authored by the voter, whose pair key is not in `voted`; and returns a skipped pair only when every eligible pair is skipped. _Validates: 4.4, 4.5, 4.8._
- **P6. Pair keys are order-free.** For any two different ids, `canonicalPair(a, b)` equals `canonicalPair(b, a)`, `low < high`, and `pairKey` is identical for both orders. _Validates: 5.2, 5.3._
- **P7. Lifecycle only moves forward by one step.** For any two statuses, `canAdvance(from, to)` is true exactly when `to` is the next in `STATUS_ORDER`; for any Request dates and any `now`, `nextCampaignStatus` returns null for `draft` and `pinned`, never skips a status, and is null before the relevant end time. _Validates: 1.2, 1.5, 1.6, 1.7._
- **P8. Duplicate votes change Elo once (db).** For any pair and any number n of 1 to 8 simultaneous `castVote` calls by the same voter with the same pair, exactly one vote row exists, exactly one call succeeds, the others return `CONFLICT`, and the two ratings equal `applyVote` applied once. _Validates: 5.2, 5.3, 5.6._
- **P9. Pinning pays once (db).** For any Request with random approved drawings, running `pinCampaign` or `runCampaignTransitions` n times (1 to 4) leaves exactly `min(slots, ads)` pinned drawings, one `ad_pinned` ledger row per pinned artist, and the second and later runs change nothing. _Validates: 1.10, 7.3, 7.4._
- **P10. Public billboard never leaks (db).** For any mix of Requests, drawings, states and votes, `ads.list` called with no session returns objects whose keys are a subset of the allowed set in 2.4, and never a drawing that is hidden, not pinned, or in a `draft` campaign. _Validates: 2.4, 2.5._

- **P11. Description parsing is total and bounded.** For any string, `parseDescription` either returns a trimmed, single-line string of 1 to `REQUEST_DESCRIPTION_MAX_CHARS` code points with no control characters, or an error; a string of exactly the limit passes and one code point more fails, whatever mix of emoji and combining marks it holds. _Validates: 12.1._
- **P12. Image sniffing ignores the claimed type.** For any bytes, `sniffImage` returns a type only when the magic bytes match PNG, JPEG or WebP and the header size is within `REFERENCE_IMAGE_MAX_SIDE_PX`; for bytes of a valid PNG, JPEG or WebP the result is the same whatever type the client claimed. _Validates: 12.4, 12.5._
- **P13. A rejected Request leaves nothing (db).** For any seed input with one invalid field (description, link, dates, slots, picture type, size or alt text) or a moderation stub that flags or fails, `seedCampaign` rejects and the `campaigns` and `campaign_images` row counts are unchanged. _Validates: 1.4, 12.5, 12.6, 12.7._

Examples that stay as plain tests, not properties: the exact error codes and messages, the picture route's headers and 404 cases, the auth levels, the rate-limit class of each route, the 35 s check at 35 000 and 35 001 ms, and the `https` link check.
