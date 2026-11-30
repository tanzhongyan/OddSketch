# Implementation Plan: daily-dig (backend)

**Goal:** Build the server side and the pure logic of the solo daily loop: themes, the UTC schedule, the daily class list, validity, outcome reporting, rarity and depth, streaks, the share card text, the round reducer, pending-submit storage logic, the submit transaction, the reads, the `daily` router, and the demo seed script.

**Architecture:** Pure modules under `src/features/daily-dig/` (no React, DOM, `window`, `localStorage` or database imports) carry every rule and are tested in the Node unit project. One service file runs the submit in a single transaction through the platform's tables and ledger. The router is a thin layer over the service. The frontend plan (`.kiro/specs/daily-dig/tasks-frontend.md`, Zhong Yan) wires these modules to React and never reimplements a rule.

**Tech Stack:** TypeScript strict, Bun, Vitest (`unit` and `db` projects), `fast-check` (installed by platform task 1), zod, tRPC 11, Drizzle on Postgres.

**Spec:** `.kiro/specs/daily-dig/requirements.md` and `design.md`; prompt content in `.kiro/specs/daily-dig/prompt-themes.md`. The plan argues from the spec, so executors read all three. Numbers like "R6.3" are requirement numbers.

**Split:** this file is the backend plan (WeiShen). The frontend plan is `.kiro/specs/daily-dig/tasks-frontend.md` (Zhong Yan). Backend owns: `src/features/daily-dig/*.ts` pure modules, `schemas/`, `server/`, `scripts/seed-daily-demo.ts`, and all unit and db tests. The `daily` registration in `src/server/api/root.ts` is platform task 13's and is not edited here. Frontend owns hooks, components, stories, `src/app/daily/page.tsx` and the browser binding of storage.

## Depends on other plans (cite by export name)

| Needs                                                                                                                                                                                                                                                                | From                                                           | Tasks here that wait for it     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------- |
| `fast-check` in `package.json`; `callerAs(session)` from `~/server/api/test-session`                                                                                                                                                                                 | platform backend plan, task 1                                  | all `.1` property sub-tasks, 16 |
| Tables `players`, `dailyPrompts`, `dailySubmissions`, `pointsLedger` from `~/server/db/schema`, with `daily_submissions` partial indexes                                                                                                                             | platform task 4                                                | 13, 14, 15, 17                  |
| `earnPoints(tx, { playerId, amount, reason, refKey? })`, `Tx` and `LEDGER_REASONS` from the barrel `~/features/points` (never the deep path: the `feature-no-deep-imports` anti-slop rule rejects it)                                                                | platform task 10                                               | 14                              |
| `daily_submissions.stratum` column                                                                                                                                                                                                                                   | platform task 4                                                | 14, 17                          |
| `protectedProcedure`, `limits.read`, `limits.dailySubmit` (refusals carry `data.retryAfterSeconds`), the `dailyRouter` stub at `src/features/daily-dig/server/router.ts`, already registered in `root.ts`, and the `unbuilt` list in `src/server/api/routes.test.ts` | platform tasks 8, 9, 13                                        | 16                              |
| `players.isSeed`, `scripts/unseed.ts`                                                                                                                                                                                                                                | platform task 18                                               | 17                              |
| `CONFIRM_CONFIDENCE_MIN`, `RECENT_DAYS_NO_REPEAT`, `INFERENCE_INTERVAL_MS`, `FALLBACK_CLASSES`, the `Outcome` type from `packages/shared/contract`; tables `class_outcomes_daily`, `class_pool`                                                                      | platform and fe-be-contract tasks                              | 3.2, 4, 10, 13, 14              |
| `drawingSchema`, `Drawing`, `makeFakeDrawing` from `~/features/canvas-engine` (barrel)                                                                                                                                                                               | canvas-engine plan, task 13 (`drawingSchema` itself is task 2) | 10, 11, 12, 14, 17              |

Tasks 1 to 9 need nothing from other plans except `fast-check` for the property sub-tasks. If `fast-check` is missing from `package.json` (`grep -n fast-check package.json`), platform task 1 has not landed: do the tasks, skip the `.1` sub-tasks, and do those after it lands. Never install it here.

## File Structure

All under `src/features/daily-dig/` unless a path starts elsewhere. Each file has one job.

| File                         | Responsibility                                                                            |
| ---------------------------- | ----------------------------------------------------------------------------------------- |
| `themes.ts`                  | Theme catalogue, exclude list, rotation, Haunted list, wildcards, `roomEligible`          |
| `schedule.ts`                | Date helpers and `promptForDate` (the day's category)                                     |
| `class-list.ts`              | `selectDailyPrompt`: 14-day no-repeat, pool statuses, 5-class eligibility, fallback       |
| `validity.ts`                | `isValidAnswer`, `answerFromGuesses`, `isOutcomeConsistent`                               |
| `rarity.ts`                  | `STRATA`, `rarityToDepth`, `FOG`, `stratumName`                                           |
| `streak.ts`                  | `currentStreak`, `streakBonusFor`                                                         |
| `share.ts`                   | `buildShareText`, `SHARE_URL`                                                             |
| `round.ts`                   | `roundReducer`, `initialRound`, timing constants                                          |
| `submit-outcome.ts`          | `classifySubmitError`, `retryDelayMs`                                                     |
| `pending.ts`                 | Pending-submit storage over an injected `KeyValueStore`                                   |
| `schemas/daily.ts`           | zod schemas and inferred types                                                            |
| `server/service.ts`          | `ensurePrompt`, `submitDaily`, `getToday`, `getDistribution`, `getHistory`, `labelRarity` |
| `server/router.ts`           | `dailyRouter`                                                                             |
| `index.ts`                   | Barrel with the pure exports (frontend adds UI lines under `// UI exports`)               |
| `scripts/seed-daily-demo.ts` | Demo seed                                                                                 |

## Global Constraints

- Today is the UTC date `YYYY-MM-DD`; the server clock decides, never the client (R1.1, R12.5).
- Round: `COUNTDOWN_MS = 3000`, `ROUND_MS = 20000`, `GUESS_INTERVAL_MS = INFERENCE_INTERVAL_MS` (250); one ranked try per player per day (R3).
- `CONFIRM_CONFIDENCE_MIN` (0.10), `RECENT_DAYS_NO_REPEAT` (14), `INFERENCE_INTERVAL_MS` (250) and `FALLBACK_CLASSES` come from `packages/shared/contract` ([recognition-and-confirm](../recognition-and-confirm/requirements.md)); never redefine them. Valid means the confirmed label is in the day's class list and its confidence is at least `CONFIRM_CONFIDENCE_MIN`; a missing label is invalid (R4.2, R4.5).
- Outcomes: `confirmed`, `timed_out`, `rejected`, reported with the submission and stored unchecked; a labelled first submission adds one `class_outcomes_daily` count in the submit transaction, a null label adds none (R5.1, R5.10 to R5.12).
- Strata (share of the day's valid answers, depth band): Lawn above 30% (0 to 10 m), Topsoil above 15% up to 30% (10 to 50), Grave row above 5% up to 15% (50 to 150), Catacombs above 2% up to 5% (150 to 400), Fossil layer above 0.5% up to 2% (400 to 900), Molten core 0.5% or less (900 to 1000), invalid is Lost in the fog at 0 m. A boundary share belongs to the deeper stratum. Shares are compared as integers: `count * 100` against `bound * total` (R6.2, R6.4).
- Yesterday's date is accepted only until 02:00 UTC today: `YESTERDAY_GRACE_END_UTC_HOUR = 2`; 01:59:59 accepted, 02:00:00 rejected (R5.2).
- Points: depth in metres, reason `daily`, none when depth is 0; plus 50, reason `daily_streak`, when the streak is a positive multiple of 7; `refKey` is the date; entries are written only through `earnPoints` (R9).
- No retention code and no cron route here: platform's `runRetention` clears strokes (R13.1). No limiter of our own: `limits.read` (120/min) and `limits.dailySubmit` (10/min) (R12.2).
- `daily_prompts` rows are never updated or deleted by this feature (R1.4, R1.5).
- Drawing limits and the stroke format belong to canvas-engine: import `drawingSchema`, never copy a limit.
- Credit line, exact text: `Quick, Draw! data CC BY 4.0` (R2.9; the frontend renders it, this plan exports `CREDIT_LINE` from `themes.ts`).
- Share card line 1, exact shape: `OddSketch #<n> ⛏ <depth> m — <stratum name>` (R10.1).
- Pure modules import no React, DOM or database code and touch no `window`, `document` or `localStorage` (R15.2).
- Server code (`server/`, `scripts/seed-daily-demo.ts`) imports only pure names from feature barrels (`~/features/points`, `~/features/canvas-engine`), never a hook or component the frontend plans add under `// UI exports`. Other features import this one only through `~/features/daily-dig` (ghost-rooms reads `THEMES`, `themeById`, `roomEligible` after tasks 1 and 12).
- No Playwright and no `*.test.tsx`: the repo has no DOM test project. Unit tests are `*.test.ts`, database tests `*.db.test.ts`.
- Commands: one unit file `bun run test:unit <file>`; all unit `make test-unit`; one db file `bun run test --project=db <file>` (needs `docker-compose up -d postgres`, `make db-migrate`, `DATABASE_URL=postgresql://postgres:password@localhost:5432/OddSketch`).
- Commits: Conventional Commits, no AI trailers, explicit paths only (`git commit -m "..." -- <paths>`); never `git add -A`, `git add .` or `git commit -a`; on `index.lock` wait 10 s and retry. Local `main` only; the owner pushes.
- No new direct dependency.

## Review Focus

Each line has its test in the task named.

1. A date string that is not a real date (`2026-02-30`, `2026-12-01x`, empty) is not submittable and does not crash `promptForDate`; a date before `LAUNCH_DATE` still gives a prompt (rotation index is a positive modulo) (tasks 2, 3).
2. A round that ends with an empty drawing or no guess still submits and scores 0 in the fog, and still counts toward the streak (tasks 4, 14).
3. Double tap, retry after a dropped response, and two concurrent submits give one row and one ledger entry (task 14).
4. A submit at 01:59:59 and 02:00:00 UTC for yesterday, and for two days ago or tomorrow (tasks 2, 14, 16).
5. A share of exactly 30%, 15%, 5%, 2%, 0.5% lands in the deeper stratum, and a depth that rounds to a band's bottom metre keeps its own stratum, which is stored, never rebuilt from the depth (tasks 5, 14).
6. Streaks across month, year and leap-day ends; a 0-point fail keeps the streak (tasks 6, 14).
7. A pending entry with corrupted JSON, a wrong shape, or a date the server would refuse is removed, never thrown (task 10).
8. A label with no stored valid submission gives `null`, not 0, from `labelRarity`; a chart request for an unplayed date is `FORBIDDEN`; for tomorrow `BAD_REQUEST` (tasks 14, 15).

## Tasks

- [x] 1. Theme data
  - Files: create `src/features/daily-dig/themes.ts`, `src/features/daily-dig/themes.test.ts`, `src/features/daily-dig/fixtures/class-names.ts` (only if `~/features/doodle-recognition` does not export the 345 DoodleNet names yet, O5)
  - Consumes: `.kiro/specs/daily-dig/prompt-themes.md` sections 0 to 3 (the data source; transcribe, do not reinterpret)
  - Produces: `type Mood = "spooky" | "cosy" | "silly" | "trivia"`; `type Difficulty = "easy" | "medium" | "hard"`; `interface Theme { id: string; mood: Mood; prompt: string; classes: readonly string[]; difficulty: Difficulty; use: "D" | "DG" }`; `THEMES: readonly Theme[]` (the 65 of section 1); `themeById(id: string): Theme | undefined`; `EXCLUDED_CLASSES: readonly string[]` (the 17 of section 0); `ROTATION: readonly string[]` (the 30 ids of the section 2 table, day 1 first); `HAUNTED_WEEK: readonly string[]` (7 ids for 25 to 31 October in order: `spk-storm`, `spk-wings`, `spk-bones`, `spk-crawl`, `spk-witch`, `spk-place`, `spk-trick`); `WILDCARDS: readonly string[]` (`bdy-limbs`, `shp-shapes`, `shp-wiggle`, `veh-jam`, in that order); `roomEligible(theme: Theme, playerCount: number): boolean`; `CREDIT_LINE = "Quick, Draw! data CC BY 4.0"`
  - Step 1: write the failing tests in `themes.test.ts` (the class-name list is `CLASS_NAMES` from the fixture or from doodle-recognition):

    ```ts
    it("ships 65 themes with unique ids", () => { expect(THEMES).toHaveLength(65); expect(new Set(THEMES.map(t => t.id)).size).toBe(65); });
    it("every theme has 5 to 12 distinct, non-excluded, known classes", () => { /* per theme: length in [5,12]; no duplicate; none in EXCLUDED_CLASSES; each in CLASS_NAMES */ });
    it("the exclude list has 17 classes", () => { expect(EXCLUDED_CLASSES).toHaveLength(17); });
    it("the rotation has 30 distinct known themes", () => { /* length 30, unique, each themeById defined */ });
    it("no two consecutive rotation days share a mood, wrap included", () => { /* i and (i+1)%30 */ });
    it("no two rotation themes with the same id prefix are less than 3 days apart, wrap included", () => { /* prefix = id.split('-')[0]; circular distance >= 3 */ });
    it("haunted themes are spooky and wildcards exist", () => { /* HAUNTED_WEEK length 7, ids start 'spk-'; WILDCARDS all defined */ });
    it("roomEligible refuses fewer than 8 classes for 3 or more players only", () => {
      const small = { ...THEMES[0], classes: THEMES[0].classes.slice(0, 7) };
      expect(roomEligible(small, 2)).toBe(true);
      expect(roomEligible(small, 3)).toBe(false);
      expect(roomEligible({ ...small, classes: [...small.classes, "x"] }, 3)).toBe(true);
    });
    it("spk-storm, spk-witch and spk-trick are eligible for 8 players", () => { /* R2.8 */ });
    ```

  - Step 2: run `bun run test:unit src/features/daily-dig/themes.test.ts`; expected FAIL, module `./themes` not found
  - Step 3: write `themes.ts` as typed data. `roomEligible` checks only the class count (R2.8); `use` is data for ghost-rooms to read. If `CLASS_NAMES` is not exported by doodle-recognition, write the fixture as `export const CLASS_NAMES: readonly string[]` with the 345 DoodleNet labels and a comment naming its source file.
  - Step 4: run the same command; expected PASS. If a theme fails the 5 to 12 or known-class test, the data was mis-transcribed; fix `themes.ts`, never the test or the spec.
  - Step 5: commit `feat(daily-dig): theme catalogue, rotation and room eligibility` with the paths in Files
  - _Requirements: 2.1, 2.2, 2.5, 2.8, 2.9_

- [x] 2. Date helpers
  - Files: create `src/features/daily-dig/schedule.ts`, `src/features/daily-dig/schedule.test.ts`
  - Consumes: nothing
  - Produces: `LAUNCH_DATE: string` (`"2026-12-04"`, the Kiroween deadline; the deploy-date constant of O1, one line to change); `YESTERDAY_GRACE_END_UTC_HOUR = 2`; `utcDate(now: Date): string`; `isValidDateString(s: string): boolean` (real calendar date, strict `YYYY-MM-DD`); `addDays(date: string, days: number): string`; `dayNumber(date: string, launch?: string): number` (1 on the launch date, `launch` defaults to `LAUNCH_DATE`); `isSubmittableDate(date: string, now: Date): boolean`; `nextPromptAt(now: Date): Date` (next 00:00:00.000 UTC)
  - Step 1: write the failing tests:

    ```ts
    it("utcDate uses UTC", () => { expect(utcDate(new Date("2026-12-01T23:59:59.999Z"))).toBe("2026-12-01"); expect(utcDate(new Date("2026-12-02T00:00:00.000Z"))).toBe("2026-12-02"); });
    it("dayNumber is 1 on the launch date and counts inclusive", () => { expect(dayNumber("2026-12-04", "2026-12-04")).toBe(1); expect(dayNumber("2026-12-15", "2026-12-04")).toBe(12); });
    it("dayNumber crosses a leap day", () => { expect(dayNumber("2028-03-01", "2028-02-28")).toBe(3); });
    it("isSubmittableDate: today any time", () => { expect(isSubmittableDate("2026-12-02", new Date("2026-12-02T23:59:59Z"))).toBe(true); });
    it("yesterday accepted at 01:59:59 UTC", () => { expect(isSubmittableDate("2026-12-01", new Date("2026-12-02T01:59:59.000Z"))).toBe(true); });
    it("yesterday rejected at 02:00:00 UTC", () => { expect(isSubmittableDate("2026-12-01", new Date("2026-12-02T02:00:00.000Z"))).toBe(false); });
    it("tomorrow and two days ago are rejected", () => { /* 2026-12-03 and 2026-11-30 at 2026-12-02T00:30Z */ });
    it("yesterday works across a month end", () => { expect(isSubmittableDate("2026-11-30", new Date("2026-12-01T01:59:59Z"))).toBe(true); });
    it.each(["", "2026-12-01x", "2026-02-30", "26-12-01", "2026-13-01"])("rejects %s", (s) => { expect(isSubmittableDate(s, new Date("2026-12-02T00:00:00Z"))).toBe(false); });
    it("nextPromptAt is the next 00:00 UTC", () => { expect(nextPromptAt(new Date("2026-12-01T23:59:59Z")).toISOString()).toBe("2026-12-02T00:00:00.000Z"); expect(nextPromptAt(new Date("2026-12-02T00:00:00Z")).toISOString()).toBe("2026-12-03T00:00:00.000Z"); });
    ```

  - Step 2: run `bun run test:unit src/features/daily-dig/schedule.test.ts`; expected FAIL, module `./schedule` not found
  - Step 3: implement with `Date.UTC` arithmetic on whole days; `isValidDateString` parses and round-trips through `Date.UTC` so `2026-02-30` fails.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): UTC date helpers and the yesterday grace window`
  - _Requirements: 1.1, 1.6, 5.2, 7.1, 12.5_

- [x] 3. Prompt schedule
  - Files: modify `src/features/daily-dig/schedule.ts`, `src/features/daily-dig/schedule.test.ts`
  - Consumes: `THEMES`, `ROTATION`, `HAUNTED_WEEK`, `WILDCARDS`, `themeById` (task 1); `dayNumber`, `isValidDateString` (task 2)
  - Produces: `interface ScheduledPrompt { themeId: string; prompt: string; classes: string[]; challenge: boolean }`; `promptForDate(date: string, launch?: string): ScheduledPrompt` (throws `RangeError` on an invalid date string). Precedence: Haunted week, then wildcard, then rotation.
  - Step 1: add the failing tests (launch passed explicitly as `"2026-12-04"`):

    ```ts
    it("launch day uses the first rotation theme", () => { expect(promptForDate("2026-12-04", "2026-12-04").themeId).toBe(ROTATION[0]); });
    it("the rotation repeats every 30 days", () => { expect(promptForDate("2027-01-03", "2026-12-04").themeId).toBe(ROTATION[0]); });
    it("dates before launch still map to a theme (positive modulo)", () => { expect(promptForDate("2026-12-03", "2026-12-04").themeId).toBe(ROTATION[29]); });
    it("25 to 31 October use the haunted week in order, any year", () => { expect(promptForDate("2027-10-25", "2026-12-04").themeId).toBe("spk-storm"); expect(promptForDate("2027-10-31", "2026-12-04").themeId).toBe("spk-trick"); expect(promptForDate("2027-10-24", "2026-12-04").challenge).toBe(false); });
    it("the third Thursday is a challenge with the month's wildcard", () => { /* 2026-12-17 is the third Thursday: themeId WILDCARDS[11 % 4] = 'veh-jam', challenge true; 2026-12-10 and 2026-12-24 are not */ });
    it("a prompt carries its theme's text and classes", () => { /* classes equal themeById(themeId).classes */ });
    it("the same date gives the same prompt twice", () => { /* toEqual */ });
    it("throws on an invalid date", () => { expect(() => promptForDate("2026-02-30")).toThrow(RangeError); });
    ```

  - Step 2: run `bun run test:unit src/features/daily-dig/schedule.test.ts`; expected FAIL, `promptForDate` not exported
  - Step 3: implement. Third Thursday: UTC weekday 4 and day of month 15 to 21. Wildcard id is `WILDCARDS[(month - 1) % 4]` with `month` 1 to 12. Rotation index is `(((dayNumber(date, launch) - 1) % 30) + 30) % 30`. Haunted index is `day - 25`.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): deterministic prompt schedule`
  - _Requirements: 1.2, 2.3, 2.4, 2.6, 2.7_

- [x] 3.1 Property test: Property 2, the schedule is deterministic, fair and sparse in wildcards
  - For any date from 2026-01-01 to 2035-12-31 (generate a day offset with `fc.integer`), `promptForDate(date)` twice gives equal results, `classes.length` is 5 to 12, and its classes equal the theme's; for any run of consecutive dates inside one calendar month, at most one has `challenge = true`, and every challenge date is a third Thursday; for any date on 25 to 31 October the theme id starts with `spk-`. Property test in `src/features/daily-dig/schedule.property.test.ts`; run `bun run test:unit src/features/daily-dig/schedule.property.test.ts`; commit `test(daily-dig): schedule properties`
  - _Validates: 1.2, 2.3, 2.6, 2.7_

- [ ] 3.2 Daily class list
  - Files: create `src/features/daily-dig/class-list.ts`, `src/features/daily-dig/class-list.test.ts`
  - Consumes: `promptForDate`, `ROTATION`, `themeById` (tasks 1, 3); `RECENT_DAYS_NO_REPEAT`, `FALLBACK_CLASSES` from the contract package
  - Produces: `interface PoolSnapshot { status: ReadonlyMap<string, "active" | "promoted" | "demoted" | "retired"> | null }` (`null` when `class_pool` is empty or unreadable); `selectDailyPrompt(date: string, recent: readonly (readonly string[])[], pool: PoolSnapshot, launch?: string): ScheduledPrompt`, pure; `recent` holds the class lists of the previous `RECENT_DAYS_NO_REPEAT` dates
  - Step 1: write the failing tests:

    ```ts
    it("drops classes used in the previous 14 dates and keeps the rest of the category", () => {});
    it("drops retired classes; promoted, demoted and active classes stay", () => {});
    it("a category with 5 eligible classes is accepted; with 4 it is skipped for the next rotation entry", () => {});
    it("skips on until a category qualifies, and wraps once around the rotation", () => {});
    it("falls back to FALLBACK_CLASSES with themeId 'fallback' when no category qualifies or the pool is null", () => {});
    it("keeps the challenge flag only when the scheduled wildcard category itself is used", () => {});
    it("the same inputs give the same prompt, and no result holds a class from recent", () => {});
    ```

  - Step 2: run `bun run test:unit src/features/daily-dig/class-list.test.ts`; expected FAIL, module not found
  - Step 3: implement on top of `promptForDate`. Order: scheduled category, then the next `ROTATION` entries, then the fallback. Keep every threshold in the contract constants (R2.10 to R2.13).
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): daily class list with 14-day no-repeat and pool statuses`
  - _Requirements: 2.10, 2.11, 2.12, 2.13_

- [ ] 4. Validity, the top-1 answer and outcomes
  - Files: create `src/features/daily-dig/validity.ts`, `src/features/daily-dig/validity.test.ts`
  - Consumes: nothing
  - Produces: `isValidAnswer(answer: { label: string | null; confidence: number }, classes: readonly string[]): boolean`; `answerFromGuesses(guesses: readonly { label: string; confidence: number }[] | null | undefined): { label: string | null; confidence: number }` (top-1 of the given order, since the contract returns best first; `{ label: null, confidence: 0 }` for an empty list, null or undefined); `isOutcomeConsistent(label: string | null, outcome: Outcome): boolean` (a null label only with `timed_out` or `rejected`, a label only with `confirmed` or `rejected`). The threshold is `CONFIRM_CONFIDENCE_MIN` from the contract package.
  - Step 1: write the failing tests:

    ```ts
    const classes = ["cat", "dog"];
    it("valid at exactly the threshold", () => { expect(isValidAnswer({ label: "cat", confidence: CONFIRM_CONFIDENCE_MIN }, classes)).toBe(true); });
    it("invalid just under the threshold", () => { expect(isValidAnswer({ label: "cat", confidence: CONFIRM_CONFIDENCE_MIN - 0.001 }, classes)).toBe(false); });
    it("isOutcomeConsistent accepts null with timed_out or rejected and a label with confirmed or rejected, and refuses the rest", () => {});
    it("invalid when the label is outside the class list", () => { expect(isValidAnswer({ label: "pig", confidence: 0.99 }, classes)).toBe(false); });
    it("a missing label is invalid", () => { expect(isValidAnswer({ label: null, confidence: 0.99 }, classes)).toBe(false); });
    it("label match is exact, not case-folded", () => { expect(isValidAnswer({ label: "Cat", confidence: 0.9 }, classes)).toBe(false); });
    it("answerFromGuesses takes the first guess", () => { expect(answerFromGuesses([{ label: "cat", confidence: 0.7 }, { label: "dog", confidence: 0.2 }])).toEqual({ label: "cat", confidence: 0.7 }); });
    it.each([[[]], [null], [undefined]])("answerFromGuesses(%j) is the empty answer", (g) => { expect(answerFromGuesses(g)).toEqual({ label: null, confidence: 0 }); });
    ```

  - Step 2: run `bun run test:unit src/features/daily-dig/validity.test.ts`; expected FAIL
  - Step 3: implement both functions (one line each).
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): answer validity and top-1 answer`
  - _Requirements: 3.8, 3.9, 4.2, 4.5, 5.1_

- [x] 5. Rarity, strata and depth
  - Files: create `src/features/daily-dig/rarity.ts`, `src/features/daily-dig/rarity.test.ts`
  - Consumes: nothing
  - Produces: `type StratumId = "lawn" | "topsoil" | "grave-row" | "catacombs" | "fossil" | "core" | "fog"`; `STRATA: readonly { id: Exclude<StratumId, "fog">; name: string; shareAbove: number; shareUpTo: number; depthTop: number; depthBottom: number }[]` (six rows in depth order, names `Lawn`, `Topsoil`, `Grave row`, `Catacombs`, `Fossil layer`, `Molten core`, percent bounds as in Global Constraints); `FOG = { stratum: "fog", depth: 0 } as const`; `stratumName(id: StratumId): string` (`"Lost in the fog"` for fog); `rarityToDepth(count: number, total: number): { stratum: Exclude<StratumId, "fog">; depth: number }` for integers `1 <= count <= total`, throws `RangeError` otherwise. No function rebuilds a stratum from a depth: bands share their edge metre (Lawn 0 to 10, Topsoil 10 to 50), so the stratum is stored in `daily_submissions.stratum` (platform task 4) next to the depth.
  - Step 1: write the failing tests (spec values; every expected depth is the interpolation of R6.3):

    ```ts
    it.each([
      [1, 1, "lawn", 0], [700, 1000, "lawn", 4],
      [30, 100, "topsoil", 10], [225, 1000, "topsoil", 30],
      [15, 100, "grave-row", 50], [10, 100, "grave-row", 100],
      [5, 100, "catacombs", 150], [7, 200, "catacombs", 275],
      [2, 100, "fossil", 400], [5, 400, "fossil", 650],
      [1, 200, "core", 900], [1, 1000, "core", 980],
    ])("rarityToDepth(%i, %i) is %s at %i m", (c, t, stratum, depth) => { expect(rarityToDepth(c, t)).toEqual({ stratum, depth }); });
    it("a depth that rounds to a band's bottom keeps the exact R6.3 value and its own stratum", () => { expect(rarityToDepth(31, 100)).toEqual({ stratum: "lawn", depth: 10 }); expect(rarityToDepth(151, 1000)).toEqual({ stratum: "topsoil", depth: 50 }); });
    it("stratumName", () => { expect(stratumName("fog")).toBe("Lost in the fog"); expect(stratumName("fossil")).toBe("Fossil layer"); });
    it.each([[0, 1], [2, 1], [1.5, 3], [-1, 3]])("rarityToDepth(%d, %d) throws", (c, t) => { expect(() => rarityToDepth(c, t)).toThrow(RangeError); });
    it("uses integer arithmetic: a share that is 30 in decimal lands on the boundary", () => { expect(rarityToDepth(3, 10).stratum).toBe("topsoil"); });
    ```

  - Step 2: run `bun run test:unit src/features/daily-dig/rarity.test.ts`; expected FAIL
  - Step 3: implement as design "Pure functions" says: a band matches when `count * 100 <= shareUpTo * total` and `count * 100 > shareAbove * total` (scale the 0.5% bound by 10 so every comparison is on integers). Depth is `round(depthTop + (depthBottom - depthTop) * (shareUpTo * total - count * 100) / ((shareUpTo - shareAbove) * total))`, exactly R6.3 with no clamp (owner decision 2026-11-26: the stratum is stored, so a depth on a shared edge metre never has to be read back as a stratum).
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): rarity to stratum and depth`
  - _Requirements: 6.2, 6.3, 6.4, 6.6_

- [x] 5.1 Property test: Property 1, rarity-to-depth is monotonic and stays inside its band
  - For any integers `1 <= c1 <= t1` and `1 <= c2 <= t2` (`t` up to 100000) with `c1 * t2 <= c2 * t1`, `rarityToDepth(c1, t1).depth >= rarityToDepth(c2, t2).depth`; for any `1 <= c <= t`, the depth lies between `depthTop` and `depthBottom` (both inclusive) of the returned stratum, and that stratum's interval contains `100 * c / t` (compared with integers). Property test in `src/features/daily-dig/rarity.property.test.ts`; run `bun run test:unit src/features/daily-dig/rarity.property.test.ts`; commit `test(daily-dig): rarity properties`
  - _Validates: 6.2, 6.3, 6.4, 6.5, 6.6_

- [x] 6. Streaks and the streak bonus
  - Files: create `src/features/daily-dig/streak.ts`, `src/features/daily-dig/streak.test.ts`
  - Consumes: `addDays` (task 2)
  - Produces: `currentStreak(dates: readonly string[], today: string): number` (input order and duplicates do not matter); `streakBonusFor(streak: number): number`; `STREAK_BONUS = 50`
  - Step 1: write the failing tests:

    ```ts
    const d = ["2026-12-01", "2026-12-02", "2026-12-03"];
    it("counts a run ending today", () => { expect(currentStreak(d, "2026-12-03")).toBe(3); });
    it("a run ending yesterday still counts", () => { expect(currentStreak(d, "2026-12-04")).toBe(3); });
    it("a gap of a day resets to 0", () => { expect(currentStreak(d, "2026-12-05")).toBe(0); });
    it("no dates is 0", () => { expect(currentStreak([], "2026-12-05")).toBe(0); });
    it("a gap inside the set ends the run", () => { expect(currentStreak(["2026-12-01", "2026-12-03", "2026-12-04"], "2026-12-04")).toBe(2); });
    it("order does not matter", () => { expect(currentStreak([...d].reverse(), "2026-12-03")).toBe(3); });
    it("holds across a month end, a year end and a leap day", () => {
      expect(currentStreak(["2026-01-31", "2026-02-01"], "2026-02-01")).toBe(2);
      expect(currentStreak(["2026-12-31", "2027-01-01"], "2027-01-01")).toBe(2);
      expect(currentStreak(["2028-02-28", "2028-02-29", "2028-03-01"], "2028-03-01")).toBe(3);
    });
    it("a date after today is ignored", () => { expect(currentStreak(["2026-12-04"], "2026-12-03")).toBe(0); });
    it.each([[0, 0], [6, 0], [7, 50], [8, 0], [14, 50], [21, 50]])("streakBonusFor(%i) is %i", (s, b) => { expect(streakBonusFor(s)).toBe(b); });
    ```

  - Step 2: run `bun run test:unit src/features/daily-dig/streak.test.ts`; expected FAIL
  - Step 3: implement: a `Set` of dates; start at `today` if present, else `addDays(today, -1)` if present, else 0; walk back one day at a time.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): streak and 7-day bonus`
  - _Requirements: 8.1, 8.2, 8.3, 9.2_

- [x] 6.1 Property test: Property 3, the streak is the run ending today or yesterday
  - For any set of distinct dates (offsets from 2026-12-01, `fc.uniqueArray`) and any `today`, `currentStreak` equals the length of the run computed by a naive reference (count back from today or yesterday while the date is in the set), is 0 when neither is in the set, never decreases when a date `<= today` is added, and is the same for a shuffled input. In `src/features/daily-dig/streak.property.test.ts`; run `bun run test:unit src/features/daily-dig/streak.property.test.ts`; commit `test(daily-dig): streak properties`
  - _Validates: 8.1, 8.2, 8.3_

- [x] 7. Share card text
  - Files: create `src/features/daily-dig/share.ts`, `src/features/daily-dig/share.test.ts`
  - Consumes: `STRATA`, `StratumId`, `stratumName` (task 5)
  - Produces: `SHARE_URL = "oddsketch.app"` (placeholder until the deploy URL is known; one line); `buildShareText(r: { dayNumber: number; depth: number; stratum: StratumId }, url?: string): string` returning exactly three lines joined by `\n`
  - Step 1: write the failing tests:

    ```ts
    it("catacombs result", () => { expect(buildShareText({ dayNumber: 12, depth: 275, stratum: "catacombs" }, "x.app")).toBe("OddSketch #12 ⛏ 275 m — Catacombs\n🟩🟫🟫⬛\nx.app"); });
    it("lawn is one square", () => { expect(buildShareText({ dayNumber: 1, depth: 0, stratum: "lawn" }).split("\n")[1]).toBe("🟩"); });
    it("molten core shows all six", () => { expect(buildShareText({ dayNumber: 9, depth: 950, stratum: "core" }).split("\n")[1]).toBe("🟩🟫🟫⬛🦴🔥"); });
    it("fog is a single fog emoji and still a card", () => { expect(buildShareText({ dayNumber: 3, depth: 0, stratum: "fog" }, "x.app")).toBe("OddSketch #3 ⛏ 0 m — Lost in the fog\n🌫\nx.app"); });
    it("the third line defaults to SHARE_URL", () => { expect(buildShareText({ dayNumber: 1, depth: 0, stratum: "lawn" }).split("\n")[2]).toBe(SHARE_URL); });
    it("a result that carries a label never leaks it", () => { const r = { dayNumber: 5, depth: 80, stratum: "grave-row" as const, label: "cat", prompt: "Furry friends" }; const text = buildShareText(r); expect(text).not.toContain("cat"); expect(text).not.toContain("Furry"); });
    ```

  - Step 2: run `bun run test:unit src/features/daily-dig/share.test.ts`; expected FAIL
  - Step 3: implement with an emoji map keyed by `StratumId` (Lawn 🟩, Topsoil 🟫, Grave row 🟫, Catacombs ⬛, Fossil layer 🦴, Molten core 🔥, fog 🌫); the strip repeats the map from `STRATA[0]` through the given stratum.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): spoiler-free share card text`
  - _Requirements: 10.1, 10.2, 10.3, 10.5, 10.6_

- [x] 7.1 Property test: Property 4, the share card has a fixed shape and takes no answer text
  - For any day number 1 to 10000, depth 0 to 1000 and stratum id: three lines; line 1 matches `^OddSketch #<n> ⛏ <depth> m — <stratum name>$`; line 2 contains only emoji of the strip set and has one emoji per stratum from Lawn down to the given one (a single 🌫 for fog); line 3 is the URL. In `src/features/daily-dig/share.property.test.ts`; run `bun run test:unit src/features/daily-dig/share.property.test.ts`; commit `test(daily-dig): share card properties`
  - _Validates: 10.1, 10.2, 10.3_

- [ ] 8. Round reducer
  - Files: create `src/features/daily-dig/round.ts`, `src/features/daily-dig/round.test.ts`
  - Consumes: nothing; the result is typed `unknown` so this task stays independent of the schemas (task 10); the frontend narrows it to `Result`
  - Produces: `COUNTDOWN_MS = 3000`, `ROUND_MS = 20000`, `GUESS_INTERVAL_MS = 250`; `type RoundState = { phase: "loading" | "ready" | "countdown" | "drawing" | "confirming" | "submitting" | "result" | "model-error" | "offline" | "rejected"; practice: boolean; startPressed: boolean; startedAtMs: number | null; drawStartMs: number | null; result: unknown | null; message: string | null }`; `type RoundEvent = { type: "MODEL_READY"; nowMs: number } | { type: "MODEL_FAILED" } | { type: "RETRY" } | { type: "START"; nowMs: number } | { type: "TICK"; nowMs: number } | { type: "SUBMIT_EARLY" } | { type: "CONFIRMED" } | { type: "SUBMIT_OK"; result: unknown | null } | { type: "SUBMIT_OFFLINE" } | { type: "SUBMIT_REJECTED"; message: string } | { type: "ONLINE" } | { type: "PRACTICE" } | { type: "RECOVERED"; result: unknown }`; `initialRound(opts?: { practice?: boolean }): RoundState` (phase `loading`); `roundReducer(state: RoundState, event: RoundEvent): RoundState`, pure, never mutates. These shapes extend design "Round reducer" with `nowMs` on `START` and `MODEL_READY`, and with `SUBMIT_REJECTED`, `PRACTICE` and `RECOVERED` for requirements 11.5, 3.12 and 11.3; see Spec issues.
  - Step 1: write the failing tests, one per row of the design's table plus the extensions:

    ```ts
    it("loading to ready on MODEL_READY", () => {});
    it("START while loading is remembered, then MODEL_READY goes straight to countdown", () => {});
    it("MODEL_FAILED goes to model-error, RETRY back to loading, and the try is unused (no result)", () => {});
    it("START in ready records startedAtMs and enters countdown", () => {});
    it("TICK stays in countdown at startedAtMs + 2999 and moves to drawing at +3000 with drawStartMs = startedAtMs + 3000", () => {});
    it("TICK stays in drawing at drawStartMs + 19999 and moves to confirming at +20000", () => {});
    it("a late TICK (30 s after start, throttled tab) from countdown goes to drawing, then the next TICK ends the round", () => {});
    it("SUBMIT_EARLY in drawing goes to confirming; in other phases it changes nothing", () => {});
    it("CONFIRMED in confirming goes to submitting; in other phases it changes nothing", () => {});
    it("SUBMIT_OK stores the result and goes to result; SUBMIT_OFFLINE goes to offline; ONLINE goes back to submitting", () => {});
    it("SUBMIT_REJECTED goes to rejected with the message", () => {});
    it("PRACTICE from result goes to ready with practice true and no result", () => {});
    it("RECOVERED (a pending entry that finally succeeded at page load) goes to result from any phase", () => {});
    it("events not listed for a phase return the same state object", () => { /* expect(next).toBe(state) */ });
    it("the reducer does not mutate its input", () => { /* Object.freeze(state) then call */ });
    it("roundClock: countdownStep 3, 2, 1 at startedAtMs + 0, 1000, 2000 and null from 3000", () => {});
    it("roundClock: secondsLeft is 20 at drawStartMs, 1 at drawStartMs + 19001, 0 at +20000 and never negative", () => {});
    it("roundClock: secondsLeft is 20 and countdownStep null when no round has started", () => {});
    ```

    `roundClock(state: RoundState, nowMs: number): { countdownStep: 3 | 2 | 1 | null; secondsLeft: number }` is also exported from `round.ts` (`secondsLeft = ceil(max(0, ROUND_MS - (nowMs - drawStartMs)) / 1000)` while drawing, `ROUND_MS / 1000` before): the frontend hook only calls it, so the display numbers have a unit test.
  - Step 2: run `bun run test:unit src/features/daily-dig/round.test.ts`; expected FAIL
  - Step 3: implement as a `switch` on `event.type` then `state.phase`; no clock reads (time arrives in events).
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): round reducer with an injected clock`
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.12, 3.13, 3.14, 11.3, 11.5_

- [x] 9. Submit outcome classification and retry delay
  - Files: create `src/features/daily-dig/submit-outcome.ts`, `src/features/daily-dig/submit-outcome.test.ts`
  - Consumes: nothing
  - Produces: `type SubmitOutcome = { kind: "offline" } | { kind: "rate-limited"; waitMs: number } | { kind: "rejected" } | { kind: "sign-in" }`; `classifySubmitError(error: unknown): SubmitOutcome`; `retryDelayMs(retryAfterSeconds: unknown): number`. `error` is the tRPC client error shape `{ data?: { code?: string; retryAfterSeconds?: number } | null }`. `UNAUTHORIZED` is `sign-in`; `BAD_REQUEST` and `FORBIDDEN` are `rejected`; `TOO_MANY_REQUESTS` is `rate-limited` with `waitMs = retryDelayMs(data.retryAfterSeconds)`; everything else (no `data.code`, `INTERNAL_SERVER_ERROR`, `TIMEOUT`, a plain `TypeError` from fetch) is `offline`.
  - Step 1: write the failing tests:

    ```ts
    it("a fetch TypeError is offline", () => { expect(classifySubmitError(new TypeError("Failed to fetch"))).toEqual({ kind: "offline" }); });
    it("INTERNAL_SERVER_ERROR is offline (retry later)", () => { expect(classifySubmitError({ data: { code: "INTERNAL_SERVER_ERROR" } })).toEqual({ kind: "offline" }); });
    it("BAD_REQUEST is rejected", () => { expect(classifySubmitError({ data: { code: "BAD_REQUEST" } })).toEqual({ kind: "rejected" }); });
    it("UNAUTHORIZED asks for sign-in", () => { expect(classifySubmitError({ data: { code: "UNAUTHORIZED" } })).toEqual({ kind: "sign-in" }); });
    it("TOO_MANY_REQUESTS waits retryAfterSeconds", () => { expect(classifySubmitError({ data: { code: "TOO_MANY_REQUESTS", retryAfterSeconds: 7 } })).toEqual({ kind: "rate-limited", waitMs: 7000 }); });
    it("a missing, zero, negative, NaN or huge retryAfterSeconds falls back to 5 s and is capped at 60 s", () => { expect(retryDelayMs(undefined)).toBe(5000); expect(retryDelayMs(0)).toBe(5000); expect(retryDelayMs(-3)).toBe(5000); expect(retryDelayMs(Number.NaN)).toBe(5000); expect(retryDelayMs(600)).toBe(60000); });
    it("null and non-objects are offline", () => { expect(classifySubmitError(null)).toEqual({ kind: "offline" }); expect(classifySubmitError("x")).toEqual({ kind: "offline" }); });
    it("planRetry: rate-limited resends after waitMs and keeps the pending entry", () => { expect(planRetry({ kind: "rate-limited", waitMs: 7000 }, { signInRetried: false })).toEqual({ action: "resend-after", ms: 7000 }); });
    it("planRetry: sign-in signs in and resends once, then gives up as rejected", () => { expect(planRetry({ kind: "sign-in" }, { signInRetried: false })).toEqual({ action: "sign-in-then-resend" }); expect(planRetry({ kind: "sign-in" }, { signInRetried: true })).toEqual({ action: "discard" }); });
    it("planRetry: offline waits for the online event, rejected discards", () => { expect(planRetry({ kind: "offline" }, { signInRetried: false })).toEqual({ action: "wait-online" }); expect(planRetry({ kind: "rejected" }, { signInRetried: false })).toEqual({ action: "discard" }); });
    ```

    Also produced: `planRetry(outcome: SubmitOutcome, attempt: { signInRetried: boolean }): { action: "resend-after"; ms: number } | { action: "sign-in-then-resend" } | { action: "wait-online" } | { action: "discard" }`, the retry policy the frontend hook follows ("discard" means clear the pending entry and show the rejected message).
  - Step 2: run `bun run test:unit src/features/daily-dig/submit-outcome.test.ts`; expected FAIL
  - Step 3: implement. Platform task 9 puts `data.retryAfterSeconds` on every `TOO_MANY_REQUESTS`; the 5 s fallback is only a guard for a malformed or missing value.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): classify submit errors for retry and discard`
  - _Requirements: 11.1, 11.4, 11.5, 12.3_

- [ ] 10. Schemas
  - Files: create `src/features/daily-dig/schemas/daily.ts`, `src/features/daily-dig/schemas/daily.test.ts`
  - Consumes: `drawingSchema` from `~/features/canvas-engine` (canvas-engine task 13 barrel); `StratumId` (task 5)
  - Produces (zod schemas and `z.infer` types of the same names in PascalCase): `dateSchema` (`^\d{4}-\d{2}-\d{2}$` and a real date); `labelSchema` (`^[A-Za-z0-9_-]+$`, 1 to 64 characters); `outcomeSchema` = `confirmed | timed_out | rejected`; `submitInputSchema` = `{ date, drawing: drawingSchema, label: labelSchema.nullable(), confidence: number 0 to 1, outcome: outcomeSchema }` with a refine from `isOutcomeConsistent`; `resultSchema` = `{ date, dayNumber, valid, label: string | null, depth, stratum: StratumId, sharePercent, streak, points: { depth, streakBonus } }`; `todaySchema` = `{ date, dayNumber, themeId, prompt, classes: string[], challenge, nextPromptAt: Date, played: Result | null }`; `distributionInputSchema` = `{ date }`; `distributionSchema` = `{ date, total, top: { label, count }[], other }`; `historyInputSchema` = `{ limit?: int 1 to 100 }` (default 30 applied by the router); `historySchema` = `{ date, label: string | null, depth, stratum: StratumId }[]`; `labelRarityInputSchema` = `{ labels: labelSchema[] }` (1 to 8); `labelRaritySchema` = record of label to `number | null`; types `SubmitInput`, `Result`, `Today`, `Distribution`, `HistoryItem`
  - Step 1: write the failing tests in `daily.test.ts`:

    ```ts
    const ok = { date: "2026-12-01", drawing: [], label: "cat", confidence: 0.9, outcome: "confirmed" };
    it("accepts a valid submit input, with a null label and an empty drawing", () => { expect(submitInputSchema.safeParse(ok).success).toBe(true); expect(submitInputSchema.safeParse({ ...ok, label: null, confidence: 0, outcome: "timed_out" }).success).toBe(true); });
    it("rejects a null label with outcome confirmed, a label with outcome timed_out, and an unknown outcome", () => {});
    it.each(["", "a b", "x".repeat(65), "naïve", "cat;drop"])("rejects label %j", (label) => { expect(submitInputSchema.safeParse({ ...ok, label }).success).toBe(false); });
    it.each([-0.01, 1.01, Number.NaN, Number.POSITIVE_INFINITY])("rejects confidence %s", (confidence) => {});
    it.each(["2026-12-1", "2026-02-30", "tomorrow", ""])("rejects date %j", (date) => {});
    it("rejects an oversized drawing through canvas-engine's schema (201 strokes)", () => {});
    it("historyInputSchema accepts 1 and 100, rejects 0 and 101", () => {});
    it("labelRarityInputSchema accepts 1 to 8 labels, rejects 0 and 9", () => {});
    it("resultSchema accepts every StratumId and rejects an unknown one", () => {});
    ```

  - Step 2: run `bun run test:unit src/features/daily-dig/schemas/daily.test.ts`; expected FAIL
  - Step 3: implement. Reuse `drawingSchema` as-is; do not restate limits.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): zod schemas for the daily procedures`
  - _Requirements: 5.1, 5.7, 7.1, 7.2, 7.5, 14.1_

- [x] 11. Pending-submit storage over an injected store
  - Files: create `src/features/daily-dig/pending.ts`, `src/features/daily-dig/pending.test.ts`
  - Consumes: `isSubmittableDate` (task 2); `SubmitInput`, `submitInputSchema` (task 10)
  - Produces: `PENDING_KEY = "oddsketch.daily.pending"`; `interface KeyValueStore { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }` (structurally `Storage`); `savePending(store: KeyValueStore, entry: SubmitInput): boolean` (false when the store throws, for example quota or private mode); `loadPending(store: KeyValueStore, now: Date): SubmitInput | null` (removes and returns null when the JSON does not parse, fails `submitInputSchema`, or `isSubmittableDate(entry.date, now)` is false); `clearPending(store: KeyValueStore): void`
  - Step 1: write the failing tests with a `Map`-backed stub store:

    ```ts
    it("save then load returns the entry", () => {});
    it("load of an empty store is null", () => {});
    it("load removes and ignores an entry for a date the server would refuse (yesterday at 02:00:00 UTC)", () => {});
    it("load keeps yesterday's entry at 01:59:59 UTC", () => {});
    it("load removes corrupted JSON", () => { store.setItem(PENDING_KEY, "{not json"); expect(loadPending(store, now)).toBeNull(); expect(store.getItem(PENDING_KEY)).toBeNull(); });
    it("load removes a wrong-shape entry (label too long, confidence 2, no drawing)", () => {});
    it("clearPending removes the key", () => {});
    it("savePending returns false and does not throw when setItem throws", () => {});
    it("load does not throw when getItem throws", () => {});
    ```

  - Step 2: run `bun run test:unit src/features/daily-dig/pending.test.ts`; expected FAIL
  - Step 3: implement over `KeyValueStore` with `try/catch` around every store call and `submitInputSchema.safeParse(JSON.parse(raw))`. The `localStorage` binding lives inside `useDailyRound`, frontend task F2.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): pending submit storage over an injected store`
  - _Requirements: 11.1, 11.2_

- [x] 12. Pure barrel and purity check
  - Files: create `src/features/daily-dig/index.ts`, `src/features/daily-dig/index.test.ts`, `src/features/daily-dig/purity.test.ts`
  - Consumes: every pure module (tasks 1 to 11)
  - Produces: `index.ts` re-exporting the public names of `themes.ts`, `schedule.ts`, `validity.ts`, `rarity.ts`, `streak.ts`, `share.ts`, `round.ts`, `submit-outcome.ts`, `pending.ts` and `schemas/daily.ts` (all names listed in those tasks' Produces lines) and nothing from `server/`. Its last line, when this task commits it, is the comment `// UI exports`; the frontend plan adds only lines under that comment, so no test may assert the file ends with it (assert the line exists and nothing above it re-exports from `components/`).
  - Step 1: write the failing tests. `index.test.ts`: `it("exports every name the frontend and ghost-rooms import")` checking `toHaveProperty` for `THEMES`, `themeById`, `roomEligible`, `EXCLUDED_CLASSES`, `promptForDate`, `selectDailyPrompt`, `isOutcomeConsistent`, `outcomeSchema`, `isSubmittableDate`, `utcDate`, `nextPromptAt`, `dayNumber`, `isValidAnswer`, `answerFromGuesses`, `STRATA`, `stratumName`, `rarityToDepth`, `currentStreak`, `buildShareText`, `roundReducer`, `initialRound`, `COUNTDOWN_MS`, `ROUND_MS`, `GUESS_INTERVAL_MS`, `classifySubmitError`, `retryDelayMs`, `planRetry`, `roundClock`, `savePending`, `loadPending`, `clearPending`, `PENDING_KEY`, `submitInputSchema`, `resultSchema`, `todaySchema`, `distributionSchema`, `historySchema`, `CREDIT_LINE`; and `it("does not export server code")` asserting no `submitDaily`, `ensurePrompt` or `dailyRouter`. `purity.test.ts`: `it("pure modules import no React, DOM or database code")` reads `themes.ts`, `schedule.ts`, `validity.ts`, `rarity.ts`, `streak.ts`, `share.ts`, `round.ts`, `submit-outcome.ts`, `pending.ts`, `schemas/daily.ts` with `node:fs` and asserts none matches `/from "(react|react-dom|next[^"]*|~\/server[^"]*|drizzle-orm[^"]*|postgres)"/` nor `/\b(window|document|localStorage|sessionStorage)\b/`.
  - Step 2: run `bun run test:unit src/features/daily-dig/index.test.ts src/features/daily-dig/purity.test.ts`; expected FAIL
  - Step 3: write `index.ts`.
  - Step 4: run the same command; expected PASS; then `make anti-slop`; expected exit 0
  - Step 5: commit `feat(daily-dig): public barrel for the pure modules`
  - _Requirements: 15.1, 15.2_

- [ ] 13. Prompt service
  - Files: create `src/features/daily-dig/server/service.ts`, `src/features/daily-dig/server/service.db.test.ts`
  - Consumes: `dailyPrompts`, `classPool` (platform task 4), `selectDailyPrompt` (task 3.2), `addDays`, `utcDate` (task 2)
  - Produces: `type Db = typeof db` from `~/server/db`; `type PromptRow = { date: string; themeId: string; prompt: string; classes: string[]; challenge: boolean }`; `ensurePrompt(db: Db | Tx, date: string): Promise<PromptRow>`: reads the previous `RECENT_DAYS_NO_REPEAT` `daily_prompts` rows and the `class_pool` statuses (a failed or empty read becomes `status: null`), computes `selectDailyPrompt(date, recent, pool)`, inserts with do-nothing-on-conflict on `date`, then reads and returns the stored row
  - Step 1: write the failing db tests (helper `freshDate()` returns a random unused date between 2200-01-01 and 2999-12-31 so rows from other runs never collide):

    ```ts
    it("creates the row from the schedule, without classes used in the previous 14 days or retired in class_pool", async () => {});
    it("falls back to FALLBACK_CLASSES when class_pool is empty", async () => {});
    it("two concurrent calls end with exactly one row and equal results", async () => { const [a, b] = await Promise.all([ensurePrompt(db, d), ensurePrompt(db, d)]); expect(a).toEqual(b); /* select count = 1 */ });
    it("an existing row wins over the schedule (a pre-inserted spooky row is returned unchanged)", async () => {});
    it("calling again after the schedule's data changed returns the stored row", async () => { /* insert a row with themeId 'custom', then ensurePrompt returns 'custom' */ });
    ```

  - Step 2: run `bun run test --project=db src/features/daily-dig/server/service.db.test.ts`; expected FAIL
  - Step 3: implement with `insert(...).onConflictDoNothing()` then `select`.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): create each day's prompt row once`
  - _Requirements: 1.3, 1.4, 2.10, 2.11, 2.12, 2.13, 5.8_

- [ ] 14. Submit service
  - Files: modify `src/features/daily-dig/server/service.ts`, `src/features/daily-dig/server/service.db.test.ts`
  - Consumes: `ensurePrompt` (task 13), `dailySubmissions`, `pointsLedger` (platform task 4), `earnPoints`, `Tx` (platform task 10), `isSubmittableDate`, `dayNumber`, `utcDate` (task 2), `isValidAnswer` (task 4), `rarityToDepth`, `FOG` (task 5), `currentStreak`, `streakBonusFor` (task 6), `SubmitInput`, `Result` (task 10), `classOutcomesDaily` (platform task 4)
  - Produces: `submitDaily(db: Db, now: Date, playerId: string, input: SubmitInput): Promise<Result>`; `resultFromRow(tx: Tx | Db, now: Date, row: SubmissionRow): Promise<Result>` (also used by task 15); `insertSubmission(tx: Tx | Db, row: { playerId: string; date: string; label: string | null; confidence: number; valid: boolean; strokes: Drawing | null }): Promise<{ id: number } | null>` (inserts `depth = 0` and `stratum = valid ? "lawn" : "fog"`; the submit path then updates both) (null when the unique key already existed; the one insert path shared with the seed script, task 17)
  - Behaviour: throws `TRPCError({ code: "BAD_REQUEST" })` when `isSubmittableDate(input.date, now)` is false. In one transaction: `ensurePrompt`; `valid = isValidAnswer(input, prompt.classes)` (any client flag is ignored, R4.3); `insertSubmission`; if it returned null, read the stored row and return `resultFromRow` (R5.4, R5.5; no recomputation, no ledger write); else, when valid, `count` of valid rows for (date, label) and `total` of valid rows for the date (both include the new row), `{ stratum, depth } = rarityToDepth(count, total)`, else `FOG`; update the row's depth and stratum; for the winner of the insert with a non-null label, upsert `class_outcomes_daily(label, date)` and add 1 to the counter named by `input.outcome` (no player id; no row for a null label; none for a repeat); read the player's dates (newest 400) and compute `streak = currentStreak(datesUpTo(input.date), input.date)`; `earnPoints(tx, { playerId, amount: depth, reason: "daily", refKey: input.date })` when `depth > 0`; `earnPoints(tx, { playerId, amount: STREAK_BONUS, reason: "daily_streak", refKey: input.date })` when `streakBonusFor(streak) > 0`. `resultFromRow` rebuilds from storage: `valid`, `depth` and `stratum` stored (never recomputed), `sharePercent = valid ? 100 * count / total : 0` live, `streak` as of the row's date, `points = { depth: <ledger delta for reason daily and refKey date, else 0>, streakBonus: <same for daily_streak> }` read from `pointsLedger` (read only).
  - Step 1: write the failing db tests (players inserted directly with `crypto.randomUUID()`; `now` is `${date}T12:00:00Z`):

    ```ts
    it("a valid first answer of the day: 100% share, lawn, 0 m, no ledger entry, streak 1", async () => {});
    it("the second player with the same label and the third with another label get rarity depths from live counts", async () => { /* seed 9 valid cat rows then submit 'dog' (1 of 10) -> share 10 -> grave-row, 100 m, ledger +100 reason daily refKey date */ });
    it("a rare answer pays its depth into the ledger exactly once", async () => { /* balanceOf equals depth after two identical submits */ });
    it("an invalid answer (confidence 0.09) stores depth 0, fog, no points, and counts toward the streak", async () => {});
    it("an off-category label is invalid", async () => {});
    it("an empty drawing with no label submits as fog and counts toward the streak", async () => { /* label null, confidence 0, outcome timed_out, drawing [] */ });
    it("a labelled first submit adds one count to the outcome named; a repeat adds none; a null label (none of these) writes no class_outcomes_daily row", async () => {});
    it("a client-sent 'valid: true' field is ignored", async () => { /* pass an input with an extra valid flag cast as SubmitInput; valid is recomputed */ });
    it("a retry returns the stored result unchanged and writes nothing", async () => { /* second call with a different label returns the first result, row count 1, ledger count unchanged */ });
    it("two concurrent submits give one row and one set of points", async () => { await Promise.all([submitDaily(...), submitDaily(...)]); /* rows 1; balance equals depth once */ });
    it("a failure after the row is inserted leaves neither a row nor points", async () => { /* make earnPoints throw with vi.mock("~/features/points", ...) (the barrel the service imports) for this test; expect no daily_submissions row */ });
    it("yesterday is accepted at 01:59:59 UTC and rejected at 02:00:00 UTC", async () => { /* BAD_REQUEST; nothing stored on rejection */ });
    it("tomorrow and two days ago are BAD_REQUEST", async () => {});
    it("a 7th consecutive day adds 50 points reason daily_streak refKey that date, once", async () => { /* insert 6 earlier submissions directly via insertSubmission, then submit day 7 */ });
    it("a submit for yesterday inside the grace window creates the prompt row for yesterday if missing", async () => {});
    it("an already-played retry rebuilds points from the ledger, including a streak bonus paid earlier", async () => {});
    it("a retry after strokes were cleared (null strokes) still returns the result", async () => {});
    ```

  - Step 2: run `bun run test --project=db src/features/daily-dig/server/service.db.test.ts`; expected FAIL, `submitDaily` not exported
  - Step 3: implement. Do the check, prompt, insert and every write inside `db.transaction`. The loser of a concurrent insert must not recompute depth (design, "The submit transaction", step 4).
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): submit transaction with rarity, depth, streak and points`
  - _Requirements: 4.3, 4.4, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 5.12, 6.1, 6.7, 6.8, 8.4, 9.1, 9.2, 9.3, 9.4, 12.5_

- [x] 15. Read services
  - Files: modify `src/features/daily-dig/server/service.ts`, `src/features/daily-dig/server/service.db.test.ts`
  - Consumes: `ensurePrompt`, `resultFromRow` (tasks 13, 14), `nextPromptAt`, `dayNumber` (task 2), `Today`, `Distribution`, `HistoryItem` (task 10)
  - Produces: `getToday(db: Db, now: Date, playerId: string): Promise<Today>` (runs `ensurePrompt(utcDate(now))`; `played` is the rebuilt result or null); `getDistribution(db: Db, now: Date, playerId: string, date: string): Promise<Distribution>` (`BAD_REQUEST` when `date > utcDate(now)`, checked first; `FORBIDDEN` when the player has no submission for `date`; `total` is valid answers, `top` the 8 labels with most valid answers by count then label, `other` the rest summed); `getHistory(db: Db, playerId: string, limit: number): Promise<HistoryItem[]>` (newest first, never any drawing or other player's data); `labelRarity(db: Db, labels: string[]): Promise<Record<string, number | null>>` (valid count of the label over all dates divided by all valid count, `null` when the label has no valid row or no valid rows exist)
  - Step 1: write the failing db tests:

    ```ts
    it("today creates the prompt and has played null before submitting, the result after", async () => {});
    it("today's nextPromptAt is the next 00:00 UTC and dayNumber matches", async () => {});
    it("distribution counts only valid answers, top 8 by count, rest in other", async () => { /* 10 labels with distinct counts */ });
    it("distribution for an unplayed date is FORBIDDEN, for tomorrow BAD_REQUEST (even when unplayed)", async () => {});
    it("distribution shows no player ids, handles or drawings", async () => { /* JSON.stringify(result) has none of the seeded player ids */ });
    it("history is newest first, 30 by default, at most the limit, with label depth stratum and date only", async () => {});
    it("history and today still work for a row whose strokes are null", async () => {});
    it("history shows only the caller's rows", async () => {});
    it("labelRarity returns count/total over all dates, null (not 0) for an unknown label, and null for every label when no valid rows exist", async () => {});
    it("labelRarity counts across dates and themes, per label", async () => {});
    ```

  - Step 2: run `bun run test --project=db src/features/daily-dig/server/service.db.test.ts`; expected FAIL
  - Step 3: implement with count queries over `dailySubmissions` filtered by `valid` (the platform's partial indexes serve them).
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): today, distribution, history and label rarity reads`
  - _Requirements: 1.3, 1.4, 6.8, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 12.4, 13.2, 14.1, 14.2_

- [x] 16. Router
  - Files: modify `src/features/daily-dig/server/router.ts`, `src/server/api/routes.test.ts` (shrink its `unbuilt` list); create `src/features/daily-dig/server/router.db.test.ts`. Never edit `src/server/api/root.ts`.
  - Consumes: `protectedProcedure`, `createTRPCRouter` from `~/server/api/trpc`; `limits` from `~/server/api/rate-limit`; `callerAs` from `~/server/api/test-session`; service functions (tasks 13 to 15); schemas (task 10)
  - Produces: `dailyRouter` replacing the platform stub's body in the same file (never a second router) with `today` (query, `limits.read`), `submit` (mutation, `limits.dailySubmit`, input `submitInputSchema`, output `resultSchema`), `distribution` (query, `limits.read`, input `distributionInputSchema`), `history` (query, `limits.read`, input `historyInputSchema`, default limit 30), `labelRarity` (query, `limits.read`, input `labelRarityInputSchema`). Each handler passes `new Date()` and `ctx.session.id` to the service. Platform task 13 registers `daily: dailyRouter` in `root.ts` under that export name; keep the name and do not touch `root.ts` (platform 4.1).
  - Step 1: write the failing db tests with `callerAs(session)` and `vi.useFakeTimers({ toFake: ["Date"] })` plus `vi.setSystemTime` for the clock:

    ```ts
    it("every daily procedure is UNAUTHORIZED without a session", async () => {});
    it("a guest session (linked false) can call every procedure", async () => {});
    it("submit rejects a label of 65 characters, confidence 1.5 and a 201-stroke drawing with BAD_REQUEST", async () => {});
    it("submit for yesterday at 01:59:59 UTC succeeds and at 02:00:00 UTC is BAD_REQUEST", async () => {});
    it("the 11th submit in a minute by one player is TOO_MANY_REQUESTS (retries of an already-played date still count)", async () => {});
    it("the 121st read in a minute is TOO_MANY_REQUESTS", async () => {});
    it("labelRarity returns null for an unknown label and a number for a known one", async () => {});
    it("distribution for an unplayed date is FORBIDDEN through the router", async () => {});
    it("no response contains another player's id", async () => {});
    ```

  - Step 2: run `bun run test --project=db src/features/daily-dig/server/router.db.test.ts`; expected FAIL (stub answers `NOT_IMPLEMENTED`)
  - Step 3: implement the router; keep `.use(limits.<class>)` as the only limiter. Remove the five `daily.*` paths from the `unbuilt` list in `src/server/api/routes.test.ts` (platform task 13).
  - Step 4: run the same file, then `make test-unit` (includes `routes.test.ts`), `make typecheck` and `make anti-slop`; expected PASS
  - Step 5: commit `feat(daily-dig): the daily router`
  - _Requirements: 5.1, 5.2, 7.1, 7.2, 7.3, 7.4, 7.5, 12.1, 12.2, 12.3, 12.4, 14.1, 14.3_

- [x] 17. Demo seed script
  - Files: create `scripts/seed-daily-demo.ts`, `scripts/seed-daily-demo.db.test.ts`
  - Consumes: `players` with `isSeed`, `assertNotProductionEnv` (platform task 18), `insertSubmission`, `ensurePrompt` (tasks 13, 14), `promptForDate`, `isValidAnswer`, `rarityToDepth`, `addDays` (pure modules), `makeFakeDrawing` from `~/features/canvas-engine`; platform `scripts/unseed.ts` removes the data
  - Produces: `seedDailyDemo(db: Db, opts: { recordingDay: string; players?: number; spookyThemeId?: string }): Promise<{ players: number; submissions: number }>` exported, run as `bun scripts/seed-daily-demo.ts <YYYY-MM-DD> [spookyThemeId]` through an `import.meta.main` guard. It creates `players` rows with fixed ids derived from the index (so a second run finds the same ids) and `isSeed: true`, 60 players by default; for each of the 14 days before the recording day and for the recording day itself it inserts submissions through `insertSubmission` only (no points, no `earnPoints` import); the recording day's labels follow a long tail over the day's class list: the first label about 40% of the answers, the next two about 15% each, and at least four labels that hold under 2% of the valid answers (so Catacombs, Fossil layer and Molten core are reachable, R16.2); after the inserts it sets each valid row's `depth` and `stratum` with `rarityToDepth` over the final counts; when `spookyThemeId` is given it first inserts that theme's `daily_prompts` row for the recording day (do nothing if present, R16.6). It never writes `is_seed` outside `players` and never reads it.
  - Step 1: write the failing db test:

    ```ts
    it("creates fake players with is_seed true and fake submissions for 15 days", async () => {});
    it("running it twice adds no rows", async () => { /* counts equal after the second run; returns submissions 0 the second time */ });
    it("writes no points ledger rows for the fake players", async () => {});
    it("the recording day has at least 4 labels under 2% of the valid answers and one over 30%", async () => {});
    it("spookyThemeId pre-inserts that theme's prompt row for the recording day, and ensurePrompt then returns it", async () => {});
    it("seed players are removable by the platform's unseed()", async () => { /* import unseed from scripts/unseed.ts; after it, none of the seeded players or submissions remain */ });
    ```

  - Step 2: run `bun run test --project=db scripts/seed-daily-demo.db.test.ts`; expected FAIL
  - Step 3: implement with a seeded mulberry32 generator (a few lines) so reruns choose the same labels; derive the submission set from `(playerIndex, day)` before inserting so a rerun produces the same keys and `insertSubmission` returns null for them. Header comment: local and demo databases only, removal is `bun scripts/unseed.ts` (platform). The `import.meta.main` entry first calls `assertNotProductionEnv(process.env)` from `./unseed` (platform task 18) and exits 1 on a throw, so the seed refuses a production or preview environment just as unseed does; `seedDailyDemo(db)` itself has no guard so the db test can call it.
  - Step 4: run the same command; expected PASS. Run `make knip`; `scripts/*.{ts,mjs}` is already a knip entry, so no `package.json` change.
  - Step 5: commit `feat(daily-dig): demo seed script writing is_seed players and fake submissions`
  - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6_

- [x] 18. Final gates
  - Files: none (fix only what a gate reports, inside `src/features/daily-dig/` and `scripts/seed-daily-demo*.ts`)
  - Step 1: run `make test-unit`; expected all daily-dig unit tests PASS
  - Step 2: run the three db files (`service.db.test.ts`, `router.db.test.ts`, `scripts/seed-daily-demo.db.test.ts`) with `bun run test --project=db <file>`; expected PASS
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`, `make policy`; expected exit 0 each
  - Step 4: run `make knip`; expected no unused files under `src/features/daily-dig/`. Unused-export hits for names the frontend will import are expected until its plan lands: record them in the commit body, do not silence them.
  - Step 5: confirm with `git grep -n "console\." src/features/daily-dig scripts/seed-daily-demo.ts` (prints nothing), `git grep -nE "delete\(dailyPrompts|update\(dailyPrompts|runRetention|cron" src/features/daily-dig` (prints nothing: no retention code, no prompt rewrite, R1.5, R13.1), and `git grep -n "insert(pointsLedger" src/features/daily-dig scripts/seed-daily-demo.ts` (prints nothing: ledger writes only through `earnPoints`, R9.4)
  - Step 6: if a gate forced a change, commit `fix(daily-dig): satisfy final gates` with the exact changed paths; otherwise no commit.
  - _Requirements: 1.5, 9.4, 13.1, 15.2_

## Requirement coverage

Backend tasks (B) and frontend tasks (F, in `tasks-frontend.md`). Every requirement number appears below.

| Requirement                                         | Task                                           |
| --------------------------------------------------- | ---------------------------------------------- |
| 1.1                                                 | B2                                             |
| 1.2                                                 | B3, B3.1                                       |
| 1.3, 1.4                                            | B13, B15                                       |
| 1.5                                                 | B18 (no code deletes or rewrites a prompt row) |
| 1.6                                                 | B2                                             |
| 2.1, 2.2                                            | B1                                             |
| 2.3, 2.4                                            | B3                                             |
| 2.5                                                 | B1                                             |
| 2.6, 2.7                                            | B3, B3.1                                       |
| 2.8                                                 | B1                                             |
| 2.9                                                 | B1 (`CREDIT_LINE`), F8 (renders it)            |
| 2.10, 2.11, 2.12, 2.13                              | B3.2, B13                                      |
| 3.1, 3.2, 3.3, 3.4, 3.5, 3.6                        | B8 (rules), F2 (clock and timers)              |
| 3.7                                                 | F2, F4                                         |
| 3.13, 3.14                                          | B8 (`confirming`), F2, F4, F7                  |
| 3.8, 3.9                                            | B4 (`answerFromGuesses`), F2 (final run)       |
| 3.10                                                | F2                                             |
| 3.11                                                | F8                                             |
| 3.12                                                | B8 (`PRACTICE`), F2, F6                        |
| 4.1                                                 | F2                                             |
| 4.2, 4.5                                            | B4                                             |
| 4.3, 4.4                                            | B14                                            |
| 5.1                                                 | B4, B10, B16                                   |
| 5.2                                                 | B2, B14, B16                                   |
| 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 5.12 | B14                                            |
| 6.1                                                 | B14                                            |
| 6.2, 6.3, 6.4, 6.5, 6.6                             | B5, B5.1                                       |
| 6.7, 6.8                                            | B14, B15                                       |
| 7.1, 7.2, 7.3, 7.4, 7.5, 7.6                        | B10, B15, B16                                  |
| 8.1, 8.2, 8.3                                       | B6, B6.1                                       |
| 8.4                                                 | B14                                            |
| 9.1, 9.2, 9.3, 9.4                                  | B14 (9.4 also B18)                             |
| 10.1, 10.2, 10.3, 10.5, 10.6                        | B7, B7.1                                       |
| 10.4                                                | F5                                             |
| 11.1                                                | B9, B11, F2                                    |
| 11.2                                                | B11                                            |
| 11.3                                                | B8 (`RECOVERED`), F2                           |
| 11.4, 11.5                                          | B9, B8, F2, F7                                 |
| 12.1, 12.2, 12.3                                    | B16 (12.3 also B9)                             |
| 12.4                                                | B15, B16                                       |
| 12.5                                                | B2, B14                                        |
| 13.1                                                | B18                                            |
| 13.2                                                | B14, B15                                       |
| 14.1, 14.2                                          | B10, B15, B16                                  |
| 14.3                                                | B16 (no scaling here, ghost-rooms owns it)     |
| 15.1                                                | B12, F8                                        |
| 15.2                                                | B12, B18                                       |
| 15.3, 15.4, 15.5                                    | F3 to F8                                       |
| 16.1, 16.2, 16.3, 16.4, 16.5, 16.6                  | B17                                            |

## Self-review notes

- Spec coverage: every requirement above has a task; the three tasks that depend on unbuilt neighbours (10, 14, 17) name the exact export they wait for.
- Names match across tasks: `answerFromGuesses` (4, 12, F2), `rarityToDepth` and `FOG` (5, 14, 17), `insertSubmission` (14, 17), `STREAK_BONUS` (6, 14), `KeyValueStore` (11, F3), `classifySubmitError` and `retryDelayMs` (9, 12, F2).
- Not done here, by design: any `*.test.tsx`, Playwright, a limiter, a retention route, a migration (platform owns every schema item).
- Untested by a unit test (no DOM project): the live top-1 guess loop never starting a run while one is pending (R3.7); frontend task F2 checks it in Storybook.
