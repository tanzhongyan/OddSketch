# Design: daily-dig

Read `requirements.md` first. Numbers like "R6.3" point at its requirements. Paths marked (planned) do not exist yet.

## Approaches considered

### Where rarity is computed

| Option                                                                                                 | Verdict                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Count query at submit time over `daily_submissions` (date, label, valid), depth stored with the row | Chosen. TRACKER T6 forbids a tally table and names this query. At hackathon volume (hundreds of players a day) a partial index makes it a few milliseconds. Depth is frozen at submit (R6.7). |
| B. Tally table updated per submit, or a nightly rollup                                                 | Rejected by T6, and it adds a second write that can drift from the rows.                                                                                                                      |
| C. Compute rarity on the client from a fetched chart                                                   | Rejected. The client would see the day's answers before playing, and depth must be stored server-side to pay points.                                                                          |

### Where the prompt comes from

| Option                                                                                                       | Verdict                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Pure function of the date over a typed theme table, row created lazily on first read, row wins afterwards | Chosen. No cron needed for creation, concurrent first requests converge on one row (insert, do nothing on conflict, then read), and the seed script can pre-insert any day (R1.3, R1.4, O2). |
| B. Cron job that creates tomorrow's row                                                                      | Rejected. Adds a job that can fail at midnight and leave no prompt.                                                                                                                          |
| C. Random pick stored on first read                                                                          | Rejected. Not reproducible in tests and not reviewable ahead of time.                                                                                                                        |

### How the round is driven

| Option                                                                                                         | Verdict                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| A. A pure reducer `(state, event) => state` with an injected clock, and a thin React hook that feeds it events | Chosen. The countdown, the 20 s deadline, loading and failure rules (R3) are testable in the Node project without a DOM or fake timers. |
| B. State inside one big component                                                                              | Rejected. Timer and failure rules would only be testable through the DOM.                                                               |

## Chosen design

### Module map

All under `src/features/daily-dig/` (planned). Pure modules have no React, DOM or database imports (R15.2).

| File                | Responsibility                                                                                                                      | Requirements                         |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `themes.ts`         | The 65 themes, the exclude list, the 30-day `ROTATION`, the Haunted week list, the wildcard ids, `roomEligible(theme, playerCount)` | R2.1, R2.2, R2.4 to R2.8             |
| `schedule.ts`       | `utcDate`, `dayNumber`, `promptForDate` (the day's category), `isSubmittableDate`                                                   | R1.1, R1.2, R1.6, R2.3 to R2.7, R5.2 |
| `class-list.ts`     | `selectDailyPrompt`: filters the category's classes by the 14-day rule and the pool, walks the rotation, falls back                 | R2.10 to R2.13                       |
| `validity.ts`       | `isValidAnswer` (threshold `CONFIRM_CONFIDENCE_MIN` from the contract package), `answerFromGuesses`, `isOutcomeConsistent`          | R4, R5.1                             |
| `rarity.ts`         | `STRATA`, `rarityToDepth`, `FOG`, `stratumName` (no depth-to-stratum function: the stratum is stored, R6.7)                         | R6                                   |
| `streak.ts`         | `currentStreak`, `streakBonusFor`                                                                                                   | R8, R9.2                             |
| `share.ts`          | `buildShareText`                                                                                                                    | R10                                  |
| `round.ts`          | `roundReducer`, `initialRound`, the timing constants                                                                                | R3                                   |
| `pending.ts`        | `savePending`, `loadPending`, `clearPending` over `localStorage`                                                                    | R11                                  |
| `schemas/daily.ts`  | zod schemas: `submitInputSchema`, `resultSchema`, `todaySchema`, `distributionSchema`, `historySchema`, `labelRarityInputSchema`    | R5.1, R7                             |
| `server/service.ts` | Database logic: `ensurePrompt`, `submitDaily`, `getToday`, `getDistribution`, `getHistory`, `labelRarity`                           | R1, R5 to R9, R14                    |
| `server/router.ts`  | `dailyRouter`: procedures, rate limits                                                                                              | R5, R7, R12, R14                     |
| `components/`       | `daily-round.tsx`, `daily-result.tsx`, `strata-strip.tsx`, `share-button.tsx`, `guess-chips.tsx`, `use-daily-round.ts`              | R3, R10, R15                         |
| `index.ts`          | Barrel (R15.1)                                                                                                                      | R15                                  |

Outside the folder: `scripts/seed-daily-demo.ts` (planned, R16) and `src/app/daily/page.tsx` (planned). `src/server/api/root.ts` already registers `daily: dailyRouter` (platform 4.1); this spec keeps the export name and never edits `root.ts`.

### Exports for other specs

`themes.ts` exports the whole theme catalogue (`THEMES`, `themeById`, `roomEligible`, `EXCLUDED_CLASSES`, and the types) and `index.ts` re-exports it. ghost-rooms imports it from `~/features/daily-dig`, never from a deep path, and never copies the table.

### Imports from other specs

| From                                      | Import                                                                                                             | Used for             |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------- |
| `~/features/canvas-engine` (planned)      | `drawingSchema`, `Drawing`, `strokesToImageData`, the canvas and tool components                                   | R5.1, R4.1, R15.3    |
| `~/features/doodle-recognition` (planned) | `recognizeDoodle`, `preloadRecognizer`, the `Guess` type `{label: string; confidence: number}`                     | R3.7, R3.8           |
| `packages/shared/contract`                | `CONFIRM_CONFIDENCE_MIN`, `INFERENCE_INTERVAL_MS`, `RECENT_DAYS_NO_REPEAT`, `FALLBACK_CLASSES`, the `Outcome` type | R2.10 to R2.12, R4.2 |
| platform (planned)                        | `players`, `dailyPrompts`, `dailySubmissions` tables, the ledger append function, `protectedProcedure`             | R1 to R9             |

The exact export names of other specs are not final. If a name differs, change the import, not this spec.

### Data flow of one round

1. `/daily` calls `daily.today`. The server runs `ensurePrompt(date)`: it computes `promptForDate(date)`, inserts the row with do-nothing-on-conflict, then reads the row. It returns the prompt and the caller's result if any.
2. If the player has a result, the page shows the already-played screen. Otherwise it shows the start screen and calls `preloadRecognizer()`.
3. `roundReducer` moves `loading` to `countdown` to `drawing` to `confirming` to `submitting` to `result` (below).
4. In `drawing`, every `INFERENCE_INTERVAL_MS` the hook runs `recognizeDoodle(strokesToImageData(strokes))` if the strokes changed and no run is pending, and shows only the top-1 guess. An empty canvas shows nothing and runs nothing (recognition-and-confirm Requirement 2).
5. At the deadline, or on early submit, the hook runs the recogniser once more on the final strokes and shows the confirm step: one tap confirms the top-1, "not this?" shows the other two guesses at `CONFIRM_CONFIDENCE_MIN` or more, and "none of these" gives a null label with outcome `rejected`. An empty drawing skips the step and gives `{label: null, confidence: 0}` with outcome `timed_out`. After the player's choice the hook writes the pending submission to local storage, and calls `daily.submit`.
6. The server validates, runs one transaction (below), and returns the result. The client clears the pending entry and renders the dig.
7. The share button copies `buildShareText(result)`.

### The submit transaction

`submitDaily(db, now, playerId, input)` does, in one transaction:

1. Reject a date that is not `utcDate(now)`, unless it is the previous day and `now` is before 02:00 UTC (`YESTERDAY_GRACE_END_UTC_HOUR`, R5.2). The check is a pure function `isSubmittableDate(date, now)` in `schedule.ts`, so tests cover 01:59:59 and 02:00:00 without a database.
2. `ensurePrompt(input.date)`.
3. Compute `valid = isValidAnswer(input, prompt.classes)`, with the threshold `CONFIRM_CONFIDENCE_MIN`.
4. Insert the submission with do-nothing-on-conflict on (player, date). If nothing was inserted, read the existing row and return its result (R5.4). This also covers two concurrent submits (R5.5): the unique constraint serialises them and the loser reads the winner's row.
5. If the insert won and the input has a label, upsert `class_outcomes_daily(label, date)` and add 1 to the counter named by `input.outcome`. With no label, write nothing there (R5.10, R5.11).
6. If valid: `count` of valid rows for (date, label) and `total` of valid rows for date. Both include the new row, since it is inserted first. `depth = rarityToDepth(count, total).depth`. If not valid: depth 0.
7. Update the row's depth.
8. Read the player's submission dates (newest 400 at most) and compute the streak with `currentStreak`.
9. Append ledger entries through `earnPoints` from `~/features/points`: `daily` (`refKey` = date) if depth > 0, and `daily_streak` (`refKey` = date) if `streakBonusFor(streak) > 0`. The ledger is unique on (player, reason, `ref_key`).

Steps 5 to 9 run only for the winner of step 4, so a concurrent loser never recomputes depth.

### Procedures (R5, R7, R12, R14)

All are guest-level procedures: a session is required, an anonymous user is enough. The router lives in `src/features/daily-dig/server/router.ts`, where the platform creates a stub; this spec replaces its body and adds no second router. Limits come from the platform's `limits.<class>` middleware in `src/server/api/rate-limit.ts`: every read uses `.use(limits.read)` (120 per minute) and `submit` uses `.use(limits.dailySubmit)` (10 per minute). This spec builds no limiter of its own.

| Procedure            | Kind     | Input                                                                 | Output                                                                                         |
| -------------------- | -------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `daily.today`        | query    | none                                                                  | `{date, dayNumber, themeId, prompt, classes, challenge, nextPromptAt, played: Result \| null}` |
| `daily.submit`       | mutation | `{date, drawing, label: string \| null, confidence: number, outcome}` | `Result`                                                                                       |
| `daily.distribution` | query    | `{date}`                                                              | `{date, total, top: {label, count}[], other}`                                                  |
| `daily.history`      | query    | `{limit?: number}` (default 30, max 100)                              | `{date, label, depth, stratum}[]`                                                              |
| `daily.labelRarity`  | query    | `{labels: string[]}` (1 to 8)                                         | `{[label]: number                                                                              | null}` (0 to 1, null when the label has no stored valid submission) |

`Result` is `{date, dayNumber, valid, label, depth, stratum, sharePercent, streak, points: {depth, streakBonus}}`. `stratum` is the id of a row of the strata table (`lawn`, `topsoil`, `grave-row`, `catacombs`, `fossil`, `core`, `fog`). `sharePercent` is `100 * count / total`, or 0 when invalid. A result returned for an already-submitted date is rebuilt from the stored row: depth and validity come from storage, and the share comes from the live count (the chart and the share percent are live, the depth is not, R6.7).

`labelRarity` is `count(valid, label) / count(valid)` over all dates (R14.1). It returns `null` for a label with no stored valid submission, so ghost-rooms gives no bonus for an unknown label.

### Pure functions (signatures)

```ts
// class-list.ts
export interface PoolSnapshot { status: ReadonlyMap<string, "active" | "promoted" | "demoted" | "retired"> | null } // null: table empty or unreadable
export function selectDailyPrompt(date: string, recent: readonly (readonly string[])[], pool: PoolSnapshot, launch?: string): ScheduledPrompt; // pure; recent = class lists of the previous 14 dates

// schedule.ts
export const LAUNCH_DATE: string;                         // "YYYY-MM-DD", see O1
export function utcDate(now: Date): string;               // "YYYY-MM-DD" in UTC
export function isSubmittableDate(date: string, now: Date): boolean; // today, or yesterday before 02:00 UTC (R5.2)
export function dayNumber(date: string, launch?: string): number; // 1 on the launch date
export interface ScheduledPrompt { themeId: string; prompt: string; classes: string[]; challenge: boolean }
export function promptForDate(date: string, launch?: string): ScheduledPrompt;

// validity.ts
// threshold: CONFIRM_CONFIDENCE_MIN (0.10), imported from packages/shared/contract, never redefined here
export function isValidAnswer(answer: { label: string | null; confidence: number }, classes: readonly string[]): boolean;

// rarity.ts
export type StratumId = "lawn" | "topsoil" | "grave-row" | "catacombs" | "fossil" | "core" | "fog";
export const STRATA: readonly { id: StratumId; name: string; shareAbove: number; shareUpTo: number; depthTop: number; depthBottom: number }[];
export function rarityToDepth(count: number, total: number): { stratum: StratumId; depth: number }; // 1 <= count <= total
export const FOG: { stratum: "fog"; depth: 0 };

// streak.ts
export function currentStreak(dates: readonly string[], today: string): number;
export function streakBonusFor(streak: number): number;   // 50 when streak is a positive multiple of 7, else 0

// share.ts
export function buildShareText(r: { dayNumber: number; depth: number; stratum: StratumId }, url?: string): string;
```

`rarityToDepth` classifies with integer arithmetic. For a band with `shareAbove = a` and `shareUpTo = b` (percent), `count * 100 <= b * total` and `count * 100 > a * total` selects it; then `depth = round(depthTop + (depthBottom - depthTop) * (b * total - count * 100) / ((b - a) * total))`. The Lawn uses `b = 100`, `a = 30`; the core uses `b = 0.5`, `a = 0`, with bounds scaled by 10 so every bound is an integer.

`promptForDate` picks the day's category; its order of precedence is Haunted week, then wildcard, then rotation. `selectDailyPrompt` starts from that category, drops classes used in the previous 14 dates' lists and `retired` classes, and accepts the category when 5 or more remain (R2.10, R2.11). Otherwise it tries the following rotation entries, then `FALLBACK_CLASSES` (R2.12). `ensurePrompt` reads the previous 14 `daily_prompts` rows and `class_pool`, calls it, and inserts the result. The third-Thursday rule uses the UTC weekday and day of month (day 15 to 21). The wildcard id is `WILDCARDS[(month - 1) % 4]`.

### Round reducer (R3)

States: `loading`, `ready`, `countdown`, `drawing`, `confirming`, `submitting`, `result`, `model-error`, `offline`.

| Event                      | From          | To            | Notes                                                                       |
| -------------------------- | ------------- | ------------- | --------------------------------------------------------------------------- |
| `MODEL_READY`              | `loading`     | `ready`       | If the player had already pressed start, go straight to `countdown` (R3.2). |
| `MODEL_FAILED`             | `loading`     | `model-error` | Try unused (R3.3).                                                          |
| `RETRY`                    | `model-error` | `loading`     |                                                                             |
| `START`                    | `ready`       | `countdown`   | Records `startedAtMs`.                                                      |
| `START`                    | `loading`     | `loading`     | Remembers the press.                                                        |
| `TICK(nowMs)`              | `countdown`   | `drawing`     | When `nowMs - startedAtMs >= 3000`; records `drawStartMs`.                  |
| `TICK(nowMs)`              | `drawing`     | `confirming`  | When `nowMs - drawStartMs >= 20000` (R3.4, R3.5, A10).                      |
| `SUBMIT_EARLY`             | `drawing`     | `confirming`  | R3.6.                                                                       |
| `CONFIRMED`                | `confirming`  | `submitting`  | The player chose, or the drawing was empty (R3.9, R3.13, R3.14).            |
| `SUBMIT_OK(result)`        | `submitting`  | `result`      |                                                                             |
| `SUBMIT_OFFLINE`           | `submitting`  | `offline`     | Pending entry kept (R11.1).                                                 |
| `ONLINE`                   | `offline`     | `submitting`  |                                                                             |
| `SUBMIT_REJECTED(message)` | `submitting`  | `rejected`    | `BAD_REQUEST` or `FORBIDDEN`; pending entry cleared (R11.5).                |
| `RECOVERED(result)`        | any           | `result`      | A pending entry sent at page load succeeded (R11.3).                        |
| `PRACTICE`                 | `result`      | `ready`       | `practice` true, no result (R3.12).                                         |

`START` and `MODEL_READY` carry `nowMs` so the reducer records `startedAtMs` without reading a clock. `roundClock(state, nowMs)` derives the countdown step and seconds left for display. Rate-limit waiting stays in the hook (phase stays `submitting`), following `planRetry` in `submit-outcome.ts`.

Timing constants: `COUNTDOWN_MS = 3000`, `ROUND_MS = 20000`, `GUESS_INTERVAL_MS = 250`. Any event not listed for a state leaves the state unchanged.

### Client storage

`pending.ts` stores one JSON entry under the key `oddsketch.daily.pending`: `{date, drawing, label, confidence, outcome}`. `loadPending(today)` returns null and removes the entry when `isSubmittableDate(date, now)` is false (R11.2) or when it fails to parse against `submitInputSchema`.

### Retention

Daily-dig has no retention code. The platform's `runRetention(db, now)` (platform design, section 8.1) clears `daily_submissions.strokes` older than 30 days from its own cron route and reports it as `strokesCleared`; platform property P6 tests it. Daily-dig only has to cope with null `strokes` (R13.2).

### Seed data

`scripts/seed-daily-demo.ts` sets `players.is_seed = true` on every fake player it creates (R16.3). No other daily-dig code reads or writes `is_seed`. Removal is the platform's `scripts/unseed.ts`.

### Error handling

| Condition                                       | Code                                         | Client behaviour                                          |
| ----------------------------------------------- | -------------------------------------------- | --------------------------------------------------------- |
| No session                                      | `UNAUTHORIZED`                               | The app signs in anonymously and retries once             |
| Bad input, date out of range, chart after today | `BAD_REQUEST`                                | Discard pending, show error (R11.5)                       |
| Chart for an unplayed date                      | `FORBIDDEN`                                  | Show the start screen                                     |
| Rate limit                                      | `TOO_MANY_REQUESTS` with `retryAfterSeconds` | Wait, retry (R11.4)                                       |
| Network failure                                 | none (fetch error)                           | Offline state, retry (R11.1)                              |
| Database error                                  | `INTERNAL_SERVER_ERROR`                      | Offline state, retry; the transaction left nothing behind |

## Decided in planning (2026-11-26)

- Depth is exactly R6.3 with no clamp; the stratum is stored next to it (R6.7, platform `daily_submissions.stratum`).
- `LAUNCH_DATE = "2026-12-04"` (O1); `SHARE_URL = "oddsketch.app"` is a one-line placeholder for "the app URL" (R10.1) until a deploy URL exists.
- Haunted week (R2.6) maps by date: 25 October is the first spooky theme of `prompt-themes.md` section 2 and 31 October the last, so the weekday difficulty rhythm holds only in years where 25 October is a Monday (2027, not 2026).
- A repeat submit (R5.4) reports the streak as of the submission's own date and the points read back from the ledger by (player, reason, `refKey` = date); a grace-window submit for yesterday shows the streak ending yesterday.
- No read in this spec exposes the streak before playing (R8.2, R8.3 are met by `currentStreak`, which the home hub, an app-shell screen, will call when it is specified).
- `roomEligible` checks the class count only (R2.8); the "D" (daily-only) marks of `prompt-themes.md` section 3 are exposed as data (`use`) for ghost-rooms to filter.
- `TOO_MANY_REQUESTS` carries `data.retryAfterSeconds` (platform 5.4); the client's 5 s fallback is only a guard for a malformed value.
- The fake recogniser is the shipped default until spike S1 delivers doodle-recognition, so a real run stores fake labels until then.
- The result screen's bounty button links to `/board` (ad-bounties billboard).

## Correctness properties

Each is a property-based test (`.kiro/steering/testing.md`). Property 1 is the one TRACKER T10 assigns to this spec.

- **Property 1: rarity-to-depth is monotonic and stays inside its band.** For any integer counts `1 <= c1 <= t1` and `1 <= c2 <= t2` with `c1 * t2 <= c2 * t1` (share 1 is at most share 2), `rarityToDepth(c1, t1).depth >= rarityToDepth(c2, t2).depth`; and for any `1 <= c <= t`, the depth lies between `depthTop` and `depthBottom` of the stratum returned, and that stratum is the one whose share interval contains `100 * c / t`. Validates R6.2, R6.3, R6.4, R6.5, R6.6.
- **Property 2: the schedule is deterministic, fair and sparse in wildcards.** For any date, `promptForDate(date)` called twice gives equal results, its classes all appear in the theme's class list, and it has 5 to 12 classes. For any run of consecutive dates inside one calendar month, at most one has `challenge = true`, and every challenge date is a third Thursday. For any date on 25 to 31 October the theme is a spooky theme. Validates R1.2, R2.3, R2.6, R2.7.
- **Property 3: the streak is the length of the run ending today or yesterday.** For any set of distinct UTC dates and any `today`, `currentStreak(dates, today)` equals the length of the longest run of consecutive dates that ends on `today` or the day before and contains no gap, and is 0 when neither date is in the set; adding a date never lowers the streak; the input order does not matter. Validates R8.1 to R8.3.
- **Property 4: the share card has a fixed shape and takes no answer text.** For any day number from 1 to 10000, any depth from 0 to 1000 and any stratum id, `buildShareText` returns exactly three lines: line 1 matches `^OddSketch #<day number> ⛏ <depth> m — <stratum name>$`, line 2 is made only of the strip emoji of R10.2 and has one emoji per stratum from Lawn down to the given one (a single 🌫 for fog), and line 3 is the app URL. The function takes no label, prompt or class list, so none can appear. Validates R10.1 to R10.3. A unit example adds the check that a result whose label is `cat` produces a card that does not contain `cat`.

Properties 2 to 4 are ours, not T10's. If the owner wants only T10's seven, drop 2 to 4; their example tests remain.

## Test strategy

- Unit (`*.test.ts`, Node project): themes data invariants, schedule, validity, rarity table examples, streak, share text, round reducer, pending storage (with a stub `Storage`), schemas.
- Property (`*.test.ts` using fast-check, once added): properties 1 to 4.
- Database (`*.db.test.ts`): `service.db.test.ts` for the transaction, idempotence, concurrency (two `Promise.all` submits), the unique constraint; `router.db.test.ts` for auth, validation, the yesterday grace window and the two rate limits with an injected clock. The `strokes`-cleanup test belongs to the platform (P6), not here. Outcome counters get their own cases: a labelled first submit adds one, a repeat adds none, a null label writes no row.
- No component tests (`*.test.tsx`): the repo has no DOM test project and jsdom was rejected. Logic lives in pure modules (`roundReducer`, share, streak, pending) that the unit project covers.
- Postponed, not required: a Playwright end-to-end test `e2e/daily.spec.ts`, until a frontend exists (requirements, Postponed P1).

## Risks

- Early-day shares are noisy (O6). Accepted; the demo day is covered by preloaded fake data (R16, task 15).
- The pool statuses depend on client-reported outcomes, which the server stores unchecked (S8), so retirement is best effort.
- The platform's exact names for the ledger and the guest procedure are not final; tasks 10 and 11 start only when the platform schema task is done.
