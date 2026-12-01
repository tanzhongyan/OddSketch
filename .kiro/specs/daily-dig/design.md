# Design: daily-dig

Read `requirements.md` first. Numbers like "R6.3" point at its requirements. Paths marked (planned) do not exist yet.

## Approaches considered

### Where rarity is set

| Option                                                                                                                                | Verdict                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. A fixed tier per class and theme in a committed data module in `packages/shared/contract`, built once by an offline pipeline (S50) | Chosen. Depth is a lookup (`tierOf`), the same for every player and every day, so a score is explainable and testable. Rooms, the Worker and the app import the same module (S41). |
| B. A count query at submit time over the day's stored rounds, with depth set by the label's share                                     | Rejected. Depth would move with who played, early-day shares are noisy, and rooms could not reuse it.                                                                              |
| C. A tally table or a nightly job that recomputes class tiers                                                                         | Rejected by S50 and TRACKER T6. It adds a second write that can drift from the rows.                                                                                               |

### How a date gets its 7 themes

| Option                                                                                                         | Verdict                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Seeded no-repeat cycles per pool, filled date by date with a valid-day check, computed purely from the date | Chosen. Meets S61: no repeat until the pool is used, at most 2 shared classes, the same answer everywhere. A run from 2026 to 2040 takes about 150 ms and is memoised. |
| B. A fixed ordered list read with `(7 × d + i) mod N`, or 7 consecutive single-theme dates                     | Rejected. Neighbouring dates overlap or repeat in a fixed pattern, and the order cannot avoid shared classes without a hand-built list.                                |
| C. An independent shuffle seeded by each date                                                                  | Rejected. Two dates cannot know about each other, so themes repeat before the pool is used.                                                                            |
| D. A cron job that writes tomorrow's row                                                                       | Rejected. A job that fails at midnight leaves no prompt, and the rule would not be testable as a pure function.                                                        |

The row is still created lazily on first read (insert, do nothing on conflict, then read), and a stored row wins afterwards (R1.3, R1.4).

### How the round is driven

| Option                                                                                                         | Verdict                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. A pure reducer `(state, event) => state` with an injected clock, and a thin React hook that feeds it events | Chosen. The countdown, the 30 s deadline, the pause for a power-up, the 7-round loop, loading and failure rules are testable in the Node project without a DOM. |
| B. State inside one big component                                                                              | Rejected. Timer and failure rules would only be testable through the DOM.                                                                                       |

### How deep the shaft art goes

| Option                                                                                    | Verdict                                                                                                              |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| A. One fixed world from the sky to `SHAFT_FLOOR_METRES`, with the heart rock as the floor | Chosen. The art never runs out at any depth or view height, and the camera has fixed bounds.                         |
| B. Ground drawn a fixed distance below the target depth                                   | Rejected. On a tall view at a shallow depth the ground ends inside the view and the container colour shows below it. |

## Chosen design

### Module map

Pure modules and server code under `src/features/daily-dig/`. Pure modules have no React, DOM or database imports (R15.2). The prompt data and the tier rule live in `packages/shared/contract` and `scripts/prompt-tiers/`.

| File                                       | Responsibility                                                                                                                                                                                             | Requirements             |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `packages/shared/contract/prompt-tiers.ts` | Types (`Theme`, `ThemeClass`, `Tier`, `Pool`), `TIER_METRES`, `TIER_ROOM_BONUS`, `tierForRank`, `tierOf`, `themeById`, `roomEligible`, `EXCLUDED_CLASSES`, `CREDIT_LINE`                                   | R2.1, R2.2, R2.13, R3    |
| `packages/shared/contract/prompt-data.ts`  | Generated and committed: the 120 themes with pool, ranked and tiered classes, and the pipeline header comment                                                                                              | R2.1 to R2.3, R3.4, R3.5 |
| `scripts/prompt-tiers/`                    | Offline pipeline (stages a to f), not in the app bundle; writes `prompt-data.ts`                                                                                                                           | R3.4, R3.6, R3.7         |
| `schedule.ts`                              | `utcDate`, `dayNumber`, `isSubmittableDate`, `addDays`, `nextPromptAt`, `LAUNCH_DATE`                                                                                                                      | R1.1, R1.6, R6.2         |
| `rotation.ts`                              | `scheduleForDate`, `dayLayout`, `validDay`, the rotation constants                                                                                                                                         | R2.4 to R2.12, R18.2     |
| `validity.ts`                              | `isValidAnswer`, `outcomeOf`, `answerFromGuesses`                                                                                                                                                          | R5                       |
| `layers.ts`                                | `LAYERS`, `layerOf`, `roundDepth`, `totalDepth`, `MAX_TOTAL_METRES`, `CORE_METRES`                                                                                                                         | R7                       |
| `streak.ts`                                | `currentStreak`, `streakBonusFor`                                                                                                                                                                          | R9, R10.2                |
| `share.ts`                                 | `buildShareText`, `buildShareCard` (the data of the image, no pixels)                                                                                                                                      | R11                      |
| `round.ts`                                 | `roundReducer`, `initialRound`, `roundClock`, the timing constants                                                                                                                                         | R1.7, R4, R17            |
| `hints.ts`                                 | `thingsThatCount(classes, guessLabel)`: the sorted, readable hint rows                                                                                                                                     | R4.15, R4.16             |
| `submit-outcome.ts`                        | `classifySubmitError`, `retryDelayMs`, `planRetry`                                                                                                                                                         | R12                      |
| `pending.ts`                               | `savePending`, `loadPending`, `clearPending` over an injected `KeyValueStore`                                                                                                                              | R12                      |
| `schemas/daily.ts`                         | Re-exports of the contract schemas in `packages/shared/contract/api/daily.ts`                                                                                                                              | R6.1, R8                 |
| `server/service.ts`                        | `ensurePrompt`, `overridePrompt`, `submitDaily`, `getToday`, `getDistribution`, `getSummary`, `getHistory`, `themeFailRates`                                                                               | R1, R6 to R10, R14, R18  |
| `server/router.ts`                         | `dailyRouter`: procedures, rate limits                                                                                                                                                                     | R6, R8, R13              |
| `server/index.ts`                          | Server entry for scripts and the admin router: `ensurePrompt`, `overridePrompt`, `insertSubmission`, `themeFailRates`                                                                                      | R8.9, R16, R18           |
| `run/`                                     | The frontend's run engine, port and fixture port; the fixture port builds today from `scheduleForDate`                                                                                                     | R1, R4                   |
| `components/`                              | `daily-page.tsx`, `daily-round.tsx`, `things-that-count.tsx` (planned), `dig-scene.tsx`, `shaft.tsx`, `shaft-column.tsx`, `others-drew.tsx`, `daily-summary.tsx`, `share-button.tsx`, `use-daily-round.ts` | R4, R11, R15, R17, R19   |
| `index.ts`                                 | Barrel (R15.1)                                                                                                                                                                                             | R15                      |

`themes.ts` moves into the contract data module, and `rarity.ts` (live share-based strata) is deleted with its tests; nothing reads a share to score (S50). `rotation.ts` holds the date shuffle. Delete `promptForDate`, `ROTATION`, `HAUNTED_WEEK` and `WILDCARDS` from `schedule.ts`.

Outside the folder: `scripts/seed-daily-demo.ts` (planned, R16) and `src/app/daily/page.tsx`. `src/server/api/root.ts` already registers `daily: dailyRouter`; this spec never edits `root.ts`. `admin.themeFailRates`, `admin.daily.schedule`, `admin.daily.override` and `admin.daily.clearOverride` belong to admin-console; they call `themeFailRates`, `scheduleForDate` and `overridePrompt` from `~/features/daily-dig/server`.

### Exports for other specs

The contract package exports the prompt data, `TIER_METRES`, `TIER_ROOM_BONUS`, `tierOf`, `themeById` and `roomEligible`. `unusedClasses` and `pickNextTheme` sit in the same package, are specified by recognition-and-confirm Requirement 5 and are built by ghost-rooms; daily-dig does not call them. The daily-dig barrel exports `scheduleForDate`, `validDay` and the rotation constants for admin-console's form checks.

### Imports from other specs

| From                                                  | Import                                                                                                                                                                            | Used for           |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `~/features/canvas-engine`                            | `Drawing`, the canvas and tool components                                                                                                                                         | R6.1, R4.2, R15.3  |
| `~/features/doodle-recognition`                       | `recognizeDoodle(strokes)`, `preloadRecognizer`, `Guess`                                                                                                                          | R4.8, R4.9         |
| `packages/shared/contract`                            | `INFERENCE_INTERVAL_MS`, the drawing schema, the `daily` API schemas, the prompt data module                                                                                      | R2, R3, R5, R6, R7 |
| `~/features/power-ups`                                | `PowerUpButton`, `useDailyPowerUp` (`onOpen`, `onCancel`, `onApplied(roundMs)`), which drives the `RedeemDialog` of `~/shared/components/crayon/redeem-dialog` (shop-and-profile) | R17                |
| `~/shared/components/ad-slot` (app-shell-and-comfort) | `AdSlot`, `AD_SLOTS` with `daily-side` and `daily-bottom`                                                                                                                         | R19                |
| platform                                              | `players`, `dailyPrompts`, `dailySubmissions` tables, `protectedProcedure`, `limits`                                                                                              | R1 to R10          |
| sponsor-and-cosmetics                                 | `earnPlayPoints` from `~/features/points`, which applies the caps                                                                                                                 | R10                |
| power-ups                                             | `power_up_uses` read for `assisted` and `powerUp` per round                                                                                                                       | R8.5 to R8.7       |
| sponsor-and-cosmetics                                 | The equipped tool of the player, for the dig sprite and the core-break quirk                                                                                                      | R15.4              |

If a name differs when the other spec lands, change the import, not this spec.

### Data flow of one run

1. `/daily` calls `daily.today`. The server runs `ensurePrompt(date)`: it computes `scheduleForDate(date)`, inserts the row with do-nothing-on-conflict, then reads the row. It returns the 7 themes (prompt text and class labels, no tiers), the challenge flag and the caller's stored rounds.
2. If all 7 rounds are stored, the page shows the end-of-day summary (`daily.summary`) with a countdown. Otherwise it resumes at the next unplayed round, shows the start screen with the "Things that count" list and calls `preloadRecognizer()`.
3. `roundReducer` moves `loading` to `ready` to `countdown` to `drawing` to `submitting` to `dig` to `others`, then back to `ready` for the next round, or to `summary` after round 7. A power-up moves `drawing` to `paused` and back (below).
4. In `drawing`, the recognition loop runs `recognizeDoodle(strokes)` at most every `INFERENCE_INTERVAL_MS` when the strokes changed, and the screen shows the overall top-1 guess. The matching "Things that count" entry is marked.
5. The `Bury it: <top guess>` button submits the current top-1 guess at any moment once a guess exists. The first tap locks the canvas; the hook writes the pending submission to local storage and calls `daily.submit` with `{date, round, drawing, label, confidence}`. When `ROUND_MS` of drawing time ends with no submit, or the canvas is empty, the hook submits `{label: null, confidence: 0}`.
6. The server validates, runs one transaction (below) and returns the round result. The client clears the pending entry and plays the dig (or the fail beat) to the new total.
7. The hook then loads `daily.distribution` for that date and round and offers the next round. After round 7 it loads `daily.summary` and shows the summary with the share button and, for an assisted run, the "Dug with help" tag.

### Rotation

`scheduleForDate(date: string): ScheduledDay`, pure, memoised in module scope. The rules are `prompt-themes.md` section 2; this section gives the shapes and the algorithm.

```ts
export type Pool = "main" | "spooky" | "wildcard";
export const SCHEDULE_EPOCH = "2026-01-01";
export const DAY_MAX_SHARED_CLASSES = 2;
export const DAY_MAX_HARD = 3;
export const ROTATION_MIN_GAP_DAYS = 7;
export const ROTATION_MAX_SALT = 20;
export interface ScheduledSlot {
  themeId: string;
  pool: Pool;
  cycle: number;
}
export interface ScheduledDay {
  challenge: boolean;
  slots: readonly ScheduledSlot[];
} // 7 slots in round order
export function dayLayout(date: string): { pools: readonly Pool[]; challenge: boolean }; // the pool of each round
export function validDay(
  themeIds: readonly string[],
):
  | { ok: true }
  | { ok: false; reason: "count" | "unknown" | "duplicate" | "shared_classes" | "too_hard" };
export function scheduleForDate(date: string): ScheduledDay; // RangeError before SCHEDULE_EPOCH
```

Algorithm, run from `SCHEDULE_EPOCH` forward and cached up to the latest date asked:

1. `dayLayout` gives each round's pool: 25 to 31 October puts `spooky` on rounds 6 and 7; a third Thursday outside that week puts `wildcard` on round 7 and sets `challenge`; every other round is `main`.
2. Each pool keeps a stream state: the cycle number, the salt, and the remaining list of the current cycle, which starts as `shuffle(pool themes sorted by id, seed "<pool>:<cycle>:<salt>")`. The shuffle is Fisher–Yates over `seededRandom(seed)` from the contract's `random.ts` (mulberry32 seeded by an FNV-1a hash of the seed string), the same generator ad-bounties pairing uses.
3. For each date, fill the special rounds first, then the `main` rounds, in round order. For a slot, take the first theme of the remaining list that keeps the day valid (`validDay` over the picks so far) and did not appear in the previous `ROTATION_MIN_GAP_DAYS` dates. When the remaining list is empty, start the next cycle and keep filling.
4. If no remaining theme fits a slot while the list is not empty, roll the pool's stream back to the first slot of the current cycle, add 1 to the salt and replay from there. More than `ROTATION_MAX_SALT` tries throws; the pipeline check makes sure the committed data never gets there.

The cycle number in each slot makes the S61 rule testable from the public result (R2.7). `ensurePrompt` stores `slots.map((s) => s.themeId)` and `challenge`.

### The submit transaction

`submitDaily(db, now, playerId, input)` does, in one transaction:

1. Reject a date that is not `utcDate(now)`, unless it is the previous day and `now` is before 02:00 UTC (`isSubmittableDate`, R6.2).
2. `ensurePrompt(input.date)`, then take the theme id at position `input.round` of the row's `theme_ids`.
3. Compute `valid = isValidAnswer(input.label, theme.classes)`: the label is in the class list. The confidence is stored and never read here (R5.3).
4. Insert the round with do-nothing-on-conflict on (player, date, round). If nothing was inserted, read the existing row and return its result (R6.4, R6.5).
5. If the insert won and the round is valid: `tier = tierOf(themeId, label)` and `depth = TIER_METRES[tier]`. If not valid: tier null and depth 0. Update the row. No counter row is written (R6.10).
6. Read the player's round dates (newest 400 at most) and compute the streak with `currentStreak`.
7. Credit points through `earnPlayPoints`: `daily` (`refKey` `<date>#<round>`) if depth > 0, and `daily_streak` (`refKey` the date) when this is the player's first stored round of the date and `streakBonusFor(streak) > 0`.
8. Sum the stored depths of the date for `totalMetres` and derive the layer with `layerOf`.

Steps 5 to 8 run only for the winner of step 4.

### The override

`overridePrompt(db, { date, themeIds, actorId }): Promise<PromptRow>` (R18):

1. `BAD_REQUEST` for an invalid date or when `validDay(themeIds)` fails; the error message names the reason. Any valid date may be overridden, today included, while it has no stored round.
2. In one transaction, lock the `daily_prompts` row of the date if it exists, then count `daily_submissions` for the date. Any row gives `CONFLICT`.
3. Upsert the row with the 7 ids and `challenge = themeIds.some((id) => themeById(id)?.pool === "wildcard")`.
4. Return the row. `actorId` is passed through for admin-console's audit row and is not stored here.

The lock in step 2 and the submit's `ensurePrompt` insert serialise on the row, so a submit and an override of the same date cannot both win.

`clearOverride(db, { date, actorId })` runs the same steps with `scheduleForDate(date)` as the theme ids. `scheduleView(db, { from, to })` reads the stored rows and a per-date count of stored rounds in one query, fills the other dates from `scheduleForDate`, and sets `played` when the count is above 0. A stored row whose ids differ from the rotation has `source: "override"`. Who set it and when come from admin-console's audit rows.

### Procedures (R6, R8, R13)

All are guest-level procedures: a session is required, an anonymous user is enough. Every read uses `.use(limits.read)` and `submit` uses `.use(limits.dailySubmit)`.

| Procedure            | Kind     | Input                                                       | Output                                                                                                                                                                      |
| -------------------- | -------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `daily.today`        | query    | none                                                        | `{date, dayNumber, themes: {round, themeId, prompt, classes: string[]}[], challenge, nextPromptAt, rounds: Result[]}`                                                       |
| `daily.submit`       | mutation | `{date, round, drawing, label: string \| null, confidence}` | `Result`                                                                                                                                                                    |
| `daily.distribution` | query    | `{date, round}`                                             | `{date, round, themeId, total, top: {label, count, percent}[], other: {count, percent}}`                                                                                    |
| `daily.summary`      | query    | `{date}`                                                    | `{date, dayNumber, rounds: {round, drawing \| null, label, tier, metres, powerUp: PowerUpId \| null}[], totalMetres, layer, streak, assisted, beatPercent: number \| null}` |
| `daily.history`      | query    | `{limit?: number}` (default 30, max 100)                    | `{date, totalMetres, layer, roundsPlayed, assisted}[]`                                                                                                                      |

`Result` is `{date, dayNumber, round, valid, outcome, label, tier: 1..6 \| null, metres, totalMetres, layer, streak, points: {depth, streakBonus}}`. A repeat rebuilds the result from the stored row: tier and depth come from storage (R7.5), points from the ledger by (player, reason, `refKey`). `assisted` and `powerUp` come from `power_up_uses` with `mode = 'ranked'`, the player and the date, and `voided_at is null` (power-ups design, "Dug with help data"). fe-be-contract adds the two fields to `packages/shared/contract/api/daily.ts`.

### Pure functions (signatures)

```ts
// packages/shared/contract/prompt-tiers.ts
export type Tier = 1 | 2 | 3 | 4 | 5 | 6;
export type Pool = "main" | "spooky" | "wildcard";
export interface ThemeClass { label: string; tier: Tier }                       // classes are stored in rank order
export interface Theme { id: string; pool: Pool; mood: Mood; prompt: string; difficulty: Difficulty; use: "D" | "DG"; classes: readonly ThemeClass[] }
export const TIER_METRES: Readonly<Record<Tier, number>>;                        // 4, 8, 15, 28, 45, 70
export const TIER_ROOM_BONUS: Readonly<Record<Tier, number>>;                    // 0, 40, 80, 120, 160, 200
export function tierForRank(rank: number, classCount: number): Tier;
export function tierOf(themeId: string, label: string): Tier | null;
export function themeById(id: string): Theme | undefined;
export function roomEligible(theme: Theme, playerCount: number): boolean;

// validity.ts
export function isValidAnswer(label: string | null, classes: readonly string[]): boolean;            // label in the list
export type Outcome = "confirmed" | "timed_out" | "off_theme";
export function outcomeOf(label: string | null, classes: readonly string[]): Outcome;               // null: timed_out
export function answerFromGuesses(guesses: readonly Guess[] | null | undefined): { label: string | null; confidence: number };

// hints.ts
export interface HintRow { label: string; text: string; current: boolean }
export function thingsThatCount(classes: readonly string[], guessLabel: string | null): HintRow[];  // sorted by text

// layers.ts
export const MAX_TOTAL_METRES = 490;
export const CORE_METRES = 400;
export function roundDepth(tier: Tier | null): number;
export function totalDepth(depths: readonly number[]): number;
export function layerOf(totalMetres: number): LayerId;                           // a boundary total is the deeper layer
```

`streak.ts`, `share.ts` and `schedule.ts` keep their signatures. The share text and card take no label, prompt or class list.

### Round reducer (R1.7, R4, R17)

States: `loading`, `ready`, `countdown`, `drawing`, `paused`, `submitting`, `dig`, `others`, `summary`, `model-error`, `offline`, `rejected`. `RoundState` also holds `round` (1 to 7), `practice`, `results`, `drawStartMs`, `roundMs` (the length of the current drawing time), `pausedAtMs` and `powerUp` (the id used this round, or null).

| Event                                  | From          | To                   | Notes                                                                                         |
| -------------------------------------- | ------------- | -------------------- | --------------------------------------------------------------------------------------------- |
| `MODEL_READY`                          | `loading`     | `ready`              | If the player had already pressed start, go straight to `countdown` (R4.3).                   |
| `MODEL_FAILED`                         | `loading`     | `model-error`        | Round unused (R4.4).                                                                          |
| `RETRY`                                | `model-error` | `loading`            |                                                                                               |
| `START(nowMs)`                         | `ready`       | `countdown`          | Records `startedAtMs`. In `loading` it only remembers the press.                              |
| `TICK(nowMs)`                          | `countdown`   | `drawing`            | When `nowMs - startedAtMs >= COUNTDOWN_MS`; sets `drawStartMs` and `roundMs = ROUND_MS`.      |
| `TICK(nowMs)`                          | `drawing`     | `submitting`         | When `nowMs - drawStartMs >= roundMs`: the answer is `{label: null, confidence: 0}` (R4.6).   |
| `SUBMIT(guess)`                        | `drawing`     | `submitting`         | The tap on the enabled button; ignored for a null guess and in any other phase (R4.7, R4.12). |
| `POWER_UP_OPEN(nowMs)`                 | `drawing`     | `paused`             | Ignored when `powerUp` is set (A29). Records `pausedAtMs` (R17.2).                            |
| `POWER_UP_CANCEL(nowMs)`               | `paused`      | `drawing`            | `drawStartMs += nowMs - pausedAtMs`, so the time left is unchanged (R17.3).                   |
| `POWER_UP_APPLIED(id, roundMs, nowMs)` | `paused`      | `drawing`            | `drawStartMs = nowMs`, `roundMs` from the event, `powerUp = id` (R17.4, R17.6).               |
| `TICK(nowMs)`                          | `paused`      | `paused`             | Time does not count (R17.7).                                                                  |
| `SUBMIT_OK(result)`                    | `submitting`  | `dig`                | Stores the result. In practice mode the result is null and the dig is skipped to `others`.    |
| `DIG_DONE`                             | `dig`         | `others`             |                                                                                               |
| `NEXT`                                 | `others`      | `ready` or `summary` | `ready` with `round + 1` and `powerUp` null; `summary` after round 7.                         |
| `SUBMIT_OFFLINE`                       | `submitting`  | `offline`            | Pending entry kept (R12.1).                                                                   |
| `ONLINE`                               | `offline`     | `submitting`         |                                                                                               |
| `SUBMIT_REJECTED(message)`             | `submitting`  | `rejected`           | Pending entry cleared (R12.5).                                                                |
| `RECOVERED(result)`                    | any           | `dig`                | A pending entry sent at page load succeeded (R12.3).                                          |
| `PRACTICE`                             | `summary`     | `ready`              | `practice` true, round 1, no stored results (R4.11).                                          |

`roundClock(state, nowMs)` derives the countdown step and seconds left: `ceil(max(0, roundMs - (nowMs - drawStartMs)) / 1000)` while drawing, the frozen value at `pausedAtMs` while paused, and `ROUND_MS / 1000` before. Timing constants: `COUNTDOWN_MS = 3000`, `ROUND_MS = 30000`, `GUESS_INTERVAL_MS = INFERENCE_INTERVAL_MS`. Any event not listed for a state returns the same state object.

The hook maps `useDailyPowerUp` callbacks to events: `onOpen` to `POWER_UP_OPEN`, `onCancel` to `POWER_UP_CANCEL`, `onApplied(roundMs)` to `POWER_UP_APPLIED`, each with `performance.now()`. While `paused` the hook disables the canvas and the recognition loop.

### Copy that names the round length

Every line below reads `ROUND_MS / 1000` instead of a literal (R4.1):

| File                                                        | Reads `ROUND_MS / 1000` in                                                               |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `src/features/daily-dig/round.ts`                           | `ROUND_MS = 30000`, the source                                                           |
| `src/features/daily-dig/components/daily-round.tsx`         | "Seven rounds, {s} s each." and "Draw the prompt in {s} seconds. …"                      |
| `src/app/daily/page.tsx`                                    | "Seven {s}-second doodles. …" in the page description                                    |
| `src/features/home-hill/copy.ts`                            | "Draw 7 things, {s} seconds each. …"                                                     |
| `src/features/daily-dig/components/daily-round.stories.tsx` | `secondsLeft`                                                                            |
| `src/shared/components/crayon/timer-bar.stories.tsx`        | `totalSeconds` and `secondsLeft`                                                         |
| `src/features/daily-dig/round.test.ts`                      | the `ROUND_MS` value and the cases at `ROUND_MS - 1`, `ROUND_MS` and `ROUND_MS - 999` ms |
| `src/features/daily-dig/run/engine.test.ts`                 | "draws for the full round by the monotonic clock"                                        |

Both tests assert against `ROUND_MS`, never a literal (S5).

### Things that count (R4.15 to R4.17)

`thingsThatCount(classes, guessLabel)` returns one row per class with `text = guessText(label)`, sorted by `text`, with `current` true for the row whose label equals the guess. `ThingsThatCount` renders the rows as a plain list headed "Things that count". At 1180 px and wider it sits in the right column above `daily-side`; from 700 to 1179 px it sits under the round bar; under 700 px it is a disclosure button "Things that count (8)" under the round bar that opens the list inline above the canvas frame and closes on a second tap. The list is not a live region; the round's existing announcer already speaks the guess.

### Shaft

What we saw. A fixture run with totals from 0 to 420 m at 1024, 1440, 1920 and 2560 px wide found no point where the column ends above the view past 280 m. Two things put sky colour into the column instead:

1. In Dark, the Gem Pocket fill (`stratum-7` `#2F2A6B`, 250 to 310 m) is ΔE76 8.7 from the current Dark `sky-scene` `#241A52`. At a dig face near 280 m the walls around the hole read as the night sky showing through.
2. `ShaftView` draws ground only 260 m below the target depth (`GROUND_BELOW_METRES`), inside a container whose background is `bg-sky-scene`. On a tall view at a shallow depth the bands end inside the view and the sky colour shows below them: 324 px at 0 m on 2560×1440 and 268 px on 800×1280.

The fix:

- `SHAFT_FLOOR_METRES = MAX_TOTAL_METRES + 20` (510). `Shaft` takes `floorMetres` instead of `extraMetres`, and `ShaftView` always draws from the sky to `SHAFT_FLOOR_METRES`, whatever the target (R15.10).
- Candy Core spans 400 to 490 m with its lava bubbles and lollipop crystals. From 490 m to the floor the heart rock fills the column: concentric candy rings in the `stratum-9` colours with the heartbeat pulse of `motion-and-strata.md` (1200 ms loop, still under reduced motion). The hole never enters it, because no total passes 490 m (R15.11).
- The `ShaftView` container background becomes the heart rock colour, not `bg-sky-scene`. The sky is drawn only in its own band at the top (R15.12).
- The camera is `clamp(facePx - viewHeight × FACE_AT, 0, max(0, contentHeight - viewHeight))`, so it never scrolls past the floor.
- A unit test over `packages/shared/tokens.ts` converts each stratum fill and the sky fill to CIELAB and checks ΔE76 of at least 15 against the sky and at least 10 between neighbours, in Light and Dark (R15.13). The Dark `sky-scene` `#262532` of app-shell-and-comfort (A31) puts `stratum-7` at ΔE76 34.8 from the sky, so the strata keep their colours, and this test keeps them apart.
- The summary shaft and the share card keep their own depth (`total + SHAFT_EXTRA_METRES`), because they do not scroll and have no sky band.

### Ad slots (R19)

The right column renders `<AdSlot slot="daily-side" drawing={null} supportHref={supportHref} />` below the "Today's dig" card at 1180 px and wider, in place of the billboard card there now; app-shell-and-comfort's AdSlot ticket makes that swap. `daily-page.tsx` renders `<AdSlot slot="daily-bottom" drawing={null} supportHref={supportHref} />` after the whole grid at every width, so it is never between the canvas and the submit button. `daily-bottom` is a `wide` entry that app-shell-and-comfort adds to `AD_SLOTS`; sizes, the house card and `supportHref` (from the `sponsor_page` flag) come from that spec. The summary's `daily-summary` slot is app-shell-and-comfort's.

### "Dug with help" mark (R15.14)

`DailySummary` shows a `LabelTag` "Dug with help" beside the total and beside the percentile line when `summary.assisted`, and a small power-up icon with the power-up name as its accessible name on each round marker whose `powerUp` is set. The history list (rendered by shop-and-profile from `daily.history`) shows the same tag. The share text and card stay unchanged (open question O8).

### Client storage

`pending.ts` stores a JSON list under `oddsketch.daily.pending`: one entry `{date, round, drawing, label, confidence}` per unsent round. `loadPending(store, now)` returns the entries sorted by round, and drops any entry that fails to parse or whose date `isSubmittableDate(date, now)` refuses (R12.2).

### Retention

Daily-dig has no retention code. The platform's `runRetention(db, now)` clears `daily_submissions.strokes` older than 30 days. Daily-dig only has to cope with null `strokes` (R14.2).

### Seed data

`scripts/seed-daily-demo.ts` sets `players.is_seed = true` on every fake player it creates (R16.3) and sets the recording day's themes with `overridePrompt` before it inserts that day's rounds (R16.6). Removal is the platform's `scripts/unseed.ts`.

### Error handling

| Condition                                                  | Code                                         | Client behaviour                              |
| ---------------------------------------------------------- | -------------------------------------------- | --------------------------------------------- |
| No session                                                 | `UNAUTHORIZED`                               | The app signs in anonymously and retries once |
| Bad input, date out of range, chart for a date after today | `BAD_REQUEST`                                | Discard pending, show error (R12.5)           |
| Chart for a round the player has not submitted             | `FORBIDDEN`                                  | Show the start screen of that round           |
| Override of a played date                                  | `CONFLICT`                                   | admin-console shows the reason                |
| Rate limit                                                 | `TOO_MANY_REQUESTS` with `retryAfterSeconds` | Wait, retry (R12.4)                           |
| Network failure                                            | none (fetch error)                           | Offline state, retry (R12.1)                  |
| Database error                                             | `INTERNAL_SERVER_ERROR`                      | Offline state, retry                          |

## Decided in planning

- Depth is exactly `TIER_METRES` of the fixed tier, with no clamp; the tier is stored next to the depth and the layer is derived from the total (R7).
- `LAUNCH_DATE = "2026-12-04"` sets only the day number (O1). The share card link comes from the site URL (S65, app-shell-and-comfort).
- A repeat submit (R6.4) reports the streak as of the submission's own date and the points read back from the ledger.
- `roomEligible` checks the class count only (R2.13); the `use` mark is exposed as data for ghost-rooms to filter.
- The server does not enforce round order; the client plays 1 to 7 in order and the summary needs all 7 rows (S8).

## Correctness properties

Each is a property-based test (`.kiro/steering/testing.md`). Property 1 is the one TRACKER T10 assigns to this spec.

- **Property 1: depth follows the fixed tier, adds up and maps to one layer.** For any two tiers `t1 <= t2`, `roundDepth(t1) <= roundDepth(t2)`; for any list of up to 7 tiers or nulls, `totalDepth` equals the sum and is at most 490; for any total from 0 to 490, `layerOf(total)` is the layer whose `fromMetres` is at most the total and whose next layer starts above it. Validates R7.1 to R7.4, R7.6.
- **Property 2: the rotation is deterministic.** For any date from `SCHEDULE_EPOCH` to 2040-12-31, two calls to `scheduleForDate` give equal results, and a fresh module instance gives the same result as a warm cache. Validates R2.4, R2.5.
- **Property 3: every day is valid.** For any date in that range, the 7 ids are distinct and known, `validDay` accepts them, each slot's pool matches `dayLayout`, and spooky and wildcard themes sit only in their slots. Validates R2.6, R2.9 to R2.11.
- **Property 4: no repeat within a cycle.** For each pool, over all dates in that range: cycle numbers never decrease in date and slot order, each completed cycle holds every theme of the pool exactly once, every theme of cycle c appears on or before the first date that holds cycle c + 1, and two dates with the same theme are more than `ROTATION_MIN_GAP_DAYS` apart. Validates R2.7, R2.8.
- **Property 5: the streak is the length of the run ending today or yesterday.** Validates R9.1 to R9.3.
- **Property 6: the share text and card have a fixed shape and take no answer text.** Validates R11.1 to R11.3.
- **Property 7: tier data is well formed.** For every committed theme, the stored tiers equal `tierForRank`, rank 1 is a Crumb and the last rank a Moonstone. Validates R3.3, R3.9.
- **Property 8: a pause never adds drawing time.** For any sequence of `TICK`, `POWER_UP_OPEN`, `POWER_UP_CANCEL` and `POWER_UP_APPLIED` events with non-decreasing times, the reducer reaches `submitting` exactly when the drawing time counted since the last start or apply reaches `roundMs`, and never while `paused`. Validates R17.2 to R17.4, R17.7, R17.9.

Examples (not properties): `scheduleForDate("2026-10-27")` has spooky themes in rounds 6 and 7; `scheduleForDate("2026-12-17")` is a challenge with a wildcard in round 7; `"2025-12-31"` throws; `thingsThatCount(["hot_dog", "cake"], "cake")` gives "cake" then "hot dog" with "cake" current.

## Test strategy

- Unit (`*.test.ts`, Node project): prompt data invariants, tier rule, rotation, validity, hints, layers, streak, share, round reducer, pending storage, schemas, the strata contrast check.
- Property (`fast-check`): properties 1 to 8. The rotation properties sample dates with `fc.integer` over the day range and also run one full pass over the range.
- Database (`*.db.test.ts`): the submit transaction, idempotence, concurrency, the distribution gate, the summary with `assisted`, the history, the fail-rate query and the override (`CONFLICT` after a stored round, replace before one).
- Click-through and axe checks in `e2e/daily.spec.ts` for every UI ticket, at 375 px and 1440 px in Light and Dark.

## Risks

- Early-day "what others drew" charts hold few answers and are social info only. The demo day is covered by preloaded fake data (R16).
- The fixed tiers are only as good as the pipeline's ranking. The team review (R3.4) and the fail-rate query (R8.9) are the checks; a fix is a pull request that changes the data module.
- A catalogue change reshuffles every date without a stored row. Today and past played dates are safe because their rows exist.
- The rotation simulates from 2026; a date in 2040 costs about 150 ms on the first call per process. The cache keeps later calls cheap.
