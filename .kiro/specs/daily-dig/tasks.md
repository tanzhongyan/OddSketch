# Implementation Plan: daily-dig (backend)

**Goal:** Build the server side and the pure logic of the solo daily run: the fixed prompt data and its offline tier pipeline, the pure UTC schedule of 7 themes, answer validity and outcome, tier, depth and layer, streaks, the share text and card data, the round reducer, pending-submit storage logic, the per-round submit transaction, the reads (`today`, `distribution`, `summary`, `history`, the fail-rate query), the `daily` router, and the demo seed script.

**Architecture:** The prompt data module lives in `packages/shared/contract` and is generated once by the offline pipeline under `scripts/prompt-tiers/`; it is committed and nothing recomputes it at runtime. Pure modules under `src/features/daily-dig/` (no React, DOM, `window`, `localStorage` or database imports) carry every other rule and are tested in the Node unit project. One service file runs each round submit in a single transaction through the platform's tables and ledger. The router is a thin layer over the service. The frontend plan (`.kiro/specs/daily-dig/tasks-frontend.md`, Zhong Yan) wires these modules to React and never reimplements a rule.

**Tech Stack:** TypeScript strict, Bun, Vitest (`unit` and `db` projects), `fast-check` (installed by platform task 1), zod, tRPC 11, Drizzle on Postgres. The pipeline adds no direct dependency: stage a is a one-off Python script run by hand with the `wordfreq` package, and its output is committed as JSON.

**Spec:** `.kiro/specs/daily-dig/requirements.md` and `design.md`; prompt content, the tier rule and the pipeline in `.kiro/specs/daily-dig/prompt-themes.md`. The plan argues from the spec, so executors read all three. Numbers like "R6.3" are requirement numbers.

**Split:** this file is the backend plan (WeiShen). The frontend plan is `.kiro/specs/daily-dig/tasks-frontend.md` (Zhong Yan). Backend owns: the prompt data module and pipeline, `src/features/daily-dig/*.ts` pure modules, `schemas/`, `server/`, `scripts/seed-daily-demo.ts`, and all unit and db tests. The `daily` registration in `src/server/api/root.ts` is platform task 13's and is not edited here; the `admin.themeFailRates` procedure is admin-console's and calls task 15.1. Frontend owns hooks, components, stories, `src/app/daily/page.tsx` and the browser binding of storage.

## Depends on other plans (cite by export name)

| Needs                                                                                                                                                                                                                                                                | From                                                           | Tasks here that wait for it     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------- |
| `fast-check` in `package.json`; `callerAs(session)` from `~/server/api/test-session`                                                                                                                                                                                 | platform backend plan, task 1                                  | all `.1` property sub-tasks, 16 |
| Tables `players`, `dailyPrompts` (`theme_ids`, `challenge`), `dailySubmissions` (`round`, `tier`, `depth`, unique `(player_id, date, round)`), `pointsLedger` from `~/server/db/schema`, with the `(date, round, label)` and `(date, round)` indexes                 | platform task 4                                                | 13, 14, 15, 15.1, 17            |
| `earnPoints(tx, { playerId, amount, reason, refKey? })`, `Tx` and `LEDGER_REASONS` from the barrel `~/features/points` (never the deep path: the `feature-no-deep-imports` anti-slop rule rejects it)                                                                | platform task 10                                               | 14                              |
| `protectedProcedure`, `limits.read`, `limits.dailySubmit` (refusals carry `data.retryAfterSeconds`), the `dailyRouter` stub at `src/features/daily-dig/server/router.ts`, already registered in `root.ts`, and the `unbuilt` list in `src/server/api/routes.test.ts` | platform tasks 8, 9, 13                                        | 16                              |
| `players.isSeed`, `scripts/unseed.ts`                                                                                                                                                                                                                                | platform task 18                                               | 17                              |
| `CONFIRM_CONFIDENCE_MIN`, `INFERENCE_INTERVAL_MS` from `packages/shared/contract`                                                                                                                                                                                    | platform and fe-be-contract tasks                              | 4, 10, 14                       |
| `drawingSchema`, `Drawing`, `makeFakeDrawing` from `~/features/canvas-engine` (barrel)                                                                                                                                                                               | canvas-engine plan, task 13 (`drawingSchema` itself is task 2) | 10, 11, 12, 14, 15, 17          |
| The 345 DoodleNet class names (`CLASS_NAMES`) from `~/features/doodle-recognition` or a fixture copied from the vendored model's `class_names.txt` (O5)                                                                                                              | recognition-and-confirm plan, spike S1                         | 1, 1.1                          |

Tasks 2 to 12 need nothing from other plans except `fast-check` for the property sub-tasks and, for task 10 onward, the canvas-engine barrel. Do task 1 steps 1 to 3 first, then task 1.1 (which commits `prompt-data.ts`), then task 1 step 4. If `fast-check` is missing from `package.json` (`grep -n fast-check package.json`), platform task 1 has not landed: do the tasks, skip the `.1` sub-tasks, and do those after it lands. Never install it here.

## File Structure

Each file has one job. Paths under `src/features/daily-dig/` are written relative to it; any other path is spelled in full.

| File                                       | Responsibility                                                                                                                   |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared/contract/prompt-tiers.ts` | Types, `TIER_METRES`, `TIER_ROOM_BONUS`, `tierForRank`, `tierOf`, `themeById`, `roomEligible`, `EXCLUDED_CLASSES`, `CREDIT_LINE` |
| `packages/shared/contract/prompt-data.ts`  | Generated and committed themes, ranked and tiered classes, `DAILY_THEME_ORDER`, `SPOOKY_THEME_ORDER`, `WILDCARD_THEME_IDS`       |
| `scripts/prompt-tiers/`                    | Offline pipeline: frequency prior, ranking prompt and parser, review, recognition filter, tier assignment, order builder, report |
| `schedule.ts`                              | Date helpers and `promptForDate` (the day's 7 theme ids)                                                                         |
| `validity.ts`                              | `isValidAnswer`, `outcomeOf`, `canSubmit`, `answerFromGuesses`                                                                   |
| `layers.ts`                                | `LAYERS`, `layerOf`, `roundDepth`, `totalDepth`, `MAX_TOTAL_DEPTH`                                                               |
| `streak.ts`                                | `currentStreak`, `streakBonusFor`                                                                                                |
| `share.ts`                                 | `buildShareText`, `buildShareCard`, `SHARE_URL`                                                                                  |
| `round.ts`                                 | `roundReducer`, `initialRound`, `roundClock`, timing constants                                                                   |
| `submit-outcome.ts`                        | `classifySubmitError`, `retryDelayMs`, `planRetry`                                                                               |
| `pending.ts`                               | Pending-submit storage over an injected `KeyValueStore`                                                                          |
| `schemas/daily.ts`                         | zod schemas and inferred types                                                                                                   |
| `server/service.ts`                        | `ensurePrompt`, `submitDaily`, `getToday`, `getDistribution`, `getSummary`, `getHistory`, `themeFailRates`                       |
| `server/router.ts`                         | `dailyRouter`                                                                                                                    |
| `server/index.ts`                          | Server entry for scripts and the admin router: `ensurePrompt`, `insertSubmission`, `themeFailRates`                              |
| `index.ts`                                 | Barrel with the pure exports (frontend adds UI lines under `// UI exports`)                                                      |
| `scripts/seed-daily-demo.ts`               | Demo seed                                                                                                                        |

## Global Constraints

- Today is the UTC date `YYYY-MM-DD`; the server clock decides, never the client (R1.1, R13.5).
- A run is 7 rounds. Round: `COUNTDOWN_MS = 3000`, `ROUND_MS = 20000`, `GUESS_INTERVAL_MS = INFERENCE_INTERVAL_MS` (250); one ranked try per player, date and round (R4, R6.3).
- `CONFIRM_CONFIDENCE_MIN` (0.10) and `INFERENCE_INTERVAL_MS` (250) come from `packages/shared/contract` ([recognition-and-confirm](../recognition-and-confirm/requirements.md)); never redefine them. Valid means the submitted label is in the round theme's class list and its confidence is at least `CONFIRM_CONFIDENCE_MIN`; a missing label is invalid (R5).
- Tiers are fixed data: `TIER_METRES` Crumb 4, Pebble 8, Nugget 15, Crystal 28, Relic 45, Moonstone 70; `TIER_ROOM_BONUS` 0, 40, 80, 120, 160, 200. No tier is computed at runtime outside `tierForRank`, which only the pipeline and its tests call (R3.5).
- Layers by total depth (m): Sunny Lawn 0 to 10, Wormy Soil 10 to 40, Root Tangle 40 to 80, Junk Drawer 80 to 130, Clay Cellar 130 to 190, Bone Attic 190 to 250, Gem Pocket 250 to 310, Gold Vein 310 to 400, Candy Core 400 and up. A total on a boundary belongs to the deeper layer. The maximum total is 490 m. Compare with integers (R7).
- A fail round (a timeout with a null label, or a submitted off-theme label, or a confidence below `CONFIRM_CONFIDENCE_MIN`) has Outcome `timed_out` or `off_theme`, stores its label (null for a timeout), tier null and depth 0, and still counts toward the streak. No counter row is written anywhere; fail rates are a count query over the round rows (R6.9, R6.10).
- Yesterday's date is accepted only until 02:00 UTC today: `YESTERDAY_GRACE_END_UTC_HOUR = 2`; 01:59:59 accepted, 02:00:00 rejected (R6.2).
- Points: one `daily` ledger entry per round with depth above 0, equal to the depth in metres, `refKey` `<date>#<round>`; plus 50, reason `daily_streak`, `refKey` the date, once, when the day's first stored round makes the streak a positive multiple of 7; entries are written only through `earnPoints` (R10).
- No retention code and no cron route here: platform's `runRetention` clears strokes (R14.1). No limiter of our own: `limits.read` (120/min) and `limits.dailySubmit` (10/min) (R13.2).
- `daily_prompts` rows are never updated or deleted by this feature (R1.4, R1.5).
- Drawing limits and the stroke format belong to canvas-engine: import `drawingSchema`, never copy a limit.
- Credit line, exact text: `Quick, Draw! data CC BY 4.0` (R2.9; the frontend renders it, the contract package exports `CREDIT_LINE`).
- Share text, exact shape: `OddSketch Daily Dig #<day number> · <total> m · <strip>` with Crumb 🟫, Pebble ⬜, Nugget 🟨, Crystal 🟦, Relic 🟧, Moonstone 🟪, fail ⬛ (R11.1). No label, prompt or theme anywhere in the text or the card data (R11.3).
- Pure modules import no React, DOM or database code and touch no `window`, `document` or `localStorage` (R15.2).
- Server code (`server/`, `scripts/seed-daily-demo.ts`) imports only pure names from feature barrels (`~/features/points`, `~/features/canvas-engine`), never a hook or component the frontend plans add under `// UI exports`. Other features import this one only through `~/features/daily-dig`; ghost-rooms and the Room Durable Object import the prompt data from `packages/shared/contract` (after task 1).
- No Playwright and no `*.test.tsx`: the repo has no DOM test project. Unit tests are `*.test.ts`, database tests `*.db.test.ts`.
- Commands: one unit file `bun run test:unit <file>`; all unit `make test-unit`; one db file `bun run test --project=db <file>` (needs the dev Postgres from `compose.yaml` running, `make db-migrate`, `DATABASE_URL=postgresql://postgres:password@localhost:5432/OddSketch`).
- Commits: Conventional Commits, no AI trailers, explicit paths only (`git commit -m "..." -- <paths>`); never `git add -A`, `git add .` or `git commit -a`; on `index.lock` wait 10 s and retry. Local `main` only; the owner pushes.
- No new direct dependency.

## Review Focus

Each line has its test in the task named.

1. A date string that is not a real date (`2026-02-30`, `2026-12-01x`, empty) is not submittable and does not crash `promptForDate`; a date before `LAUNCH_DATE` still gives 7 themes (the index uses a positive modulo) (tasks 2, 3).
2. A round that ends with an empty drawing or no guess still submits, scores 0 m and keeps its null label, and still counts toward the streak (tasks 4, 14).
3. Double tap, retry after a dropped response, and two concurrent submits of one round give one row and one ledger entry (task 14).
4. A submit at 01:59:59 and 02:00:00 UTC for yesterday, and for two days ago or tomorrow (tasks 2, 14, 16).
5. A total of exactly 10, 40, 80, 130, 190, 250, 310 and 400 m lands in the deeper layer, and 490 m is the maximum (tasks 5, 5.1).
6. Streaks across month, year and leap-day ends; a 0 m round keeps the streak; the 7-day bonus is paid once per date even when two first rounds race (tasks 6, 14).
7. A pending entry with corrupted JSON, a wrong shape, or a date the server would refuse is removed, never thrown (task 11).
8. "What others drew" for a round the player has not submitted is `FORBIDDEN`, for a date after today `BAD_REQUEST`; the summary needs all 7 rounds (tasks 15, 16).
9. Every theme of the committed data has tiers that equal the rule, a Crumb at rank 1 and a Moonstone at the last rank (tasks 1, 1.1).
10. The share text, the card data and every read leak no label, theme id or prompt except where the player's own result needs it (tasks 7.1, 7.2, 15).

## Tasks

- [ ] 1. Prompt data module
  - Files: create `packages/shared/contract/prompt-tiers.ts`, `packages/shared/contract/prompt-tiers.test.ts`, `packages/shared/contract/fixtures/class-names.ts` (only if `~/features/doodle-recognition` does not export the 345 DoodleNet names yet, O5); `packages/shared/contract/prompt-data.ts` is written by task 1.1 and committed with it (see the order in "Depends on other plans"); modify the contract package's index to re-export both modules
  - Consumes: `.kiro/specs/daily-dig/prompt-themes.md` sections 0 to 3 (the rules); `scheduleViolations` from `scripts/prompt-tiers/check-orders.ts` and `prompt-data.ts` (both task 1.1; the data tests of step 1 fail until 1.1 has run)
  - Produces: `type Mood = "spooky" | "cosy" | "silly" | "trivia"`; `type Difficulty = "easy" | "medium" | "hard"`; `type Tier = 1 | 2 | 3 | 4 | 5 | 6`; `interface ThemeClass { label: string; tier: Tier }`; `interface Theme { id: string; mood: Mood; prompt: string; difficulty: Difficulty; use: "D" | "DG"; classes: readonly ThemeClass[] }` (classes in rank order); `TIER_METRES` (`{1: 4, 2: 8, 3: 15, 4: 28, 5: 45, 6: 70}`); `TIER_ROOM_BONUS` (`{1: 0, 2: 40, 3: 80, 4: 120, 5: 160, 6: 200}`); `tierForRank(rank: number, classCount: number): Tier` (integer rule of `prompt-themes.md` section 3, throws `RangeError` for a rank outside 1 to `classCount` or a count under 5); `tierOf(themeId: string, label: string): Tier | null` (null for an unknown theme or a label outside the theme); `themeById(id: string): Theme | undefined`; `roomEligible(theme: Theme, playerCount: number): boolean`; `EXCLUDED_CLASSES: readonly string[]` (the 17 of section 0); `CREDIT_LINE = "Quick, Draw! data CC BY 4.0"`; and, re-exported from `prompt-data.ts`, `THEMES: readonly Theme[]`, `DAILY_THEME_ORDER`, `SPOOKY_THEME_ORDER`, `WILDCARD_THEME_IDS: readonly string[]`. The module reads no database, no clock and no file at runtime (R2.3).
  - Step 1: write the failing tests in `prompt-tiers.test.ts` (the class-name list is `CLASS_NAMES` from the fixture or from doodle-recognition; if the `unit` project does not include `packages/**/*.test.ts`, add the glob to `vitest.config.ts` in this task):

    ```ts
    it("TIER_METRES and TIER_ROOM_BONUS have the six values of the spec", () => { expect(TIER_METRES).toEqual({ 1: 4, 2: 8, 3: 15, 4: 28, 5: 45, 6: 70 }); expect(TIER_ROOM_BONUS).toEqual({ 1: 0, 2: 40, 3: 80, 4: 120, 5: 160, 6: 200 }); });
    it.each([
      [5, [1, 2, 3, 4, 6]],
      [8, [1, 1, 2, 3, 3, 4, 5, 6]],
      [12, [1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6]],
    ])("tierForRank over %i classes gives %j", (n, tiers) => { expect(Array.from({ length: n }, (_, i) => tierForRank(i + 1, n))).toEqual(tiers); });
    it("tierForRank throws on rank 0, rank above the count and a count under 5", () => {});
    it("every theme id is unique, and every theme has 5 to 12 distinct, non-excluded classes that the model knows", () => { /* per theme: length in [5,12]; no duplicate label; none in EXCLUDED_CLASSES; each in CLASS_NAMES */ });
    it("the exclude list has 17 classes", () => { expect(EXCLUDED_CLASSES).toHaveLength(17); });
    it("every class has a tier that equals tierForRank of its position (invariant)", () => {});
    it("every theme has at least one Crumb and one Moonstone, rank 1 is a Crumb, the last rank is a Moonstone, and tier never falls as rank rises", () => {});
    it("the same class may carry different tiers in two themes", () => { /* find one label in two themes with different tiers, or assert tierOf is keyed by theme */ });
    it("tierOf returns the stored tier, and null for a label outside the theme or an unknown theme", () => {});
    it("DAILY_THEME_ORDER holds only known, normal (not spooky, not wildcard) themes, is distinct and has at least 35 entries", () => {});
    it("SPOOKY_THEME_ORDER holds at least 7 known spooky themes and WILDCARD_THEME_IDS is exactly bdy-limbs, shp-shapes, shp-wiggle and veh-jam, none of them in DAILY_THEME_ORDER", () => {});
    it("scheduleViolations returns nothing for DAILY_THEME_ORDER and for SPOOKY_THEME_ORDER over a full cycle", () => {});
    it("roomEligible refuses fewer than 8 classes for 3 or more players only", () => {
      const base = THEMES.find((t) => t.classes.length >= 8)!;
      const small = { ...base, classes: base.classes.slice(0, 7) };
      expect(roomEligible(small, 2)).toBe(true);
      expect(roomEligible(small, 3)).toBe(false);
      expect(roomEligible(base, 3)).toBe(true);
    });
    it("the module imports no database, clock or file API", () => { /* read the source with node:fs: no 'node:fs', 'drizzle-orm', 'Date.now', 'new Date(' */ });
    ```

  - Step 2: run `bun run test:unit packages/shared/contract/prompt-tiers.test.ts`; expected FAIL, module `./prompt-tiers` not found
  - Step 3: write `prompt-tiers.ts` (types, constants, `tierForRank`, accessors over `prompt-data.ts`). Data failures here mean the pipeline output is wrong; fix the pipeline inputs and rebuild with task 1.1, never the test or the spec.
  - Step 4: run the same command; expected PASS; then `make typecheck`; expected exit 0
  - Step 5: commit `feat(contract): fixed prompt data, tiers and room eligibility` with the paths in Files except `prompt-data.ts`, which task 1.1 already committed
  - _Requirements: 2.1, 2.2, 2.3, 2.5, 2.8, 3.1, 3.2, 3.3, 3.8_

- [ ] 1.1 Offline tier pipeline
  - Files: create `scripts/prompt-tiers/frequency.py`, `scripts/prompt-tiers/rank-prompt.ts`, `scripts/prompt-tiers/review.ts`, `scripts/prompt-tiers/recognised-rates.ts`, `scripts/prompt-tiers/filter.ts`, `scripts/prompt-tiers/check-orders.ts`, `scripts/prompt-tiers/build.ts`, `scripts/prompt-tiers/index.ts`, `scripts/prompt-tiers/pipeline.test.ts`, `scripts/prompt-tiers/data/themes.json` (the themes of `prompt-themes.md` section 1: id, mood, prompt, difficulty, use, class labels, the 17 excluded classes), and the committed stage outputs `scripts/prompt-tiers/data/frequency.json`, `llm-ranking.json`, `review.json`, `recognised-rates.json`
  - Consumes: `.kiro/specs/daily-dig/prompt-themes.md` sections 0 to 4 (the data source and the rules; transcribe, do not reinterpret); `tierForRank`, `Tier` and the types of task 1 (its steps 1 to 3)
  - Produces: the pipeline of `prompt-themes.md` section 4, run once by the team and never by the app, the Worker or the tests (R3.3 to R3.6). Stage a: `frequency.py` reads the class labels and writes `data/frequency.json` (a commonness score per class from the `wordfreq` word list; the script is run by hand with `pip install wordfreq`, which is not a repo dependency). Stage b: `rankPrompt(theme, frequency): string` builds one prompt per theme and `parseRanking(theme, text): string[]` turns the pasted model answer into a ranking, throwing when it is not a permutation of the theme's classes; the answers are committed in `data/llm-ranking.json` with the model name. Stage c: `applyReview(ranking, swaps): string[]` applies the team's neighbour swaps from `data/review.json` and nothing else. Stage d: `recognisedRates` streams the QuickDraw `recognized` flag of a fixed sample per class (`RECOGNISED_SAMPLE_SIZE`, a named constant) into `data/recognised-rates.json`; `filterClasses(ranking, rates, min)` drops classes below `CLASS_MIN_RECOGNISED_RATE` (0.8). Stage e: `build.ts` ranks (language-model rank, ties by frequency, then review), filters, assigns tiers with `tierForRank`, builds `DAILY_THEME_ORDER`, `SPOOKY_THEME_ORDER` and `WILDCARD_THEME_IDS`, checks them with `scheduleViolations(themes, order): string[]` from `check-orders.ts` over every date of one full cycle (distinct 7 themes per date, no adjacent rounds of the same mood, at most 3 hard themes per date, a theme returns no sooner than `floor(N / 7)` days after its last use), writes `packages/shared/contract/prompt-data.ts` with a header comment recording the model name, the date, the sample size and the `wordfreq` version, and prints the report (classes dropped with their rate, themes under 5 classes, the count of normal daily themes). `index.ts` is the CLI: `bun scripts/prompt-tiers/index.ts build`; it exits 1 when a theme has fewer than 5 classes after the filter, or the normal daily themes number fewer than 35 (O3).
  - Step 1: write the failing tests in `pipeline.test.ts` (run under the `unit` project; add `scripts/prompt-tiers/**/*.test.ts` to its include list in `vitest.config.ts` if it is missing):

    ```ts
    it("parseRanking accepts a permutation of the theme's classes and rejects a missing, extra or repeated class", () => {});
    it("rankPrompt names the theme prompt and lists every class once", () => {});
    it("applyReview swaps only the listed neighbours and leaves the rest in order", () => {});
    it("a class with frequency 9 and the same language-model rank as one with frequency 3 ranks first", () => {});
    it("filterClasses drops a class at 0.79 and keeps one at exactly 0.8", () => {});
    it("tiers after the filter are assigned over the classes that stay (a 12-class theme that loses 4 gets the 8-class pattern)", () => {});
    it("build exits non-zero when a theme is left with 4 classes or fewer than 35 normal daily themes remain", () => {});
    it("scheduleViolations reports two adjacent rounds of one mood, a fourth hard theme in a date, and a theme returning too soon", () => {});
    it("the built orders pass scheduleViolations for every date of one full cycle", () => {});
    it("build is deterministic: two runs on the same inputs write byte-identical output", () => {});
    it("the report lists dropped classes with their rate, themes under 5 classes and the normal daily theme count", () => {});
    it("the output header comment records the model name, the date, the sample size and the wordfreq version", () => {});
    ```

  - Step 2: run `bun run test:unit scripts/prompt-tiers/pipeline.test.ts`; expected FAIL, modules not found
  - Step 3: implement the stages as pure functions over the committed JSON inputs (no network in `build.ts`). The order builder is a seeded, deterministic search (a small `mulberry32` generator) that places themes so `scheduleViolations` returns nothing for the first full cycle.
  - Step 4: run the same command; expected PASS. Then run the manual stages once: stage a (`python3 scripts/prompt-tiers/frequency.py`), stage b (send each `rankPrompt` text to the team's language model and paste the answers into `llm-ranking.json`), stage c (team review into `review.json`), stage d (`bun scripts/prompt-tiers/recognised-rates.ts`), then `bun scripts/prompt-tiers/index.ts build`. Record the report in the commit body. If the build exits 1 on the 35-theme floor, lower `CLASS_MIN_RECOGNISED_RATE` to 0.7 and rerun (O3).
  - Step 5: commit `feat(daily-dig): offline tier pipeline and committed prompt data` with the paths in Files, including `packages/shared/contract/prompt-data.ts`
  - _Requirements: 3.3, 3.4, 3.5, 3.6, 2.5_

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
  - _Requirements: 1.1, 1.6, 6.2, 8.1, 13.5_

- [ ] 3. Prompt schedule
  - Files: modify `src/features/daily-dig/schedule.ts`, `src/features/daily-dig/schedule.test.ts`
  - Consumes: `THEMES`, `DAILY_THEME_ORDER`, `SPOOKY_THEME_ORDER`, `WILDCARD_THEME_IDS`, `themeById` from `packages/shared/contract` (task 1); `dayNumber`, `isValidDateString` (task 2)
  - Produces: `interface ScheduledDay { themeIds: string[]; challenge: boolean }` (7 ids in round order); `promptForDate(date: string, launch?: string): ScheduledDay` (throws `RangeError` on an invalid date string). Rule (R2.4 to R2.7): with `d = dayNumber(date, launch) - 1` and `N` the length of the list in use, round `i` (0 to 6) is `order[(((7 * d + i) % N) + N) % N]`; the list is `SPOOKY_THEME_ORDER` on 25 to 31 October (UTC) and `DAILY_THEME_ORDER` otherwise; on the third Thursday of a month (UTC weekday 4, day of month 15 to 21) outside the spooky week, round 7 is `WILDCARD_THEME_IDS[(month - 1) % 4]` and `challenge` is true. The function reads no database and no clock.
  - Step 1: write the failing tests (launch passed explicitly as `"2026-12-04"`):

    ```ts
    it("launch day uses the first 7 entries of DAILY_THEME_ORDER in order", () => { expect(promptForDate("2026-12-04", "2026-12-04").themeIds).toEqual(DAILY_THEME_ORDER.slice(0, 7)); });
    it("the next day continues the list: round i is order[(7 * d + i) mod N]", () => { expect(promptForDate("2026-12-05", "2026-12-04").themeIds).toEqual(Array.from({ length: 7 }, (_, i) => DAILY_THEME_ORDER[(7 + i) % DAILY_THEME_ORDER.length])); });
    it("the list wraps: the date N days after launch returns to the first 7 entries when 7 * N is a multiple of N", () => {});
    it("dates before launch still give 7 themes (positive modulo)", () => { expect(promptForDate("2026-12-03", "2026-12-04").themeIds).toHaveLength(7); });
    it("the 7 themes of every date of one full cycle are distinct and known", () => {});
    it("25 to 31 October take SPOOKY_THEME_ORDER by the same index rule, any year", () => { expect(promptForDate("2027-10-25", "2026-12-04").themeIds.every((id) => SPOOKY_THEME_ORDER.includes(id))).toBe(true); expect(promptForDate("2027-10-24", "2026-12-04").themeIds.some((id) => id.startsWith("spk-"))).toBe(false); });
    it("the third Thursday is a challenge: round 7 is the month's wildcard and rounds 1 to 6 follow the list", () => { /* 2026-12-17: WILDCARD_THEME_IDS[11 % 4] = 'veh-jam' at index 6, challenge true; 2026-12-10 and 2026-12-24 are not challenges */ });
    it("the same date gives the same result twice", () => { /* toEqual */ });
    it("throws on an invalid date", () => { expect(() => promptForDate("2026-02-30")).toThrow(RangeError); });
    ```

  - Step 2: run `bun run test:unit src/features/daily-dig/schedule.test.ts`; expected FAIL, `promptForDate` not exported
  - Step 3: implement. Third Thursday: UTC weekday 4 and day of month 15 to 21. Wildcard id is `WILDCARD_THEME_IDS[(month - 1) % 4]` with `month` 1 to 12. Spooky dates are the 25th to the 31st of month 10.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): deterministic 7-theme schedule`
  - _Requirements: 1.2, 2.4, 2.5, 2.6, 2.7, 2.11_

- [ ] 3.1 Property test: Property 2, the schedule is deterministic, fair and sparse in wildcards
  - For any date from 2026-01-01 to 2035-12-31 (generate a day offset with `fc.integer`), `promptForDate(date)` twice gives equal results; its 7 ids are distinct, known and in `DAILY_THEME_ORDER`, `SPOOKY_THEME_ORDER` or (round 7 only) `WILDCARD_THEME_IDS`; no two adjacent rounds share a mood and at most 3 themes are hard; outside the spooky week and a challenge, round `i` equals `DAILY_THEME_ORDER[(7 * d + i) mod N]`; for any date on 25 to 31 October every id is a spooky theme; for any run of consecutive dates inside one calendar month, at most one has `challenge = true`, and every challenge date is a third Thursday. Property test in `src/features/daily-dig/schedule.property.test.ts`; run `bun run test:unit src/features/daily-dig/schedule.property.test.ts`; commit `test(daily-dig): schedule properties`
  - _Validates: 1.2, 2.4, 2.5, 2.6, 2.7, 2.11_

- [ ] 4. Validity, outcome and the top-1 answer
  - Files: create `src/features/daily-dig/validity.ts`, `src/features/daily-dig/validity.test.ts`
  - Consumes: nothing
  - Produces: `isValidAnswer(answer: { label: string | null; confidence: number }, classes: readonly string[]): boolean`; `answerFromGuesses(guesses: readonly { label: string; confidence: number }[] | null | undefined): { label: string | null; confidence: number }` (top-1 of the given order, since the contract returns best first; `{ label: null, confidence: 0 }` for an empty list, null or undefined). The threshold is `CONFIRM_CONFIDENCE_MIN` from the contract package. A fail round is exactly a round for which `isValidAnswer` is false (R5.2, R5.5); nothing else reads the client. Also produced: `type Outcome = "confirmed" | "timed_out" | "off_theme"`; `outcomeOf(answer, classes): Outcome` (null label `timed_out`, valid `confirmed`, anything else `off_theme`); `canSubmit(guess: { label: string; confidence: number } | null): boolean` (false for null and below `CONFIRM_CONFIDENCE_MIN`, true at the threshold).
  - Step 1: write the failing tests:

    ```ts
    const classes = ["cat", "dog"];
    it("valid at exactly the threshold", () => { expect(isValidAnswer({ label: "cat", confidence: CONFIRM_CONFIDENCE_MIN }, classes)).toBe(true); });
    it("invalid just under the threshold", () => { expect(isValidAnswer({ label: "cat", confidence: CONFIRM_CONFIDENCE_MIN - 0.001 }, classes)).toBe(false); });
    it("invalid when the label is outside the class list", () => { expect(isValidAnswer({ label: "pig", confidence: 0.99 }, classes)).toBe(false); });
    it("a missing label is invalid", () => { expect(isValidAnswer({ label: null, confidence: 0.99 }, classes)).toBe(false); });
    it("label match is exact, not case-folded", () => { expect(isValidAnswer({ label: "Cat", confidence: 0.9 }, classes)).toBe(false); });
    it("outcomeOf: null label is timed_out, in-list at the threshold is confirmed, out-of-list is off_theme", () => { expect(outcomeOf({ label: null, confidence: 0 }, classes)).toBe("timed_out"); expect(outcomeOf({ label: "cat", confidence: CONFIRM_CONFIDENCE_MIN }, classes)).toBe("confirmed"); expect(outcomeOf({ label: "pig", confidence: 0.99 }, classes)).toBe("off_theme"); });
    it("canSubmit is false for null and just under the threshold, true at it", () => { expect(canSubmit(null)).toBe(false); expect(canSubmit({ label: "cat", confidence: CONFIRM_CONFIDENCE_MIN - 0.001 })).toBe(false); expect(canSubmit({ label: "cat", confidence: CONFIRM_CONFIDENCE_MIN })).toBe(true); });
    it("answerFromGuesses takes the first guess", () => { expect(answerFromGuesses([{ label: "cat", confidence: 0.7 }, { label: "dog", confidence: 0.2 }])).toEqual({ label: "cat", confidence: 0.7 }); });
    it.each([[[]], [null], [undefined]])("answerFromGuesses(%j) is the empty answer", (g) => { expect(answerFromGuesses(g)).toEqual({ label: null, confidence: 0 }); });
    ```

  - Step 2: run `bun run test:unit src/features/daily-dig/validity.test.ts`; expected FAIL
  - Step 3: implement both functions (one line each).
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): answer validity, outcome and top-1 answer`
  - _Requirements: 4.8, 4.9, 4.12, 5.1, 5.2, 5.5_

- [ ] 5. Tier, depth and layer
  - Files: create `src/features/daily-dig/layers.ts`, `src/features/daily-dig/layers.test.ts`
  - Consumes: `TIER_METRES`, `Tier` from `packages/shared/contract` (task 1)
  - Produces: `type LayerId = "sunny-lawn" | "wormy-soil" | "root-tangle" | "junk-drawer" | "clay-cellar" | "bone-attic" | "gem-pocket" | "gold-vein" | "candy-core"`; `LAYERS: readonly { id: LayerId; name: string; fromMetres: number }[]` (nine rows in depth order, names `Sunny Lawn`, `Wormy Soil`, `Root Tangle`, `Junk Drawer`, `Clay Cellar`, `Bone Attic`, `Gem Pocket`, `Gold Vein`, `Candy Core`, `fromMetres` 0, 10, 40, 80, 130, 190, 250, 310, 400); `MAX_TOTAL_DEPTH = 490`; `roundDepth(tier: Tier | null): number` (`TIER_METRES[tier]`, 0 for null); `totalDepth(depths: readonly number[]): number` (the sum; throws `RangeError` for more than 7 depths or a negative depth); `layerOf(totalMetres: number): LayerId` (the last layer whose `fromMetres` is at most the total, so a boundary total is the deeper layer; throws `RangeError` for a negative or non-integer total). The layer is derived and never stored as the only record of a total (R7.7).
  - Step 1: write the failing tests:

    ```ts
    it.each([[0, "sunny-lawn"], [9, "sunny-lawn"], [10, "wormy-soil"], [39, "wormy-soil"], [40, "root-tangle"], [79, "root-tangle"], [80, "junk-drawer"], [129, "junk-drawer"], [130, "clay-cellar"], [189, "clay-cellar"], [190, "bone-attic"], [249, "bone-attic"], [250, "gem-pocket"], [309, "gem-pocket"], [310, "gold-vein"], [399, "gold-vein"], [400, "candy-core"], [490, "candy-core"]])("layerOf(%i) is %s", (m, id) => { expect(layerOf(m)).toBe(id); });
    it("LAYERS has nine rows in order with the spec names", () => { expect(LAYERS.map((l) => l.name)).toEqual(["Sunny Lawn", "Wormy Soil", "Root Tangle", "Junk Drawer", "Clay Cellar", "Bone Attic", "Gem Pocket", "Gold Vein", "Candy Core"]); });
    it.each([[1, 4], [2, 8], [3, 15], [4, 28], [5, 45], [6, 70], [null, 0]])("roundDepth(%s) is %i", (t, m) => { expect(roundDepth(t as Tier | null)).toBe(m); });
    it("seven Moonstones total 490 m, the maximum, and land in Candy Core", () => { expect(totalDepth(Array(7).fill(70))).toBe(MAX_TOTAL_DEPTH); expect(layerOf(490)).toBe("candy-core"); });
    it("seven fail rounds total 0 m in Sunny Lawn", () => { expect(layerOf(totalDepth(Array(7).fill(0)))).toBe("sunny-lawn"); });
    it.each([-1, 1.5, Number.NaN])("layerOf(%d) throws", (m) => { expect(() => layerOf(m)).toThrow(RangeError); });
    it("totalDepth throws on 8 depths and on a negative depth", () => {});
    ```

  - Step 2: run `bun run test:unit src/features/daily-dig/layers.test.ts`; expected FAIL
  - Step 3: implement with integer comparisons only. Delete `src/features/daily-dig/rarity.ts` and `rarity.test.ts` and `rarity.property.test.ts` if they exist: no function turns a share into a depth any more.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): tier depth, nine layers and totals` with the new and deleted paths
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.7_

- [ ] 5.1 Property test: Property 1, depth follows the fixed tier, adds up and maps to one layer
  - For any tiers `t1 <= t2` in 1 to 6, `roundDepth(t1) <= roundDepth(t2)`; for any list of up to 7 values that are a tier or null, `totalDepth(list.map(roundDepth))` equals the sum of the round depths and is at most 490; for any integer total from 0 to 490, `layerOf(total)` is the layer whose `fromMetres` is at most the total and whose next layer starts above it (compare with a naive reference), and a total equal to a boundary gives the deeper layer. Property test in `src/features/daily-dig/layers.property.test.ts`; run `bun run test:unit src/features/daily-dig/layers.property.test.ts`; commit `test(daily-dig): depth and layer properties`
  - _Validates: 7.1, 7.2, 7.3, 7.4, 7.6_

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
  - _Requirements: 9.1, 9.2, 9.3, 10.2_

- [x] 6.1 Property test: Property 3, the streak is the run ending today or yesterday
  - For any set of distinct dates (offsets from 2026-12-01, `fc.uniqueArray`) and any `today`, `currentStreak` equals the length of the run computed by a naive reference (count back from today or yesterday while the date is in the set), is 0 when neither is in the set, never decreases when a date `<= today` is added, and is the same for a shuffled input. In `src/features/daily-dig/streak.property.test.ts`; run `bun run test:unit src/features/daily-dig/streak.property.test.ts`; commit `test(daily-dig): streak properties`
  - _Validates: 9.1, 9.2, 9.3_

- [ ] 7. Share text
  - Files: create `src/features/daily-dig/share.ts`, `src/features/daily-dig/share.test.ts`
  - Consumes: `Tier` from `packages/shared/contract` (task 1)
  - Produces: `SHARE_URL = "oddsketch.app"` (placeholder until the deploy URL is known; one line); `type ShareRound = { tier: Tier | null; metres: number }`; `TIER_SQUARE: Readonly<Record<Tier, string>>` (Crumb 🟫, Pebble ⬜, Nugget 🟨, Crystal 🟦, Relic 🟧, Moonstone 🟪); `FAIL_SQUARE = "⬛"`; `buildShareText(r: { dayNumber: number; rounds: readonly ShareRound[] }): string` returning one line `OddSketch Daily Dig #<day number> · <total> m · <strip>`, where `total` is the sum of the round metres and the strip has one square per round in round order. The function takes no label, prompt or theme, so none can appear.
  - Step 1: write the failing tests:

    ```ts
    const r = (tier: Tier | null) => ({ tier, metres: tier ? TIER_METRES[tier] : 0 });
    it("a mixed run", () => { expect(buildShareText({ dayNumber: 14, rounds: [1, 1, 2, 4, 3, 1, 2].map((t) => r(t as Tier)) })).toBe("OddSketch Daily Dig #14 · 71 m · 🟫🟫⬜🟦🟨🟫⬜"); });
    it("every tier has its square, Relic 🟧 and Moonstone 🟪", () => { expect(buildShareText({ dayNumber: 1, rounds: [1, 2, 3, 4, 5, 6, 6].map((t) => r(t as Tier)) })).toBe("OddSketch Daily Dig #1 · 240 m · 🟫⬜🟨🟦🟧🟪🟪"); });
    it("seven fail rounds are a valid card of 0 m", () => { expect(buildShareText({ dayNumber: 3, rounds: Array(7).fill(r(null)) })).toBe("OddSketch Daily Dig #3 · 0 m · ⬛⬛⬛⬛⬛⬛⬛"); });
    it("a fail round between valid ones keeps its place in the strip", () => { /* [1, null, 6] gives 🟫⬛🟪 */ });
    it("a run that carries a label never leaks it", () => { const rounds = [{ ...r(1), label: "cat", themeId: "ani-pets", prompt: "Furry friends" }]; const text = buildShareText({ dayNumber: 5, rounds } as never); expect(text).not.toContain("cat"); expect(text).not.toContain("ani-pets"); expect(text).not.toContain("Furry"); });
    ```

  - Step 2: run `bun run test:unit src/features/daily-dig/share.test.ts`; expected FAIL
  - Step 3: implement with a map keyed by `Tier`; derive the total from the rounds.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): spoiler-free share text`
  - _Requirements: 11.1, 11.3, 11.7_

- [ ] 7.1 Property test: Property 4, the share text and card have a fixed shape and take no answer text
  - For any day number 1 to 10000 and any 7 rounds of a tier or null: `buildShareText` matches `^OddSketch Daily Dig #<n> · <total> m · <strip>$`, `<total>` equals the sum of the round metres, and the strip is made only of the seven squares and has exactly 7 of them in round order, one per round by its tier. For the same input `buildShareCard` (task 7.2) returns an object whose JSON holds no string other than the title, date, layer name, the "Reached" line, the footer link and the optional account name. In `src/features/daily-dig/share.property.test.ts`; run `bun run test:unit src/features/daily-dig/share.property.test.ts`; commit `test(daily-dig): share properties`
  - _Validates: 11.1, 11.2, 11.3_

- [ ] 7.2 Share card data
  - Files: modify `src/features/daily-dig/share.ts`, `src/features/daily-dig/share.test.ts`
  - Consumes: `layerOf`, `LAYERS` (task 5), `ShareRound` (task 7)
  - Produces: `interface ShareCard { variant: "light" | "dark"; title: string; date: string; rounds: readonly { tier: Tier | null; metres: number; depthMetres: number }[]; totalMetres: number; layerName: string; reached: string; url: string; accountName?: string }`; `buildShareCard(r: { dayNumber: number; date: string; rounds: readonly ShareRound[]; variant: "light" | "dark"; url?: string; accountName?: string }): ShareCard`. `title` is `OddSketch Daily Dig #<n>`, `reached` is `Reached <layer name>` for the layer of the total, `depthMetres` is the cumulative depth after the round (a fail round keeps the previous depth), `url` defaults to `SHARE_URL`, and `accountName` is present only when passed (R11.4). The 1080×1350 painting is the frontend's (`tasks-frontend.md` F8); this function is pure data so the no-label rule is testable in Node.
  - Step 1: write the failing tests:

    ```ts
    it("title, date, reached line and url for a Gold Vein run", () => { /* rounds totalling 320 m: reached 'Reached Gold Vein', title 'OddSketch Daily Dig #14', url SHARE_URL */ });
    it("depthMetres is cumulative and a fail round keeps the previous depth", () => { /* [4, 0, 8] gives 4, 4, 12 */ });
    it("a total of 0 m reaches Sunny Lawn", () => {});
    it("accountName is absent unless passed, and present when passed", () => { expect("accountName" in buildShareCard(base)).toBe(false); expect(buildShareCard({ ...base, accountName: "Dana" }).accountName).toBe("Dana"); });
    it("variant is copied through", () => {});
    it("a run that carries a label, theme id or prompt never leaks it into the card", () => { /* JSON.stringify(card) has none of the strings */ });
    ```

  - Step 2: run `bun run test:unit src/features/daily-dig/share.test.ts`; expected FAIL
  - Step 3: implement over `layerOf` and `LAYERS`; copy only the named fields so unknown input fields are dropped.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): share card data`
  - _Requirements: 11.2, 11.3, 11.4, 11.5, 11.7, 11.8_

- [ ] 8. Round reducer
  - Files: create `src/features/daily-dig/round.ts`, `src/features/daily-dig/round.test.ts`
  - Consumes: nothing; results are typed `unknown` so this task stays independent of the schemas (task 10); the frontend narrows them to `Result`
  - Produces: `COUNTDOWN_MS = 3000`, `ROUND_MS = 20000`, `GUESS_INTERVAL_MS = 250`; `type RoundState = { phase: "loading" | "ready" | "countdown" | "drawing" | "submitting" | "dig" | "others" | "summary" | "model-error" | "offline" | "rejected"; round: number; practice: boolean; startPressed: boolean; startedAtMs: number | null; drawStartMs: number | null; results: readonly unknown[]; message: string | null }`; `type RoundEvent = { type: "MODEL_READY"; nowMs: number } | { type: "MODEL_FAILED" } | { type: "RETRY" } | { type: "START"; nowMs: number } | { type: "TICK"; nowMs: number } | { type: "SUBMIT"; guess: { label: string; confidence: number } } | { type: "SUBMIT_OK"; result: unknown | null } | { type: "DIG_DONE" } | { type: "NEXT" } | { type: "SUBMIT_OFFLINE" } | { type: "SUBMIT_REJECTED"; message: string } | { type: "ONLINE" } | { type: "PRACTICE" } | { type: "RECOVERED"; result: unknown }`; `initialRound(opts?: { practice?: boolean; nextRound?: number; results?: readonly unknown[] }): RoundState` (phase `loading`, `round` defaults to 1; `nextRound` resumes after a reload, R1.7; `nextRound` 8 starts in `summary`, R1.8); `roundReducer(state: RoundState, event: RoundEvent): RoundState`, pure, never mutates; `roundClock(state: RoundState, nowMs: number): { countdownStep: 3 | 2 | 1 | null; secondsLeft: number }`. The transition table is design "Round reducer".
  - Step 1: write the failing tests, one per row of the design's table plus the extensions:

    ```ts
    it("loading to ready on MODEL_READY", () => {});
    it("START while loading is remembered, then MODEL_READY goes straight to countdown", () => {});
    it("MODEL_FAILED goes to model-error, RETRY back to loading, and the round stays unused (no result added)", () => {});
    it("START in ready records startedAtMs and enters countdown", () => {});
    it("TICK stays in countdown at startedAtMs + 2999 and moves to drawing at +3000 with drawStartMs = startedAtMs + 3000", () => {});
    it("TICK stays in drawing at drawStartMs + 19999 and moves to submitting with a null label at +20000", () => {});
    it("a late TICK (30 s after start, throttled tab) from countdown goes to drawing, then the next TICK ends the round", () => {});
    it("SUBMIT in drawing goes to submitting with the button's label and confidence; in other phases it changes nothing", () => {});
    it("SUBMIT below CONFIRM_CONFIDENCE_MIN changes nothing, and a second SUBMIT is ignored", () => {});
    it("SUBMIT_OK appends the result and goes to dig; in practice mode a null result goes straight to others", () => {});
    it("DIG_DONE goes from dig to others", () => {});
    it("NEXT from others after round 3 goes to ready with round 4, clearing startedAtMs and drawStartMs", () => {});
    it("NEXT from others after round 7 goes to summary", () => {});
    it("SUBMIT_OFFLINE goes to offline; ONLINE goes back to submitting", () => {});
    it("SUBMIT_REJECTED goes to rejected with the message", () => {});
    it("PRACTICE from summary goes to ready with practice true, round 1 and no results", () => {});
    it("RECOVERED (a pending entry that finally succeeded at page load) goes to dig from any phase", () => {});
    it("initialRound with nextRound 4 starts at round 4 in loading; with nextRound 8 it starts in summary", () => {});
    it("events not listed for a phase return the same state object", () => { /* expect(next).toBe(state) */ });
    it("the reducer does not mutate its input", () => { /* Object.freeze(state) then call */ });
    it("roundClock: countdownStep 3, 2, 1 at startedAtMs + 0, 1000, 2000 and null from 3000", () => {});
    it("roundClock: secondsLeft is 20 at drawStartMs, 1 at drawStartMs + 19001, 0 at +20000 and never negative", () => {});
    it("roundClock: secondsLeft is 20 and countdownStep null when no round has started", () => {});
    ```

  - Step 2: run `bun run test:unit src/features/daily-dig/round.test.ts`; expected FAIL
  - Step 3: implement as a `switch` on `event.type` then `state.phase`; no clock reads (time arrives in events). `secondsLeft = ceil(max(0, ROUND_MS - (nowMs - drawStartMs)) / 1000)` while drawing, `ROUND_MS / 1000` before.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): seven-round reducer with an injected clock`
  - _Requirements: 1.7, 1.8, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.9, 4.11, 4.13, 4.14, 12.3, 12.5_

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
  - _Requirements: 12.1, 12.4, 12.5, 13.3_

- [ ] 10. Schemas
  - Files: create `src/features/daily-dig/schemas/daily.ts`, `src/features/daily-dig/schemas/daily.test.ts`
  - Consumes: `drawingSchema` from `~/features/canvas-engine` (canvas-engine task 13 barrel); `LayerId` (task 5); `Tier` from `packages/shared/contract`
  - Produces (zod schemas and `z.infer` types of the same names in PascalCase): `dateSchema` (`^\d{4}-\d{2}-\d{2}$` and a real date); `roundSchema` (integer 1 to 7); `labelSchema` (`^[A-Za-z0-9_-]+$`, 1 to 64 characters); `submitInputSchema` = `{ date, round, drawing: drawingSchema, label: labelSchema.nullable(), confidence: number 0 to 1 }` (no outcome field); `resultSchema` = `{ date, dayNumber, round, valid, outcome: "confirmed" | "timed_out" | "off_theme", label: string | null, tier: Tier | null, metres, totalMetres, layer: LayerId, streak, points: { depth, streakBonus } }`; `todaySchema` = `{ date, dayNumber, themes: { round, themeId, prompt, classes: string[] }[] (7), challenge, nextPromptAt: Date, rounds: Result[] }`; `distributionInputSchema` = `{ date, round }`; `distributionSchema` = `{ date, round, themeId, total, top: { label, count, percent }[] (at most 8), other: { count, percent } }`; `summaryInputSchema` = `{ date }`; `summarySchema` = `{ date, dayNumber, rounds: { round, drawing: Drawing | null, label: string | null, tier: Tier | null, metres }[] (7), totalMetres, layer: LayerId, streak, beatPercent: number | null }`; `historyInputSchema` = `{ limit?: int 1 to 100 }` (default 30 applied by the router); `historySchema` = `{ date, totalMetres, layer: LayerId, roundsPlayed }[]`; `failRatesInputSchema` = `{ from: date, to: date }` with `from <= to`; `failRatesSchema` = `{ themeId, rounds, failRounds, nullLabelRounds, classes: { label, rounds, confirmedRounds }[] }[]`; types `SubmitInput`, `Result`, `Today`, `Distribution`, `Summary`, `HistoryItem`, `ThemeFailRate`
  - Step 1: write the failing tests in `daily.test.ts`:

    ```ts
    const ok = { date: "2026-12-01", round: 3, drawing: [], label: "cat", confidence: 0.9 };
    it("accepts a valid submit input, with a null label and an empty drawing", () => { expect(submitInputSchema.safeParse(ok).success).toBe(true); expect(submitInputSchema.safeParse({ ...ok, label: null, confidence: 0 }).success).toBe(true); });
    it("has no outcome field: an unknown key is stripped or rejected, never kept", () => { expect("outcome" in (submitInputSchema.parse({ ...ok, outcome: "confirmed" }) as object)).toBe(false); });
    it.each([0, 8, 1.5, -1, Number.NaN])("rejects round %d", (round) => { expect(submitInputSchema.safeParse({ ...ok, round }).success).toBe(false); });
    it.each(["", "a b", "x".repeat(65), "naïve", "cat;drop"])("rejects label %j", (label) => { expect(submitInputSchema.safeParse({ ...ok, label }).success).toBe(false); });
    it.each([-0.01, 1.01, Number.NaN, Number.POSITIVE_INFINITY])("rejects confidence %s", (confidence) => {});
    it.each(["2026-12-1", "2026-02-30", "tomorrow", ""])("rejects date %j", (date) => {});
    it("rejects an oversized drawing through canvas-engine's schema (201 strokes)", () => {});
    it("distributionInputSchema needs a date and a round of 1 to 7", () => {});
    it("historyInputSchema accepts 1 and 100, rejects 0 and 101", () => {});
    it("failRatesInputSchema rejects from after to", () => {});
    it("resultSchema accepts every layer id and a null tier, and rejects an unknown layer or a tier of 7", () => {});
    it("todaySchema needs exactly 7 themes and carries no tier field in a theme", () => {});
    it("summarySchema needs exactly 7 rounds and allows a null drawing", () => {});
    ```

  - Step 2: run `bun run test:unit src/features/daily-dig/schemas/daily.test.ts`; expected FAIL
  - Step 3: implement. Reuse `drawingSchema` as-is; do not restate limits.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): zod schemas for the daily procedures`
  - _Requirements: 6.1, 6.7, 8.1, 8.2, 8.5, 8.6, 8.8_

- [ ] 11. Pending-submit storage over an injected store
  - Files: create `src/features/daily-dig/pending.ts`, `src/features/daily-dig/pending.test.ts`
  - Consumes: `isSubmittableDate` (task 2); `SubmitInput`, `submitInputSchema` (task 10)
  - Produces: `PENDING_KEY = "oddsketch.daily.pending"`; `interface KeyValueStore { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }` (structurally `Storage`); `savePending(store: KeyValueStore, entry: SubmitInput): boolean` (adds the entry, replacing one with the same date and round; false when the store throws, for example quota or private mode); `loadPending(store: KeyValueStore, now: Date): SubmitInput[]` (the unsent rounds sorted by date then round; removes any entry that does not parse, fails `submitInputSchema`, or whose date `isSubmittableDate(entry.date, now)` refuses); `removePending(store: KeyValueStore, entry: { date: string; round: number }): void` (one sent round); `clearPending(store: KeyValueStore): void`
  - Step 1: write the failing tests with a `Map`-backed stub store:

    ```ts
    it("save then load returns the entry", () => {});
    it("two rounds of one day load in round order, whatever the save order", () => {});
    it("saving the same date and round twice keeps one entry", () => {});
    it("removePending removes only that round", () => {});
    it("load of an empty store is an empty list", () => {});
    it("load removes an entry for a date the server would refuse (yesterday at 02:00:00 UTC) and keeps the others", () => {});
    it("load keeps yesterday's entry at 01:59:59 UTC", () => {});
    it("load removes corrupted JSON", () => { store.setItem(PENDING_KEY, "{not json"); expect(loadPending(store, now)).toEqual([]); expect(store.getItem(PENDING_KEY)).toBeNull(); });
    it("load drops a wrong-shape entry (label too long, confidence 2, round 8, no drawing) and keeps a good one beside it", () => {});
    it("clearPending removes the key", () => {});
    it("savePending returns false and does not throw when setItem throws", () => {});
    it("load does not throw when getItem throws", () => {});
    ```

  - Step 2: run `bun run test:unit src/features/daily-dig/pending.test.ts`; expected FAIL
  - Step 3: implement over `KeyValueStore` with `try/catch` around every store call and `submitInputSchema.safeParse` per entry. The `localStorage` binding lives inside `useDailyRound`, frontend task F2.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): pending submit storage over an injected store`
  - _Requirements: 12.1, 12.2_

- [ ] 12. Pure barrel and purity check
  - Files: create `src/features/daily-dig/index.ts`, `src/features/daily-dig/index.test.ts`, `src/features/daily-dig/purity.test.ts`
  - Consumes: every pure module (tasks 2 to 11) and `CREDIT_LINE` from `packages/shared/contract` (task 1)
  - Produces: `index.ts` re-exporting the public names of `schedule.ts`, `validity.ts`, `layers.ts`, `streak.ts`, `share.ts`, `round.ts`, `submit-outcome.ts`, `pending.ts` and `schemas/daily.ts` (all names listed in those tasks' Produces lines), plus `export { CREDIT_LINE } from "packages/shared/contract"`, and nothing from `server/`. The prompt data itself is imported from the contract package, not from this barrel. Its last line, when this task commits it, is the comment `// UI exports`; the frontend plan adds only lines under that comment, so no test may assert the file ends with it (assert the line exists and nothing above it re-exports from `components/`).
  - Step 1: write the failing tests. `index.test.ts`: `it("exports every name the frontend imports")` checking `toHaveProperty` for `promptForDate`, `isSubmittableDate`, `utcDate`, `nextPromptAt`, `dayNumber`, `isValidAnswer`, `answerFromGuesses`, `LAYERS`, `layerOf`, `roundDepth`, `totalDepth`, `MAX_TOTAL_DEPTH`, `currentStreak`, `buildShareText`, `buildShareCard`, `TIER_SQUARE`, `FAIL_SQUARE`, `roundReducer`, `initialRound`, `COUNTDOWN_MS`, `ROUND_MS`, `GUESS_INTERVAL_MS`, `classifySubmitError`, `retryDelayMs`, `planRetry`, `roundClock`, `savePending`, `loadPending`, `removePending`, `clearPending`, `PENDING_KEY`, `submitInputSchema`, `resultSchema`, `todaySchema`, `distributionSchema`, `summarySchema`, `historySchema`, `CREDIT_LINE`; and `it("does not export server code")` asserting no `submitDaily`, `ensurePrompt`, `themeFailRates` or `dailyRouter`. `purity.test.ts`: `it("pure modules import no React, DOM or database code")` reads `schedule.ts`, `validity.ts`, `layers.ts`, `streak.ts`, `share.ts`, `round.ts`, `submit-outcome.ts`, `pending.ts`, `schemas/daily.ts` with `node:fs` and asserts none matches `/from "(react|react-dom|next[^"]*|~\/server[^"]*|drizzle-orm[^"]*|postgres)"/` nor `/\b(window|document|localStorage|sessionStorage)\b/`.
  - Step 2: run `bun run test:unit src/features/daily-dig/index.test.ts src/features/daily-dig/purity.test.ts`; expected FAIL
  - Step 3: write `index.ts`.
  - Step 4: run the same command; expected PASS; then `make anti-slop`; expected exit 0
  - Step 5: commit `feat(daily-dig): public barrel for the pure modules`
  - _Requirements: 15.1, 15.2_

- [ ] 13. Prompt service
  - Files: create `src/features/daily-dig/server/service.ts`, `src/features/daily-dig/server/service.db.test.ts`
  - Consumes: `dailyPrompts` (platform task 4), `promptForDate` (task 3), `addDays`, `utcDate` (task 2)
  - Produces: `type Db = typeof db` from `~/server/db`; `type PromptRow = { date: string; themeIds: string[]; challenge: boolean }`; `ensurePrompt(db: Db | Tx, date: string): Promise<PromptRow>`: computes `promptForDate(date)`, inserts the row (`theme_ids` in round order, `challenge`) with do-nothing-on-conflict on `date`, then reads and returns the stored row. It reads no other table.
  - Step 1: write the failing db tests (helper `freshDate()` returns a random unused date between 2200-01-01 and 2999-12-31 so rows from other runs never collide):

    ```ts
    it("creates the row from the schedule: 7 theme ids in round order and the challenge flag", async () => {});
    it("two concurrent calls end with exactly one row and equal results", async () => { const [a, b] = await Promise.all([ensurePrompt(db, d), ensurePrompt(db, d)]); expect(a).toEqual(b); /* select count = 1 */ });
    it("an existing row wins over the schedule (a pre-inserted spooky row is returned unchanged)", async () => {});
    it("calling again after the prompt data changed returns the stored row", async () => { /* insert a row with theme ids ['x-1', ...], then ensurePrompt returns them */ });
    it("a third Thursday stores challenge true and a wildcard id at position 7", async () => {});
    ```

  - Step 2: run `bun run test --project=db src/features/daily-dig/server/service.db.test.ts`; expected FAIL
  - Step 3: implement with `insert(...).onConflictDoNothing()` then `select`.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): create each day's prompt row once`
  - _Requirements: 1.3, 1.4, 1.5, 2.10, 6.8_

- [ ] 14. Submit service
  - Files: modify `src/features/daily-dig/server/service.ts`, `src/features/daily-dig/server/service.db.test.ts`; create `src/features/daily-dig/server/index.ts` (re-exports `ensurePrompt` and `insertSubmission`; task 15.1 adds `themeFailRates`; no `server-only` import, so scripts run under Bun)
  - Consumes: `ensurePrompt` (task 13), `dailySubmissions`, `pointsLedger` (platform task 4), `earnPoints`, `Tx` (platform task 10), `isSubmittableDate`, `dayNumber`, `utcDate` (task 2), `isValidAnswer` (task 4), `roundDepth`, `totalDepth`, `layerOf` (task 5), `tierOf`, `themeById` from `packages/shared/contract` (task 1), `currentStreak`, `streakBonusFor`, `STREAK_BONUS` (task 6), `SubmitInput`, `Result` (task 10)
  - Produces: `submitDaily(db: Db, now: Date, playerId: string, input: SubmitInput): Promise<Result>`; `resultFromRow(tx: Tx | Db, now: Date, row: SubmissionRow): Promise<Result>` (also used by task 15); `insertSubmission(tx: Tx | Db, row: { playerId: string; date: string; round: number; label: string | null; confidence: number; valid: boolean; tier: Tier | null; depth: number; strokes: Drawing | null }): Promise<{ id: number } | null>` (null when the unique key (player, date, round) already existed; the one insert path shared with the seed script, task 17).
  - Behaviour: throws `TRPCError({ code: "BAD_REQUEST" })` when `isSubmittableDate(input.date, now)` is false. In one transaction: `ensurePrompt`; take the theme id at position `input.round` of the row's `theme_ids` and its class labels from `themeById`; `valid = isValidAnswer(input, classes)` (any client flag is ignored, R5.3); `tier = valid ? tierOf(themeId, input.label) : null` and `depth = roundDepth(tier)`; `insertSubmission`; if it returned null, read the stored row and return `resultFromRow` (R6.4, R6.5; no recomputation, no ledger write); else read the player's round dates (newest 400) and compute `streak = currentStreak(datesUpTo(input.date), input.date)`; `earnPoints` with `amount: depth`, reason `daily` and `refKey` `<date>#<round>` when `depth > 0`; `earnPoints` with `amount: STREAK_BONUS`, reason `daily_streak` and `refKey` the date when this is the player's first stored round of the date and `streakBonusFor(streak) > 0`; return the result with `totalMetres = totalDepth(stored depths of the date)` and `layer = layerOf(totalMetres)`. A fail round stores its label (null for a timeout or "none of these"), tier null, depth 0 and writes no ledger entry and no counter (R6.9, R6.10). `resultFromRow` rebuilds from storage: `valid`, `tier` and `depth` stored (never recomputed), `totalMetres` and `layer` from the stored rounds of the date, `streak` as of the row's date, `points` is `{ depth, streakBonus }`, where `depth` is the ledger amount for reason `daily` and the round's `refKey` (else 0) and `streakBonus` the ledger amount for reason `daily_streak` and the date (else 0), read from `pointsLedger` (read only).
  - Step 1: write the failing db tests (players inserted directly with `crypto.randomUUID()`; `now` is `${date}T12:00:00Z`; a helper reads the day's theme ids with `ensurePrompt` and picks a class and its tier from `themeById`):

    ```ts
    it("a valid round-1 answer stores its fixed tier and depth, pays that many points and returns total, layer and streak 1", async () => { /* a Nugget label: tier 3, metres 15, ledger +15 reason daily refKey 'date#1' */ });
    it("the same label in another round's theme with another tier pays that tier's metres", async () => {});
    it("a second round adds to the total and moves the layer when the total crosses 10 m", async () => {});
    it("seven Moonstone rounds total 490 m in candy-core", async () => {});
    it("a rare answer pays its depth into the ledger exactly once", async () => { /* balanceOf equals depth after two identical submits */ });
    it("a confidence of 0.09 stores tier null, depth 0, the label, no points, and counts toward the streak", async () => {});
    it("a label outside the round's theme is a fail round: label stored, tier null, depth 0", async () => {});
    it("an empty drawing with a null label (timeout) is a fail round with a null label that counts toward the streak", async () => { /* label null, confidence 0, drawing [] */ });
    it("a client-sent 'valid: true' field is ignored", async () => { /* pass an input with an extra valid flag cast as SubmitInput; valid is recomputed */ });
    it("a retry returns the stored result unchanged and writes nothing", async () => { /* second call with a different label returns the first result, row count 1, ledger count unchanged */ });
    it("two concurrent submits of one round give one row and one set of points", async () => { await Promise.all([submitDaily(...), submitDaily(...)]); /* rows 1; balance equals depth once */ });
    it("two rounds of one player submitted at once store both and pay each once", async () => {});
    it("a failure after the row is inserted leaves neither a row nor points", async () => { /* make earnPoints throw with vi.mock("~/features/points", ...) (the barrel the service imports) for this test; expect no daily_submissions row */ });
    it("yesterday is accepted at 01:59:59 UTC and rejected at 02:00:00 UTC", async () => { /* BAD_REQUEST; nothing stored on rejection */ });
    it("tomorrow and two days ago are BAD_REQUEST", async () => {});
    it("the first round of a 7th consecutive day adds 50 points reason daily_streak refKey that date, once, and a second round that day adds none", async () => { /* insert 6 earlier days directly via insertSubmission, then submit round 1 and round 2 of day 7 */ });
    it("a submit for yesterday inside the grace window creates the prompt row for yesterday if missing", async () => {});
    it("an already-played retry rebuilds points from the ledger, including a streak bonus paid earlier", async () => {});
    it("a retry after strokes were cleared (null strokes) still returns the result", async () => {});
    it("no table other than daily_prompts, daily_submissions and points_ledger is written", async () => { /* row counts of players and every other table are unchanged */ });
    ```

  - Step 2: run `bun run test --project=db src/features/daily-dig/server/service.db.test.ts`; expected FAIL, `submitDaily` not exported
  - Step 3: implement. Do the check, prompt, insert and every write inside `db.transaction`. The loser of a concurrent insert must not recompute or pay (design, "The submit transaction", step 4).
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): per-round submit transaction with tier, depth, streak and points`
  - _Requirements: 5.3, 5.4, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 7.5, 9.1, 10.1, 10.2, 10.3, 10.4, 13.5, 14.2_

- [ ] 15. Read services
  - Files: modify `src/features/daily-dig/server/service.ts`, `src/features/daily-dig/server/service.db.test.ts`
  - Consumes: `ensurePrompt`, `resultFromRow` (tasks 13, 14), `nextPromptAt`, `dayNumber`, `utcDate` (task 2), `layerOf`, `totalDepth` (task 5), `currentStreak` (task 6), `themeById` (task 1), `Today`, `Distribution`, `Summary`, `HistoryItem` (task 10)
  - Produces: `getToday(db: Db, now: Date, playerId: string): Promise<Today>` (runs `ensurePrompt(utcDate(now))`; `themes` holds the 7 rounds with prompt text and class labels, no tiers; `rounds` is the caller's stored rounds as results); `getDistribution(db: Db, now: Date, playerId: string, date: string, round: number): Promise<Distribution>` (`BAD_REQUEST` when `date > utcDate(now)`, checked first; `FORBIDDEN` when the player has no stored round for that date and round; `total` is the valid answers of that date and round, `top` the 8 labels with most valid answers by count then label, each with `percent` rounded to one decimal, `other` the rest summed, a count query over the round rows); `getSummary(db: Db, now: Date, playerId: string, date: string): Promise<Summary>` (`BAD_REQUEST` for a date after today; `FORBIDDEN` unless all 7 rounds of `date` are stored for the player; each round carries its drawing or null, label, tier and metres; `beatPercent` is `floor(100 * lower / others)` where `others` counts the other players with 7 stored rounds on `date` and `lower` those whose total is lower, null when `others` is 0); `getHistory(db: Db, playerId: string, limit: number): Promise<HistoryItem[]>` (the player's days newest first, each with the summed depth, `layerOf` of it and the rounds played; never any drawing or other player's data)
  - Step 1: write the failing db tests:

    ```ts
    it("today creates the prompt and has no rounds before submitting, and the stored results after", async () => {});
    it("today lists 7 themes with prompt text and class labels and no tier field", async () => { /* JSON.stringify(today.themes) has no 'tier' */ });
    it("today's nextPromptAt is the next 00:00 UTC and dayNumber matches", async () => {});
    it("distribution counts only valid answers of that date and round, top 8 by count then label, rest in other, percents add up to 100 within rounding", async () => { /* 10 labels with distinct counts */ });
    it("distribution does not mix rounds of the same date", async () => {});
    it("distribution for a round the player has not submitted is FORBIDDEN, even when the player played another round that day; for tomorrow BAD_REQUEST (even when unplayed)", async () => {});
    it("distribution shows no player ids, handles or drawings", async () => { /* JSON.stringify(result) has none of the seeded player ids */ });
    it("distribution with no valid answers has total 0 and an empty top", async () => {});
    it("summary needs all 7 rounds: 6 rounds is FORBIDDEN, 7 gives the rounds in order with total and layer", async () => {});
    it("summary shows a fail round with a null tier and 0 m, and a null drawing after strokes were cleared", async () => {});
    it("summary beatPercent is the share of other complete runs with a lower total, and null when the player is alone", async () => {});
    it("history is newest first, 30 by default, at most the limit, with date, total, layer and rounds played only", async () => {});
    it("history and today still work for a row whose strokes are null", async () => {});
    it("history shows only the caller's rows", async () => {});
    ```

  - Step 2: run `bun run test --project=db src/features/daily-dig/server/service.db.test.ts`; expected FAIL
  - Step 3: implement with count queries over `dailySubmissions` (the platform's `(date, round, label)` partial index serves the chart). Drawings come only from the caller's own rows.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): today, distribution, summary and history reads`
  - _Requirements: 1.3, 1.4, 1.8, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 13.4, 14.2_

- [ ] 15.1 Per-theme fail rates
  - Files: modify `src/features/daily-dig/server/service.ts`, `src/features/daily-dig/server/service.db.test.ts`, `src/features/daily-dig/server/index.ts`
  - Consumes: `dailySubmissions`, `dailyPrompts` (platform task 4), `ThemeFailRate`, `failRatesInputSchema` (task 10)
  - Produces: `themeFailRates(db: Db, range: { from: string; to: string }): Promise<ThemeFailRate[]>`: a read-only count query over the stored round rows of the inclusive date range, joined to `daily_prompts` so each row takes the theme id at position `round` of `theme_ids`; per theme `rounds`, `failRounds` (depth 0), `nullLabelRounds`, and per class `{ label, rounds, confirmedRounds }` (valid rounds with that label); sorted by theme id. It writes nothing and uses no counter table (R6.10, R8.8). Exported from `server/index.ts` for admin-console's `admin.themeFailRates`, which owns the admin gate and the 30-round "no data" rule.
  - Step 1: write the failing db tests:

    ```ts
    it("counts rounds, fail rounds and null-label rounds per theme over the range", async () => {});
    it("counts confirmed rounds per class from valid rows only", async () => {});
    it("takes the theme of a round from daily_prompts.theme_ids at that round's position", async () => { /* two rounds of one date with different themes land in different themes */ });
    it("ignores dates outside the range and returns an empty list when nothing is stored", async () => {});
    it("writes nothing: table row counts are unchanged after the call", async () => {});
    ```

  - Step 2: run `bun run test --project=db src/features/daily-dig/server/service.db.test.ts`; expected FAIL
  - Step 3: implement with one grouped query for themes and one for classes, using the `(date, round)` index; in Postgres `theme_ids[round]` is 1-based, so use the round as is.
  - Step 4: run the same command; expected PASS
  - Step 5: commit `feat(daily-dig): per-theme fail-rate query`
  - _Requirements: 6.10, 8.8_

- [ ] 16. Router
  - Files: modify `src/features/daily-dig/server/router.ts`, `src/server/api/routes.test.ts` (shrink its `unbuilt` list); create `src/features/daily-dig/server/router.db.test.ts`. Never edit `src/server/api/root.ts`.
  - Consumes: `protectedProcedure`, `createTRPCRouter` from `~/server/api/trpc`; `limits` from `~/server/api/rate-limit`; `callerAs` from `~/server/api/test-session`; service functions (tasks 13 to 15); schemas (task 10)
  - Produces: `dailyRouter` replacing the platform stub's body in the same file (never a second router) with `today` (query, `limits.read`), `submit` (mutation, `limits.dailySubmit`, input `submitInputSchema`, output `resultSchema`), `distribution` (query, `limits.read`, input `distributionInputSchema`), `summary` (query, `limits.read`, input `summaryInputSchema`), `history` (query, `limits.read`, input `historyInputSchema`, default limit 30). There is no admin procedure here: `admin.themeFailRates` is admin-console's. Each handler passes `new Date()` and `ctx.session.id` to the service. Platform task 13 registers `daily: dailyRouter` in `root.ts` under that export name; keep the name and do not touch `root.ts` (platform 4.1).
  - Step 1: write the failing db tests with `callerAs(session)` and `vi.useFakeTimers({ toFake: ["Date"] })` plus `vi.setSystemTime` for the clock:

    ```ts
    it("every daily procedure is UNAUTHORIZED without a session", async () => {});
    it("a guest session (linked false) can call every procedure", async () => {});
    it("submit rejects a label of 65 characters, confidence 1.5, round 8 and a 201-stroke drawing with BAD_REQUEST", async () => {});
    it("submit for yesterday at 01:59:59 UTC succeeds and at 02:00:00 UTC is BAD_REQUEST", async () => {});
    it("the 11th submit in a minute by one player is TOO_MANY_REQUESTS with retryAfterSeconds (retries of an already-played round still count)", async () => {});
    it("the 121st read in a minute is TOO_MANY_REQUESTS", async () => {});
    it("distribution for a round not yet submitted is FORBIDDEN through the router, and for tomorrow BAD_REQUEST", async () => {});
    it("summary after 7 submits returns the run, and after 6 is FORBIDDEN", async () => {});
    it("no response contains another player's id", async () => {});
    it("the router exposes exactly today, submit, distribution, summary and history", async () => { expect(Object.keys(dailyRouter._def.procedures).sort()).toEqual(["distribution", "history", "submit", "summary", "today"]); });
    ```

  - Step 2: run `bun run test --project=db src/features/daily-dig/server/router.db.test.ts`; expected FAIL (stub answers `NOT_IMPLEMENTED`)
  - Step 3: implement the router; keep `.use(limits.<class>)` as the only limiter. Remove the `daily.*` paths from the `unbuilt` list in `src/server/api/routes.test.ts` (platform task 13).
  - Step 4: run the same file, then `make test-unit` (includes `routes.test.ts`), `make typecheck` and `make anti-slop`; expected PASS
  - Step 5: commit `feat(daily-dig): the daily router`
  - _Requirements: 6.1, 6.2, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 13.1, 13.2, 13.3, 13.4_

- [ ] 17. Demo seed script
  - Files: create `scripts/seed-daily-demo.ts`, `scripts/seed-daily-demo.db.test.ts`
  - Consumes: `players` with `isSeed`, `assertNotProductionEnv` (platform task 18), `insertSubmission`, `ensurePrompt` from `~/features/daily-dig/server` (tasks 13, 14), `promptForDate`, `isValidAnswer`, `roundDepth` (pure modules), `themeById`, `tierOf` from `packages/shared/contract`, `makeFakeDrawing` from `~/features/canvas-engine`; platform `scripts/unseed.ts` removes the data
  - Produces: `seedDailyDemo(db: Db, opts: { recordingDay: string; players?: number; spookyThemeIds?: readonly string[] }): Promise<{ players: number; submissions: number }>` exported, run as `bun scripts/seed-daily-demo.ts <YYYY-MM-DD> [spookyThemeId ...]` through an `import.meta.main` guard. It creates `players` rows with fixed ids derived from the index (so a second run finds the same ids) and `isSeed: true`, 60 players by default; for each of the 14 days before the recording day and for the recording day itself it inserts rounds 1 to 7 for each player through `insertSubmission` only (no points, no `earnPoints` import), taking each round's theme from the day's `daily_prompts` row. The recording day's labels follow a long tail over each round theme's class list: the first label about 40% of that round's valid answers, the next two about 15% each, and at least four labels that hold under 5% (R16.2); about 10% of rounds are fail rounds (some with a null label, some off-theme). Each row's `tier` and `depth` come from `tierOf` and `roundDepth`. When `spookyThemeIds` (7 ids) is given it first inserts that `daily_prompts` row for the recording day (do nothing if present, R16.6). It never writes `is_seed` outside `players` and never reads it.
  - Step 1: write the failing db test:

    ```ts
    it("creates fake players with is_seed true and fake rounds 1 to 7 for 15 days", async () => {});
    it("running it twice adds no rows", async () => { /* counts equal after the second run; returns submissions 0 the second time */ });
    it("writes no points ledger rows for the fake players", async () => {});
    it("each recording-day round has at least 4 labels under 5% of its valid answers and one over 30%", async () => {});
    it("stored tier and depth match tierOf and roundDepth for every valid seeded round, and fail rounds store depth 0", async () => {});
    it("spookyThemeIds pre-inserts that prompt row for the recording day, and ensurePrompt then returns it", async () => {});
    it("seed players are removable by the platform's unseed()", async () => { /* import unseed from scripts/unseed.ts; after it, none of the seeded players or submissions remain */ });
    it("the CLI entry exits 1 and writes nothing when NODE_ENV is production or VERCEL_ENV is production or preview", async () => {});
    ```

  - Step 2: run `bun run test --project=db scripts/seed-daily-demo.db.test.ts`; expected FAIL
  - Step 3: implement with a seeded mulberry32 generator (a few lines) so reruns choose the same labels; derive the submission set from `(playerIndex, day, round)` before inserting so a rerun produces the same keys and `insertSubmission` returns null for them. Header comment: local and demo databases only, removal is `bun scripts/unseed.ts` (platform). The `import.meta.main` entry first calls `assertNotProductionEnv(process.env)` from `./unseed` (platform task 18) and exits 1 on a throw, so the seed refuses a production or preview environment just as unseed does; `seedDailyDemo(db)` itself has no guard so the db test can call it.
  - Step 4: run the same command; expected PASS. Run `make knip`; `scripts/*.{ts,mjs}` is already a knip entry, so no `package.json` change.
  - Step 5: commit `feat(daily-dig): demo seed script writing is_seed players and fake rounds`
  - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7_

- [ ] 18. Final gates
  - Files: none (fix only what a gate reports, inside `src/features/daily-dig/`, `packages/shared/contract/prompt-*.ts`, `scripts/prompt-tiers/` and `scripts/seed-daily-demo*.ts`)
  - Step 1: run `make test-unit`; expected all daily-dig and pipeline unit tests PASS
  - Step 2: run the three db files (`service.db.test.ts`, `router.db.test.ts`, `scripts/seed-daily-demo.db.test.ts`) with `bun run test --project=db <file>`; expected PASS
  - Step 3: run `make typecheck`, `make lint`, `make anti-slop`, `make policy`; expected exit 0 each
  - Step 4: run `make knip`; expected no unused files under `src/features/daily-dig/` or `scripts/prompt-tiers/`. Unused-export hits for names the frontend will import are expected until its plan lands: record them in the commit body, do not silence them.
  - Step 5: confirm with `git grep -n "console\." src/features/daily-dig scripts/seed-daily-demo.ts scripts/prompt-tiers` (prints nothing), `git grep -nE "delete\(dailyPrompts|update\(dailyPrompts|runRetention|cron" src/features/daily-dig` (prints nothing: no retention code, no prompt rewrite, R1.5, R14.1), and `git grep -n "insert(pointsLedger" src/features/daily-dig scripts/seed-daily-demo.ts` (prints nothing: ledger writes only through `earnPoints`, R10.4)
  - Step 6: if a gate forced a change, commit `fix(daily-dig): satisfy final gates` with the exact changed paths; otherwise no commit.
  - _Requirements: 1.5, 6.10, 10.4, 14.1, 15.2_

## Requirement coverage

Backend tasks (B) and frontend tasks (F, in `tasks-frontend.md`). Every requirement number appears below.

| Requirement                              | Task                                                |
| ---------------------------------------- | --------------------------------------------------- |
| 1.1                                      | B2                                                  |
| 1.2                                      | B3, B3.1                                            |
| 1.3, 1.4                                 | B13, B15                                            |
| 1.5                                      | B13, B18 (no code deletes or rewrites a prompt row) |
| 1.6                                      | B2                                                  |
| 1.7                                      | B8 (`initialRound`), F2                             |
| 1.8                                      | B8, B15, F2, F9, F10                                |
| 2.1, 2.2, 2.3                            | B1                                                  |
| 2.4                                      | B3, B3.1                                            |
| 2.5                                      | B1 (cycle checks), B1.1, B3, B3.1                   |
| 2.6, 2.7                                 | B3, B3.1                                            |
| 2.8                                      | B1                                                  |
| 2.9                                      | B1 (`CREDIT_LINE`), F10 (renders it)                |
| 2.10                                     | B13                                                 |
| 2.11                                     | B3, B3.1                                            |
| 3.1, 3.2, 3.3                            | B1, B1.1                                            |
| 3.4, 3.5, 3.6                            | B1.1                                                |
| 3.7                                      | B15 (chart is social info only), F6                 |
| 3.8                                      | B1                                                  |
| 4.1, 4.2, 4.3, 4.4, 4.5, 4.6             | B8 (rules), F2 (clock and timers)                   |
| 4.7                                      | F2, F4                                              |
| 4.8, 4.9                                 | B4, B8, F2                                          |
| 4.10                                     | F2                                                  |
| 4.11                                     | B8 (`PRACTICE`), F2, F9                             |
| 4.12                                     | B4, F2, F4                                          |
| 4.13                                     | B8, F2, F4                                          |
| 4.14                                     | B8, F2, F5, F6, F7                                  |
| 5.1, 5.2, 5.5                            | B4, B10                                             |
| 5.3, 5.4                                 | B14                                                 |
| 6.1                                      | B10, B16                                            |
| 6.2                                      | B2, B14, B16                                        |
| 6.3, 6.4, 6.5, 6.6, 6.7                  | B14                                                 |
| 6.8                                      | B13, B14                                            |
| 6.9                                      | B14                                                 |
| 6.10                                     | B14, B15.1, B18                                     |
| 7.1, 7.2, 7.3, 7.4                       | B5, B5.1                                            |
| 7.5                                      | B5, B14, B15                                        |
| 7.6                                      | B5.1                                                |
| 7.7                                      | B5                                                  |
| 8.1                                      | B10, B15, B16                                       |
| 8.2, 8.3, 8.4                            | B15, B16                                            |
| 8.5, 8.6                                 | B10, B15, B16                                       |
| 8.7                                      | B15                                                 |
| 8.8                                      | B10, B15.1                                          |
| 9.1, 9.2, 9.3                            | B6, B6.1, B14                                       |
| 9.4                                      | B6, B14                                             |
| 10.1, 10.2, 10.3                         | B14                                                 |
| 10.4                                     | B14 (also B18)                                      |
| 11.1                                     | B7, B7.1                                            |
| 11.2                                     | B7.1, B7.2, F8                                      |
| 11.3                                     | B7, B7.1, B7.2                                      |
| 11.4, 11.5, 11.6                         | B7.2 (11.4, 11.5), F8                               |
| 11.7                                     | B7, B7.2, F8                                        |
| 11.8                                     | B7.2, F8                                            |
| 12.1                                     | B9, B11, F2                                         |
| 12.2                                     | B11                                                 |
| 12.3                                     | B8 (`RECOVERED`), F2                                |
| 12.4, 12.5                               | B9, B8, F2, F7                                      |
| 13.1, 13.2                               | B16                                                 |
| 13.3                                     | B9, B16                                             |
| 13.4                                     | B15, B16                                            |
| 13.5                                     | B2, B14                                             |
| 14.1                                     | B18                                                 |
| 14.2                                     | B14, B15                                            |
| 15.1                                     | B12, F10                                            |
| 15.2                                     | B12, B18                                            |
| 15.3                                     | F7, F8, F9, F10                                     |
| 15.4                                     | F5                                                  |
| 15.5, 15.6                               | F5                                                  |
| 15.7                                     | F9                                                  |
| 15.8, 15.9                               | F3 to F9                                            |
| 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7 | B17                                                 |

## Self-review notes

- Spec coverage: every requirement above has a task; the tasks that depend on unbuilt neighbours (1, 10, 14, 17) name the exact export they wait for.
- Names match across tasks: `tierOf`, `TIER_METRES`, `Tier` (1, 5, 7, 14, 17), `roundDepth`, `totalDepth`, `layerOf` (5, 7.2, 14, 15, 17), `insertSubmission` (14, 17), `STREAK_BONUS` (6, 14), `KeyValueStore` (11, F2), `classifySubmitError` and `retryDelayMs` (9, 12, F2), `themeFailRates` (15.1, admin-console).
- Not done here, by design: any `*.test.tsx`, Playwright, a limiter, a retention route, a migration (platform owns every schema item), the `admin.themeFailRates` procedure itself (admin-console), the room use of the data (ghost-rooms and the Room Durable Object).
- Untested by a unit test (no DOM project): the live top-1 guess loop never starting a run while one is pending (R4.7); frontend task F2 checks it by hand.
- Task 1.1 needs a human in the loop for stages b and c (the language-model answer and the team review); its tests cover only the pure stages.
