# Design: daily-dig

Read `requirements.md` first. Numbers like "R6.3" point at its requirements. Paths marked (planned) do not exist yet.

## Approaches considered

### Where rarity is set

| Option                                                                                                                                | Verdict                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. A fixed tier per class and theme in a committed data module in `packages/shared/contract`, built once by an offline pipeline (S50) | Chosen. Depth is a lookup (`tierOf`), the same for every player and every day, so a score is explainable and testable. Rooms, the Worker and the app import the same module (S41). |
| B. A count query at submit time over the day's stored rounds, with depth set by the label's share                                     | Rejected. Depth would move with who played, early-day shares are noisy, and rooms could not reuse it.                                                                              |
| C. A tally table or a nightly job that recomputes class tiers                                                                         | Rejected by S50 and TRACKER T6. It adds a second write that can drift from the rows.                                                                                               |

### Where the day's themes come from

| Option                                                                                                   | Verdict                                                                                                                                                                               |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. A pure index rule over committed ordered lists, row created lazily on first read, row wins afterwards | Chosen. No cron for creation, concurrent first requests converge on one row (insert, do nothing on conflict, then read), and the seed script can pre-insert any day (R1.3, R1.4, O2). |
| B. Cron job that creates tomorrow's row                                                                  | Rejected. Adds a job that can fail at midnight and leave no prompt.                                                                                                                   |
| C. Random pick stored on first read                                                                      | Rejected. Not reproducible in tests and not reviewable ahead of time.                                                                                                                 |

### How the round is driven

| Option                                                                                                         | Verdict                                                                                                                                                        |
| -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. A pure reducer `(state, event) => state` with an injected clock, and a thin React hook that feeds it events | Chosen. The countdown, the 20 s deadline, the 7-round loop, loading and failure rules (R4, R12) are testable in the Node project without a DOM or fake timers. |
| B. State inside one big component                                                                              | Rejected. Timer and failure rules would only be testable through the DOM.                                                                                      |

## Chosen design

### Module map

Pure modules and server code under `src/features/daily-dig/` (planned). Pure modules have no React, DOM or database imports (R15.2). The prompt data and the tier rule live in `packages/shared/contract` and `scripts/prompt-tiers/`.

| File                                       | Responsibility                                                                                                                                                    | Requirements                         |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `packages/shared/contract/prompt-tiers.ts` | Types (`Theme`, `ThemeClass`, `Tier`), `TIER_METRES`, `TIER_ROOM_BONUS`, `tierForRank`, `tierOf`, `themeById`, `roomEligible`, `EXCLUDED_CLASSES`, `CREDIT_LINE`  | R2.1, R2.2, R2.8, R3                 |
| `packages/shared/contract/prompt-data.ts`  | Generated and committed: the themes with ranked, tiered classes, `DAILY_THEME_ORDER`, `SPOOKY_THEME_ORDER`, `WILDCARD_THEME_IDS`, and the pipeline header comment | R2.1, R2.3, R3.4, R3.5               |
| `scripts/prompt-tiers/`                    | Offline pipeline (stages a to e), not in the app bundle; writes `prompt-data.ts`                                                                                  | R3.4, R3.6                           |
| `schedule.ts`                              | `utcDate`, `dayNumber`, `promptForDate` (the day's 7 theme ids), `isSubmittableDate`                                                                              | R1.1, R1.2, R1.6, R2.4 to R2.7, R6.2 |
| `validity.ts`                              | `isValidAnswer`, `outcomeOf`, `canSubmit` (threshold `CONFIRM_CONFIDENCE_MIN` from the contract package), `answerFromGuesses`                                     | R4.8, R4.12, R5                      |
| `layers.ts`                                | `LAYERS`, `layerOf`, `roundDepth`, `totalDepth`, `MAX_TOTAL_DEPTH`                                                                                                | R7                                   |
| `streak.ts`                                | `currentStreak`, `streakBonusFor`                                                                                                                                 | R9, R10.2                            |
| `share.ts`                                 | `buildShareText`, `buildShareCard` (the data of the image, no pixels)                                                                                             | R11                                  |
| `round.ts`                                 | `roundReducer`, `initialRound`, `roundClock`, the timing constants                                                                                                | R1.7, R4                             |
| `submit-outcome.ts`                        | `classifySubmitError`, `retryDelayMs`, `planRetry`                                                                                                                | R12                                  |
| `pending.ts`                               | `savePending`, `loadPending`, `clearPending` over an injected `KeyValueStore`                                                                                     | R12                                  |
| `schemas/daily.ts`                         | zod schemas: `submitInputSchema`, `resultSchema`, `todaySchema`, `distributionSchema`, `summarySchema`, `historySchema`, `failRatesSchema`                        | R6.1, R8                             |
| `server/service.ts`                        | Database logic: `ensurePrompt`, `submitDaily`, `getToday`, `getDistribution`, `getSummary`, `getHistory`, `themeFailRates`                                        | R1, R6 to R10, R14                   |
| `server/router.ts`                         | `dailyRouter`: procedures, rate limits                                                                                                                            | R6, R8, R13                          |
| `server/index.ts`                          | Server entry for scripts and the admin router: `ensurePrompt`, `insertSubmission`, `themeFailRates`                                                               | R8.8, R16                            |
| `components/`                              | `daily-round.tsx`, `dig-scene.tsx`, `shaft.tsx`, `others-drew.tsx`, `daily-summary.tsx`, `share-button.tsx`, `guess-chips.tsx`, `use-daily-round.ts`              | R4, R11, R15                         |
| `index.ts`                                 | Barrel (R15.1)                                                                                                                                                    | R15                                  |

Outside the folder: `scripts/seed-daily-demo.ts` (planned, R16) and `src/app/daily/page.tsx` (planned). `src/server/api/root.ts` already registers `daily: dailyRouter` (platform 4.1); this spec keeps the export name and never edits `root.ts`. The `admin.themeFailRates` procedure belongs to admin-console; it calls `themeFailRates` from `~/features/daily-dig/server`.

### Exports for other specs

The contract package exports the prompt data, `DAILY_THEME_ORDER`, `SPOOKY_THEME_ORDER`, `WILDCARD_THEME_IDS`, `TIER_METRES`, `TIER_ROOM_BONUS`, `tierOf`, `themeById` and `roomEligible`. `unusedClasses` and `pickNextTheme` sit in the same package, are specified by recognition-and-confirm Requirement 4 and are built by ghost-rooms task 3; daily-dig does not call them. ghost-rooms and the Room Durable Object import the data from the contract package, never from a daily-dig path, and never copy the table.

### Imports from other specs

| From                                      | Import                                                                                                 | Used for          |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------- |
| `~/features/canvas-engine` (planned)      | `drawingSchema`, `Drawing`, `strokesToImageData`, the canvas and tool components                       | R6.1, R4.1, R15.3 |
| `~/features/doodle-recognition` (planned) | `recognizeDoodle`, `preloadRecognizer`, the `Guess` type `{label: string; confidence: number}`         | R4.7, R4.8        |
| `packages/shared/contract`                | `CONFIRM_CONFIDENCE_MIN`, `INFERENCE_INTERVAL_MS`, the prompt data module and its exports (above)      | R2, R3, R5.2, R7  |
| platform (planned)                        | `players`, `dailyPrompts`, `dailySubmissions` tables, the ledger append function, `protectedProcedure` | R1 to R10         |
| sponsor-and-cosmetics (planned)           | The equipped tool of the player, read by the frontend to pick the dig sprite and the core-break quirk  | R15.4             |

The exact export names of other specs are not final. If a name differs, change the import, not this spec.

### Data flow of one run

1. `/daily` calls `daily.today`. The server runs `ensurePrompt(date)`: it computes `promptForDate(date)`, inserts the row with do-nothing-on-conflict, then reads the row. It returns the 7 themes (prompt text and class labels, no tiers), the challenge flag and the caller's stored rounds.
2. If all 7 rounds are stored, the page shows the end-of-day summary (`daily.summary`) with a countdown. Otherwise it resumes at the next unplayed round, shows the start screen and calls `preloadRecognizer()`.
3. `roundReducer` moves `loading` to `ready` to `countdown` to `drawing` to `submitting` to `dig` to `others`, then back to `ready` for the next round, or to `summary` after round 7 (below).
4. In `drawing`, every `INFERENCE_INTERVAL_MS` the hook runs `recognizeDoodle(strokesToImageData(strokes))` if the strokes changed and no run is pending, and shows only the top-1 guess. An empty canvas shows nothing and runs nothing (recognition-and-confirm Requirement 2).
5. The `Bury it: <top guess>` button submits the current top-1 guess at any moment (R4.6, R4.12). It is disabled on an empty canvas and shows "Keep drawing" while the confidence is below `CONFIRM_CONFIDENCE_MIN` (`canSubmit`, R4.8). The first tap locks the canvas and the hook writes the pending submission to local storage and calls `daily.submit` with `{date, round, drawing, label, confidence}` taken from the button. If the 20 seconds end with no submit, or the canvas is empty, the hook submits `{label: null, confidence: 0}`. No final inference runs, there is no confirm step and there is no list of alternatives.
6. The server validates, runs one transaction (below) and returns the round result. The client clears the pending entry and plays the dig (or the fail beat) to the new total.
7. The hook then loads `daily.distribution` for that date and round ("what others drew") and offers the next round. After round 7 it loads `daily.summary` and shows the end-of-day summary with the share button.
8. The share button copies `buildShareText(...)` or shares the PNG painted from `buildShareCard(...)`.

### The submit transaction

`submitDaily(db, now, playerId, input)` does, in one transaction:

1. Reject a date that is not `utcDate(now)`, unless it is the previous day and `now` is before 02:00 UTC (`YESTERDAY_GRACE_END_UTC_HOUR`, R6.2). The check is a pure function `isSubmittableDate(date, now)` in `schedule.ts`, so tests cover 01:59:59 and 02:00:00 without a database.
2. `ensurePrompt(input.date)`, then take the theme id at position `input.round` of the row's `theme_ids`.
3. Compute `valid = isValidAnswer(input, theme.classes)`, with the threshold `CONFIRM_CONFIDENCE_MIN`.
4. Insert the round with do-nothing-on-conflict on (player, date, round). If nothing was inserted, read the existing row and return its result (R6.4). This also covers two concurrent submits (R6.5): the unique constraint serialises them and the loser reads the winner's row.
5. If the insert won and the round is valid: `tier = tierOf(themeId, label)` and `depth = TIER_METRES[tier]`. If not valid: tier null and depth 0. Update the row. No counter row is written anywhere (R6.10).
6. Read the player's round dates (newest 400 at most) and compute the streak with `currentStreak`.
7. Append ledger entries through `earnPoints` from `~/features/points`: `daily` (`refKey` = `<date>#<round>`) if depth > 0, and `daily_streak` (`refKey` = date) when this is the player's first stored round of the date and `streakBonusFor(streak) > 0`. The ledger is unique on (player, reason, `ref_key`), so a race between two first rounds pays once.
8. Sum the stored depths of the date for `totalMetres` and derive the layer with `layerOf`.

Steps 5 to 8 run only for the winner of step 4, so a concurrent loser never recomputes depth.

### Procedures (R6, R8, R13)

All are guest-level procedures: a session is required, an anonymous user is enough. The router lives in `src/features/daily-dig/server/router.ts`, where the platform creates a stub; this spec replaces its body and adds no second router. Limits come from the platform's `limits.<class>` middleware in `src/server/api/rate-limit.ts`: every read uses `.use(limits.read)` (120 per minute) and `submit` uses `.use(limits.dailySubmit)` (10 per minute). This spec builds no limiter of its own.

| Procedure            | Kind     | Input                                                       | Output                                                                                                                                         |
| -------------------- | -------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `daily.today`        | query    | none                                                        | `{date, dayNumber, themes: {round, themeId, prompt, classes: string[]}[], challenge, nextPromptAt, rounds: Result[]}`                          |
| `daily.submit`       | mutation | `{date, round, drawing, label: string \| null, confidence}` | `Result`                                                                                                                                       |
| `daily.distribution` | query    | `{date, round}`                                             | `{date, round, themeId, total, top: {label, count, percent}[], other: {count, percent}}`                                                       |
| `daily.summary`      | query    | `{date}`                                                    | `{date, dayNumber, rounds: {round, drawing: Drawing \| null, label, tier, metres}[], totalMetres, layer, streak, beatPercent: number \| null}` |
| `daily.history`      | query    | `{limit?: number}` (default 30, max 100)                    | `{date, totalMetres, layer, roundsPlayed}[]`                                                                                                   |

`Result` is `{date, dayNumber, round, valid, label, tier: 1..6 \| null, metres, totalMetres, layer, streak, points: {depth, streakBonus}}`. `layer` is the id of a row of the layer table (R7.3). `totalMetres` is the sum of the stored depths of the date, so a repeat returns the stored values and a total that includes later rounds. The result is rebuilt from the stored row for a repeat: tier and depth come from storage and are never recomputed (R7.5), the points are read back from the ledger by (player, reason, `refKey`).

`admin.themeFailRates` (admin, read) is registered by admin-console and calls `themeFailRates(db, {from, to})` from `~/features/daily-dig/server`.

### Pure functions (signatures)

```ts
// packages/shared/contract/prompt-tiers.ts
export type Tier = 1 | 2 | 3 | 4 | 5 | 6;
export interface ThemeClass { label: string; tier: Tier }                       // classes are stored in rank order
export interface Theme { id: string; mood: Mood; prompt: string; difficulty: Difficulty; use: "D" | "DG"; classes: readonly ThemeClass[] }
export const TIER_METRES: Readonly<Record<Tier, number>>;                        // 4, 8, 15, 28, 45, 70
export const TIER_ROOM_BONUS: Readonly<Record<Tier, number>>;                    // 0, 40, 80, 120, 160, 200
export function tierForRank(rank: number, classCount: number): Tier;             // integer rule of prompt-themes.md section 3
export function tierOf(themeId: string, label: string): Tier | null;            // null when the theme or label is unknown
export function themeById(id: string): Theme | undefined;
export function roomEligible(theme: Theme, playerCount: number): boolean;

// schedule.ts
export const LAUNCH_DATE: string;                                                // "YYYY-MM-DD", see O1
export function utcDate(now: Date): string;                                      // "YYYY-MM-DD" in UTC
export function isSubmittableDate(date: string, now: Date): boolean;            // today, or yesterday before 02:00 UTC (R6.2)
export function dayNumber(date: string, launch?: string): number;                // 1 on the launch date
export interface ScheduledDay { themeIds: string[]; challenge: boolean }         // 7 ids in round order
export function promptForDate(date: string, launch?: string): ScheduledDay;

// validity.ts
// threshold: CONFIRM_CONFIDENCE_MIN (0.10), imported from packages/shared/contract, never redefined here
export function isValidAnswer(answer: { label: string | null; confidence: number }, classes: readonly string[]): boolean;
export type Outcome = "confirmed" | "timed_out" | "off_theme";
export function outcomeOf(answer: { label: string | null; confidence: number }, classes: readonly string[]): Outcome;  // null label: timed_out; valid: confirmed; else off_theme
export function canSubmit(guess: { label: string; confidence: number } | null): boolean;                         // false for null and below CONFIRM_CONFIDENCE_MIN

// layers.ts
export type LayerId = "sunny-lawn" | "wormy-soil" | "root-tangle" | "junk-drawer" | "clay-cellar" | "bone-attic" | "gem-pocket" | "gold-vein" | "candy-core";
export const LAYERS: readonly { id: LayerId; name: string; fromMetres: number }[];   // 0, 10, 40, 80, 130, 190, 250, 310, 400
export const MAX_TOTAL_DEPTH: 490;
export function roundDepth(tier: Tier | null): number;                           // TIER_METRES[tier], 0 for null
export function totalDepth(depths: readonly number[]): number;
export function layerOf(totalMetres: number): LayerId;                           // a boundary total is the deeper layer

// streak.ts
export function currentStreak(dates: readonly string[], today: string): number;
export function streakBonusFor(streak: number): number;                          // 50 when streak is a positive multiple of 7, else 0

// share.ts
export type ShareRound = { tier: Tier | null; metres: number };
export function buildShareText(r: { dayNumber: number; rounds: readonly ShareRound[] }): string;       // the total is the sum of the round metres
export function buildShareCard(r: { dayNumber: number; date: string; rounds: readonly ShareRound[]; accountName?: string; variant: "light" | "dark"; url?: string }): ShareCard;
```

`promptForDate` follows `prompt-themes.md` section 2. With `d = dayNumber(date, launch) - 1` and an order list of length `N`, round `i` is `order[(((7 * d + i) % N) + N) % N]`. The list is `SPOOKY_THEME_ORDER` for 25 to 31 October (UTC), else `DAILY_THEME_ORDER`. On the third Thursday of a month (UTC weekday 4, day of month 15 to 21) outside the spooky week, round 7 is `WILDCARD_THEME_IDS[(month - 1) % 4]` and `challenge` is true. `layerOf` picks the last layer whose `fromMetres` is at most the total, with integers only. `buildShareText` maps tiers to squares (Crumb 🟫, Pebble ⬜, Nugget 🟨, Crystal 🟦, Relic 🟧, Moonstone 🟪, null ⬛). `buildShareCard` returns the title, date, layer name, total, footer link, the 7 rounds with tier and depth for the shaft, and the account name only when given; it has no field for a label, prompt or theme.

### Round reducer (R1.7, R4)

States: `loading`, `ready`, `countdown`, `drawing`, `submitting`, `dig`, `others`, `summary`, `model-error`, `offline`, `rejected`. `RoundState` also holds `round` (1 to 7, the round being played), `practice` and the stored `results`.

| Event                      | From          | To                   | Notes                                                                                                               |
| -------------------------- | ------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `MODEL_READY`              | `loading`     | `ready`              | If the player had already pressed start, go straight to `countdown` (R4.2).                                         |
| `MODEL_FAILED`             | `loading`     | `model-error`        | Round unused (R4.3).                                                                                                |
| `RETRY`                    | `model-error` | `loading`            |                                                                                                                     |
| `START`                    | `ready`       | `countdown`          | Records `startedAtMs`.                                                                                              |
| `START`                    | `loading`     | `loading`            | Remembers the press.                                                                                                |
| `TICK(nowMs)`              | `countdown`   | `drawing`            | When `nowMs - startedAtMs >= 3000`; records `drawStartMs`.                                                          |
| `TICK(nowMs)`              | `drawing`     | `submitting`         | When `nowMs - drawStartMs >= 20000`: the answer is `{label: null, confidence: 0}` (R4.4, R4.5, A10).                |
| `SUBMIT(guess)`            | `drawing`     | `submitting`         | The tap on the enabled button; ignored when `canSubmit(guess)` is false and in any other phase (R4.6, R4.8, R4.12). |
| `SUBMIT_OK(result)`        | `submitting`  | `dig`                | Stores the result (R4.14). In practice mode the result is null and the dig is skipped to `others`.                  |
| `DIG_DONE`                 | `dig`         | `others`             | The dig or the fail beat ended or was skipped.                                                                      |
| `NEXT`                     | `others`      | `ready` or `summary` | `ready` with `round + 1`; `summary` when the stored round was 7.                                                    |
| `SUBMIT_OFFLINE`           | `submitting`  | `offline`            | Pending entry kept (R12.1).                                                                                         |
| `ONLINE`                   | `offline`     | `submitting`         |                                                                                                                     |
| `SUBMIT_REJECTED(message)` | `submitting`  | `rejected`           | `BAD_REQUEST` or `FORBIDDEN`; pending entry cleared (R12.5).                                                        |
| `RECOVERED(result)`        | any           | `dig`                | A pending entry sent at page load succeeded (R12.3).                                                                |
| `PRACTICE`                 | `summary`     | `ready`              | `practice` true, round 1, no stored results (R4.11).                                                                |

`START` and `MODEL_READY` carry `nowMs` so the reducer records `startedAtMs` without reading a clock. `roundClock(state, nowMs)` derives the countdown step and seconds left for display. `initialRound({ nextRound })` starts at the next unplayed round after a reload (R1.7). Rate-limit waiting stays in the hook (phase stays `submitting`), following `planRetry` in `submit-outcome.ts`.

Timing constants: `COUNTDOWN_MS = 3000`, `ROUND_MS = 20000`, `GUESS_INTERVAL_MS = INFERENCE_INTERVAL_MS`. Any event not listed for a state leaves the state unchanged.

### Client storage

`pending.ts` stores a JSON list under the key `oddsketch.daily.pending`: one entry `{date, round, drawing, label, confidence}` per unsent round. `loadPending(store, now)` returns the entries sorted by round, and drops and removes any entry that fails to parse against `submitInputSchema` or whose date `isSubmittableDate(date, now)` refuses (R12.2). The hook sends them in round order (R12.1).

### Retention

Daily-dig has no retention code. The platform's `runRetention(db, now)` (platform design, section 8.1) clears `daily_submissions.strokes` older than 30 days from its own cron route and reports it as `strokesCleared`; platform property P6 tests it. Daily-dig only has to cope with null `strokes` (R14.2).

### Seed data

`scripts/seed-daily-demo.ts` sets `players.is_seed = true` on every fake player it creates (R16.3). No other daily-dig code reads or writes `is_seed`. Removal is the platform's `scripts/unseed.ts`.

### Error handling

| Condition                                                  | Code                                         | Client behaviour                                          |
| ---------------------------------------------------------- | -------------------------------------------- | --------------------------------------------------------- |
| No session                                                 | `UNAUTHORIZED`                               | The app signs in anonymously and retries once             |
| Bad input, date out of range, chart for a date after today | `BAD_REQUEST`                                | Discard pending, show error (R12.5)                       |
| Chart for a round the player has not submitted             | `FORBIDDEN`                                  | Show the start screen of that round                       |
| Rate limit                                                 | `TOO_MANY_REQUESTS` with `retryAfterSeconds` | Wait, retry (R12.4)                                       |
| Network failure                                            | none (fetch error)                           | Offline state, retry (R12.1)                              |
| Database error                                             | `INTERNAL_SERVER_ERROR`                      | Offline state, retry; the transaction left nothing behind |

## Decided in planning (2026-11-26)

- Depth is exactly `TIER_METRES` of the fixed tier, with no clamp; the tier is stored next to the depth and the layer is derived from the total (R7).
- `LAUNCH_DATE = "2026-12-04"` (O1); `SHARE_URL = "oddsketch.app"` is a one-line placeholder for "the app URL" (R11.2) until a deploy URL exists.
- The spooky week (R2.6) uses `SPOOKY_THEME_ORDER` with the same index rule and its own length; the schedule has no weekday rhythm.
- A repeat submit (R6.4) reports the streak as of the submission's own date and the points read back from the ledger by (player, reason, `refKey`); a grace-window submit for yesterday shows the streak ending yesterday.
- No read in this spec exposes the streak before playing (R9.2, R9.3 are met by `currentStreak`, which the home hub, an app-shell screen, will call when it is specified).
- `roomEligible` checks the class count only (R2.8); the `use` mark of `prompt-themes.md` section 5 is exposed as data for ghost-rooms to filter.
- `TOO_MANY_REQUESTS` carries `data.retryAfterSeconds` (platform 5.4); the client's 5 s fallback is only a guard for a malformed value.
- The fake recogniser is the shipped default until spike S1 delivers doodle-recognition, so a real run stores fake labels until then.
- The summary screen's Draw button links to `/board` (the Doodle Requests billboard).
- The server does not enforce round order; the client plays 1 to 7 in order and the summary needs all 7 rows (R6, S8).

## Correctness properties

Each is a property-based test (`.kiro/steering/testing.md`). Property 1 is the one TRACKER T10 assigns to this spec.

- **Property 1: depth follows the fixed tier, adds up and maps to one layer.** For any two tiers `t1 <= t2`, `roundDepth(t1) <= roundDepth(t2)`; for any list of up to 7 tiers or nulls, `totalDepth` equals the sum of the round depths and is at most 490; for any total from 0 to 490, `layerOf(total)` is the layer whose `fromMetres` is at most the total and whose next layer starts above it, and a total equal to a boundary gives the deeper layer. Validates R7.1 to R7.4, R7.6.
- **Property 2: the schedule is deterministic, fair and sparse in wildcards.** For any date, `promptForDate(date)` called twice gives equal results; its 7 ids are distinct and known; no two adjacent rounds share a mood and at most 3 themes are hard; outside 25 to 31 October and without a challenge the ids equal `DAILY_THEME_ORDER[(7 * d + i) mod N]`; for any date on 25 to 31 October the ids come from `SPOOKY_THEME_ORDER`. For any run of consecutive dates inside one calendar month, at most one has `challenge = true`, and every challenge date is a third Thursday with a wildcard on round 7 only. Validates R1.2, R2.4 to R2.7, R2.11.
- **Property 3: the streak is the length of the run ending today or yesterday.** For any set of distinct UTC dates and any `today`, `currentStreak(dates, today)` equals the length of the longest run of consecutive dates that ends on `today` or the day before and contains no gap, and is 0 when neither date is in the set; adding a date never lowers the streak; the input order does not matter. Validates R9.1 to R9.3.
- **Property 4: the share text and card have a fixed shape and take no answer text.** For any day number from 1 to 10000 and any 7 rounds of tiers or null, `buildShareText` returns one line that matches `^OddSketch Daily Dig #<day number> · <total> m · <strip>$`, where the strip has exactly 7 squares from the set of R11.1 in round order. `buildShareCard` returns an object with no label, prompt or theme field. The functions take no label, prompt or class list, so none can appear. Validates R11.1 to R11.3. A unit example adds the check that a run with a `cat` round produces text and card data that do not contain `cat`.
- **Property 5: tier data is well formed.** For every theme of the committed module, `tierForRank` over its class count gives rank 1 a Crumb, rank `n` a Moonstone and a non-decreasing tier in between, and the stored tiers equal that rule. Validates R3.3, R3.8.

Properties 2 to 5 are ours, not T10's. If the owner wants only T10's seven, drop 2 to 5; their example tests remain.

## Test strategy

- Unit (`*.test.ts`, Node project): prompt data invariants, tier rule, schedule, validity, layers, streak, share, round reducer, pending storage (with a stub `Storage`), schemas.
- Property (`*.test.ts` using fast-check, once added): properties 1 to 5.
- Database (`*.db.test.ts`): `service.db.test.ts` for the transaction, idempotence, concurrency (two `Promise.all` submits), the unique constraint, the distribution gate, the summary and the fail-rate query; `router.db.test.ts` for auth, validation, the yesterday grace window and the two rate limits with an injected clock. The `strokes`-cleanup test belongs to the platform (P6), not here. A fail round stores its label (null for a timeout or "none of these") and writes no counter.
- No component tests (`*.test.tsx`): the repo has no DOM test project and jsdom was rejected. Logic lives in pure modules (`roundReducer`, share, streak, pending) that the unit project covers.
- Postponed, not required: a Playwright end-to-end test `e2e/daily.spec.ts`, until a frontend exists (requirements, Postponed P1).

## Risks

- Early-day "what others drew" charts hold few answers and are social info only. Accepted; the demo day is covered by preloaded fake data (R16, task 17).
- The fixed tiers are only as good as the pipeline's ranking. The team review (R3.4) and the fail-rate query (R8.8) are the checks; a fix is a pull request that changes the data module.
- The platform's exact names for the ledger and the guest procedure are not final; tasks 14 and 16 start only when the platform schema task is done.
