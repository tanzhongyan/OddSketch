# Implementation Plan: daily-dig

**Goal:** Build the solo daily loop: one shared prompt per UTC date, a 20-second round, a rarity-based depth, a spoiler-free share card, streaks, and the `daily` tRPC router.

**Architecture:** Pure, tested modules (themes, schedule, validity, rarity, streak, share, round reducer) under `src/features/daily-dig/`, one database service that does the submit in a single transaction, a thin tRPC router with rate limits, and React components over the round reducer. Tasks 2 to 9 are pure and independent of the platform spec. Tasks 10 to 14 need the platform schema and ledger.

**Tech Stack:** TypeScript strict, Bun, Vitest (unit and db projects), fast-check (added in task 1), zod, tRPC 11, Drizzle on Postgres, React 19, Playwright.

**Spec:** `.kiro/specs/daily-dig/requirements.md` and `design.md`. Prompt content: `.kiro/specs/daily-dig/prompt-themes.md`. The plan argues from the spec, so executors read all three.

## Global Constraints

- Today is the UTC date, `YYYY-MM-DD`; the server clock decides, never the client (R1.1, R12.5).
- Round: 3-2-1 countdown (`COUNTDOWN_MS = 3000`), then `ROUND_MS = 20000`; live guesses every `GUESS_INTERVAL_MS = 250`; one ranked try per player per day.
- `VALID_CONFIDENCE_MIN = 0.5`, one constant; valid means top-1 label in the day's class list and confidence at least that constant.
- Strata and depth bands: Lawn above 30% (0 to 10 m), Topsoil above 15% up to 30% (10 to 50), Grave row above 5% up to 15% (50 to 150), Catacombs above 2% up to 5% (150 to 400), Fossil layer above 0.5% up to 2% (400 to 900), Molten core 0.5% or less (900 to 1000), invalid is Lost in the fog at 0 m. Boundary shares take the deeper stratum. Shares are compared with integers.
- Points: depth in metres (reason `daily`), plus 50 (reason `daily_streak`) when the streak is a positive multiple of 7. Ledger entries are unique per player, reason and date.
- Drawing limits and the stroke format belong to canvas-engine: import its schema, never copy it (2000 points per stroke, 200 strokes, 128 KB are its values).
- Rate limits per user: `daily.submit` 10 per minute, every `daily` read 120 per minute (TRACKER T4), through the platform's `limits.dailySubmit` and `limits.read` middleware from `src/server/api/rate-limit.ts`; no limiter of our own.
- Retention: strokes cleared after 30 days; label, confidence and depth forever (TRACKER T6).
- Demo data: the seed script (task 15) is the only place fake players are created; real submissions never touch it.
- Credit line, exact text: `Quick, Draw! data CC BY 4.0`.
- Share card line 1, exact shape: `OddSketch #<n> ⛏ <depth> m — <stratum name>`; the app URL is the constant `SHARE_URL`, the placeholder `oddsketch.app`.
- Button copy is a verb ("Dig", "Bury it"); errors say what happened and what to do next.
- New code under `src/features/daily-dig/` imports other features only through `~/features/<name>`; pure modules import no React, DOM or database code.
- Dependency rule: a new direct dependency goes in `docs/dependencies.md` (`AGENTS.md`).

## Review Focus

The spec implies these inputs; the task that owns each has a test for it.

1. A round that ends with an empty drawing, or a recogniser that returns no guess, must still submit and score 0 in the fog (task 8 for the reducer, task 10 for the service, task 13 for the hook).
2. A double tap on submit, a retry after a dropped response, or two tabs submitting together must give one row and one set of points (task 10).
3. A submit just after 00:00 UTC for yesterday's prompt must be accepted, and one for two days ago rejected; streaks must hold across month and year ends (tasks 6 and 10).
4. A garbage or oversized label or confidence outside 0 to 1 must be rejected at the boundary, not stored (task 9 and task 11).
5. The first player of a day (share 100%) and a lone valid label among thousands (share under 0.5%) must give 0 to 10 m and 900 to 1000 m (task 3).

## Tasks

- [ ] 1. Depend on the property-test library
  - Files: none (no install here; platform's task 1 adds `fast-check` and its `docs/dependencies.md` row)
  - Consumes: nothing.
  - Produces: `fast-check` importable from tests.
  - Step 1: check that `package.json` lists `fast-check`. If it does not, the platform's task 1 has not landed: run the pure tasks without the `.property.test.ts` sub-tasks and do those after it lands.
  - Step 2: run `make policy`; expected PASS.
  - _Requirements: none (tooling for the property sub-tasks)_

- [ ] 2. Theme data
  - Files: create `src/features/daily-dig/themes.ts`; test `src/features/daily-dig/themes.test.ts`; create the test fixture `src/features/daily-dig/fixtures/class-names.txt` (planned) only if doodle-recognition does not yet export the 345 names (O5)
  - Consumes: `.kiro/specs/daily-dig/prompt-themes.md` sections 0 to 3 (the source of the data).
  - Produces: `interface Theme { id: string; mood: "spooky" | "cosy" | "silly" | "trivia" | "shapes"; prompt: string; classes: readonly string[]; difficulty: "easy" | "medium" | "hard"; use: "D" | "DG" }`; `THEMES: readonly Theme[]` (65); `EXCLUDED_CLASSES: readonly string[]` (17); `ROTATION: readonly string[]` (30 theme ids); `HAUNTED_WEEK: readonly string[]` (7 theme ids for 25 to 31 Oct, in the Haunted-week column order of the 30-day table: spk-storm, spk-wings, spk-bones, spk-crawl, spk-witch, spk-place, spk-trick); `WILDCARDS: readonly string[]` (`["bdy-limbs", "shp-shapes", "shp-wiggle", "veh-jam"]`); `themeById(id: string): Theme`; `roomEligible(theme: Theme, playerCount: number): boolean`.
  - Step 1: write the failing tests in `themes.test.ts`:

    ```ts
    it("ships 65 themes with unique ids", () => {
      expect(THEMES).toHaveLength(65);
      expect(new Set(THEMES.map((t) => t.id)).size).toBe(65);
    });
    it("keeps every theme at 5 to 12 distinct classes, none excluded, all real", () => { /* loop THEMES against EXCLUDED_CLASSES (length 17) and the 345 names */ });
    it("has a 30-day rotation of 30 distinct non-spooky, non-wildcard themes", () => {
      expect(ROTATION).toHaveLength(30);
      expect(new Set(ROTATION).size).toBe(30);
    });
    it("never repeats a mood on consecutive days, wrap included", () => { /* i and (i + 1) % 30 */ });
    it("never puts one id prefix less than 3 days apart, wrap included", () => { /* gaps 1 and 2 */ });
    it("makes HAUNTED_WEEK 7 distinct spooky themes", () => {});
    it("refuses a 7-class theme in a 3-player room and allows it in a 2-player room", () => {
      const small = THEMES.find((t) => t.classes.length < 8)!;
      expect(roomEligible(small, 3)).toBe(false);
      expect(roomEligible(small, 2)).toBe(true);
    });
    ```

  - Step 2: run `make test-unit`; expected FAIL with "Cannot find module './themes'".
  - Step 3: implement the module by transcribing the tables of `prompt-themes.md` (class lists verbatim, raw labels). `roomEligible` is `playerCount < 3 || theme.classes.length >= 8`. The `use` field is the table's `Use` column (`D` or `DG`).
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 2.1, 2.2, 2.4, 2.5, 2.8_

- [ ] 3. Rarity to depth
  - Files: create `src/features/daily-dig/rarity.ts`; test `src/features/daily-dig/rarity.test.ts`
  - Consumes: nothing.
  - Produces: `type StratumId = "lawn" | "topsoil" | "grave-row" | "catacombs" | "fossil" | "core" | "fog"`; `STRATA` (as in `design.md`); `rarityToDepth(count: number, total: number): { stratum: StratumId; depth: number }` for `1 <= count <= total`; `FOG: { stratum: "fog"; depth: 0 }`.
  - Step 1: write the failing tests:

    ```ts
    it.each([
      [1, 1, "lawn", 0],          // the day's first answer: share 100%
      [30, 100, "topsoil", 10],   // boundary goes to the deeper stratum
      [31, 100, "lawn", 10],      // just above 30% is still lawn, at the bottom of its band
      [15, 100, "grave-row", 50],
      [5, 100, "catacombs", 150],
      [2, 100, "fossil", 400],
      [1, 200, "core", 900],      // exactly 0.5%
      [1, 100000, "core", 1000],  // a lone answer among thousands rounds to the cap
    ])("rarityToDepth(%i, %i) is %s at %i m", (c, t, stratum, depth) => {
      expect(rarityToDepth(c, t)).toEqual({ stratum, depth });
    });
    it("rejects count 0, count above total and non-integers", () => {
      expect(() => rarityToDepth(0, 10)).toThrow();
      expect(() => rarityToDepth(11, 10)).toThrow();
      expect(() => rarityToDepth(1.5, 10)).toThrow();
    });
    ```

    Check the `[31, 100]` and `[1, 100000]` rows against the formula in `design.md` before committing them; correct the expected depth if the formula gives a different whole number.
  - Step 2: run `make test-unit`; expected FAIL with "Cannot find module './rarity'".
  - Step 3: implement `rarityToDepth` with the integer comparison and interpolation in `design.md` ("Pure functions"). Throw `RangeError` on bad input.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 6.2, 6.3, 6.4, 6.6, 6.8_

- [ ] 3.1 Property test: Property 1, rarity-to-depth is monotonic and inside its band
  - For any integer counts `1 <= c1 <= t1` and `1 <= c2 <= t2` with `c1 * t2 <= c2 * t1`, `rarityToDepth(c1, t1).depth >= rarityToDepth(c2, t2).depth`; and for any `1 <= c <= t` the depth lies between the returned stratum's `depthTop` and `depthBottom` and the stratum's share interval contains `100 * c / t`. Write it with `fc.property` over `fc.integer({min: 1, max: 1_000_000})` pairs in `src/features/daily-dig/rarity.property.test.ts`, 1000 runs. Include an arbitrary that biases towards the boundary shares (`t = 200`, `c` in 0.5%, 2%, 5%, 15%, 30% of it).
  - _Validates: 6.2, 6.3, 6.4, 6.5, 6.6_

- [ ] 4. Validity
  - Files: create `src/features/daily-dig/validity.ts`; test `src/features/daily-dig/validity.test.ts`
  - Consumes: nothing.
  - Produces: `VALID_CONFIDENCE_MIN: number` (0.5); `isValidAnswer(answer: { label: string | null; confidence: number }, classes: readonly string[]): boolean`.
  - Step 1: write the failing tests:

    ```ts
    const classes = ["cow", "pig"];
    it("accepts an in-class label at exactly the threshold", () => {
      expect(isValidAnswer({ label: "cow", confidence: VALID_CONFIDENCE_MIN }, classes)).toBe(true);
    });
    it("rejects just below the threshold", () => {
      expect(isValidAnswer({ label: "cow", confidence: VALID_CONFIDENCE_MIN - 0.01 }, classes)).toBe(false);
    });
    it("rejects an off-class label and a null label", () => {
      expect(isValidAnswer({ label: "cat", confidence: 0.99 }, classes)).toBe(false);
      expect(isValidAnswer({ label: null, confidence: 0.99 }, classes)).toBe(false);
    });
    ```

  - Step 2: run `make test-unit`; expected FAIL with "Cannot find module './validity'".
  - Step 3: implement `isValidAnswer` in `validity.ts`.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 4.2, 4.5_

- [ ] 5. Schedule
  - Files: create `src/features/daily-dig/schedule.ts`; test `src/features/daily-dig/schedule.test.ts`
  - Consumes: from task 2, `THEMES`, `ROTATION`, `HAUNTED_WEEK`, `WILDCARDS`, `themeById`.
  - Produces: `LAUNCH_DATE: string`; `utcDate(now: Date): string`; `dayNumber(date: string, launch?: string): number`; `interface ScheduledPrompt { themeId: string; prompt: string; classes: string[]; challenge: boolean }`; `promptForDate(date: string, launch?: string): ScheduledPrompt`.
  - Step 1: write the failing tests (all pass an explicit `launch` of `"2026-11-02"`, a Monday):

    ```ts
    it("numbers the launch date 1 and the next day 2", () => {
      expect(dayNumber("2026-11-02", "2026-11-02")).toBe(1);
      expect(dayNumber("2026-11-03", "2026-11-02")).toBe(2);
    });
    it("formats a UTC date near midnight", () => {
      expect(utcDate(new Date("2026-11-02T23:59:59.999Z"))).toBe("2026-11-02");
      expect(utcDate(new Date("2026-11-03T00:00:00.000Z"))).toBe("2026-11-03");
    });
    it("uses the rotation on day 1 and day 31 alike", () => {
      expect(promptForDate("2026-11-02", L).themeId).toBe(ROTATION[0]);
      expect(promptForDate("2026-12-02", L).themeId).toBe(ROTATION[0]);   // day 31, but check it is not a wildcard or Haunted date; adjust the date if it is
    });
    it("uses the Haunted week on 25 to 31 October", () => {
      expect(promptForDate("2027-10-31", L).themeId).toBe("spk-trick");
    });
    it("puts a challenge on the third Thursday and nowhere else", () => {
      expect(promptForDate("2026-11-19", L)).toMatchObject({ challenge: true });   // third Thursday of Nov 2026
      expect(promptForDate("2026-11-12", L).challenge).toBe(false);
    });
    it("lets the Haunted week beat a wildcard", () => {});
    ```

  - Step 2: run `make test-unit`; expected FAIL with "Cannot find module './schedule'".
  - Step 3: implement with date arithmetic on `Date.UTC` only (no local-time APIs). Precedence: Haunted week (month 10, day 25 to 31: index `day - 25`), then wildcard (UTC weekday Thursday and day of month 15 to 21: `WILDCARDS[(month - 1) % 4]`, `challenge: true`), then `ROTATION[mod(dayNumber - 1, 30)]`. Set `LAUNCH_DATE` to the placeholder `"2026-11-02"` and leave a comment `shortcut: placeholder until the deploy date is known (O1)`.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 1.1, 1.2, 1.6, 2.3, 2.4, 2.6, 2.7_

- [ ] 5.1 Property test: Property 2, the schedule is deterministic, fair and sparse in wildcards
  - For any date from 2026-01-01 to 2030-12-31, `promptForDate` called twice is equal and has 5 to 12 classes; for any calendar month at most one date has `challenge = true` and it is a Thursday from the 15th to the 21st; for any date on 25 to 31 October the theme is spooky. Write it in `src/features/daily-dig/schedule.property.test.ts` with `fc.date` mapped through `utcDate`.
  - _Validates: 1.2, 2.3, 2.6, 2.7_

- [ ] 6. Streak and streak bonus
  - Files: create `src/features/daily-dig/streak.ts`; test `src/features/daily-dig/streak.test.ts`
  - Consumes: nothing.
  - Produces: `currentStreak(dates: readonly string[], today: string): number`; `streakBonusFor(streak: number): number`.
  - Step 1: write the failing tests:

    ```ts
    it("is 0 with no dates", () => expect(currentStreak([], "2026-11-10")).toBe(0));
    it("counts today and the days before", () => {
      expect(currentStreak(["2026-11-08", "2026-11-09", "2026-11-10"], "2026-11-10")).toBe(3);
    });
    it("keeps yesterday's streak before today's play", () => {
      expect(currentStreak(["2026-11-08", "2026-11-09"], "2026-11-10")).toBe(2);
    });
    it("is 0 after a missed day", () => {
      expect(currentStreak(["2026-11-07", "2026-11-08"], "2026-11-10")).toBe(0);
    });
    it("crosses a month and a year end", () => {
      expect(currentStreak(["2026-12-31", "2027-01-01"], "2027-01-01")).toBe(2);
      expect(currentStreak(["2026-02-28", "2026-03-01"], "2026-03-01")).toBe(1);
    });
    it("pays 50 on multiples of 7 only", () => {
      expect([0, 1, 6, 7, 8, 14, 21].map(streakBonusFor)).toEqual([0, 0, 0, 50, 0, 50, 50]);
    });
    ```

  - Step 2: run `make test-unit`; expected FAIL with "Cannot find module './streak'".
  - Step 3: implement `currentStreak` by walking back day by day with `Date.UTC` from `today` (or yesterday when today is absent) over a `Set`; no local-time APIs.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 8.1, 8.2, 8.3, 9.2_

- [ ] 6.1 Property test: Property 3, the streak is the run ending today or yesterday
  - For any set of distinct dates in a 400-day window and any `today`, `currentStreak` equals a reference implementation that counts back from `today` (or yesterday), is 0 when neither is present, never decreases when a date is added, and ignores input order (shuffle with `fc.shuffledSubarray`). In `src/features/daily-dig/streak.property.test.ts`.
  - _Validates: 8.1, 8.2, 8.3_

- [ ] 7. Share card
  - Files: create `src/features/daily-dig/share.ts`; test `src/features/daily-dig/share.test.ts`
  - Consumes: from task 3, `StratumId`, `STRATA`.
  - Produces: `SHARE_URL: string` (`"oddsketch.app"`); `buildShareText(r: { dayNumber: number; depth: number; stratum: StratumId }, url?: string): string`.
  - Step 1: write the failing tests:

    ```ts
    it("matches the game-design example for a fossil result", () => {
      expect(buildShareText({ dayNumber: 12, depth: 412, stratum: "fossil" })).toBe(
        "OddSketch #12 ⛏ 412 m — Fossil layer\n🟩🟫🟫⬛🦴\noddsketch.app",
      );
    });
    it("still works for a 0 m fog result", () => {
      expect(buildShareText({ dayNumber: 3, depth: 0, stratum: "fog" })).toBe(
        "OddSketch #3 ⛏ 0 m — Lost in the fog\n🌫\noddsketch.app",
      );
    });
    it("ends the strip with fire in the molten core", () => {
      expect(buildShareText({ dayNumber: 1, depth: 950, stratum: "core" }).split("\n")[1]).toBe("🟩🟫🟫⬛🦴🔥");
    });
    ```

    Correct the first expectation only if `design.md` and `game-design.md` change; the second line comes from the spec's example.
  - Step 2: run `make test-unit`; expected FAIL with "Cannot find module './share'".
  - Step 3: implement from `STRATA` names and the emoji map in R10.2.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 10.1, 10.2, 10.5, 10.6_

- [ ] 7.1 Property test: Property 4, the share card has a fixed shape and takes no answer text
  - For any day number 1 to 10000, depth 0 to 1000 and stratum, the output has exactly three lines, line 1 matches the exact shape, line 2 has one emoji per stratum down to the given one (one 🌫 for fog), line 3 is `SHARE_URL`. In `src/features/daily-dig/share.property.test.ts`.
  - _Validates: 10.1, 10.2, 10.3_

- [ ] 8. Round reducer
  - Files: create `src/features/daily-dig/round.ts`; test `src/features/daily-dig/round.test.ts`
  - Consumes: from task 3, `StratumId`. The reducer keeps the submit result as `{ depth: number; stratum: StratumId }`; task 13 passes the full `DailyResult` through unchanged.
  - Produces: `COUNTDOWN_MS = 3000`, `ROUND_MS = 20000`, `GUESS_INTERVAL_MS = 250`; `type RoundState` (the states of `design.md`, with `startPressed`, `startedAtMs`, `drawStartMs`); `type RoundEvent`; `initialRound: RoundState` (state `loading`); `roundReducer(state: RoundState, event: RoundEvent): RoundState`.
  - Step 1: write the failing tests:

    ```ts
    it("waits for the model before the countdown", () => {
      let s = roundReducer(initialRound, { type: "START", nowMs: 0 });
      expect(s.status).toBe("loading");
      s = roundReducer(s, { type: "MODEL_READY", nowMs: 500 });
      expect(s.status).toBe("countdown");
    });
    it("starts drawing after exactly COUNTDOWN_MS", () => {
      let s = ready();   // helper: loading -> ready -> START at t=0
      s = roundReducer(s, { type: "TICK", nowMs: COUNTDOWN_MS - 1 });
      expect(s.status).toBe("countdown");
      s = roundReducer(s, { type: "TICK", nowMs: COUNTDOWN_MS });
      expect(s.status).toBe("drawing");
    });
    it("submits automatically ROUND_MS after drawing starts, even after a long gap between ticks", () => {
      // a throttled tab: next TICK arrives at drawStart + 60_000
    });
    it("submits early on SUBMIT_EARLY", () => {});
    it("goes to model-error and back to loading on RETRY, leaving no round started", () => {});
    it("keeps the submission pending on SUBMIT_OFFLINE and resumes on ONLINE", () => {});
    it("ignores events that do not apply to the state", () => {
      expect(roundReducer(initialRound, { type: "SUBMIT_EARLY" })).toBe(initialRound);
    });
    ```

  - Step 2: run `make test-unit`; expected FAIL with "Cannot find module './round'".
  - Step 3: implement the transition table of `design.md` ("Round reducer"). The reducer is pure and never reads the clock.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.9, 3.10, 11.1_

- [ ] 9. Schemas and pending storage
  - Files: create `src/features/daily-dig/schemas/daily.ts`, `src/features/daily-dig/pending.ts`; test `src/features/daily-dig/schemas/daily.test.ts`, `src/features/daily-dig/pending.test.ts`
  - Consumes: canvas-engine's `drawingSchema` from `~/features/canvas-engine` (planned); from task 3, `StratumId`.
  - Produces: `submitInputSchema` (`{date: string matching /^\d{4}-\d{2}-\d{2}$/, drawing: drawingSchema, label: string | null, confidence: number}`) with `type SubmitInput`; `resultSchema` and `type DailyResult` (`{date, dayNumber, valid, label, depth, stratum, sharePercent, streak, points: {depth, streakBonus}}`); `todaySchema`; `distributionInputSchema`; `distributionSchema`; `historyInputSchema`; `historySchema`; `labelRarityInputSchema`; and in `pending.ts`: `PENDING_KEY = "oddsketch.daily.pending"`, `savePending(storage: Storage, entry: SubmitInput): void`, `loadPending(storage: Storage, today: string): SubmitInput | null`, `clearPending(storage: Storage): void`.
  - Step 1: write the failing tests:

    ```ts
    it.each([
      ["a label with a space", { label: "ice cream" }],
      ["a 65-character label", { label: "a".repeat(65) }],
      ["confidence above 1", { confidence: 1.01 }],
      ["confidence below 0", { confidence: -0.01 }],
      ["a date with a time", { date: "2026-11-02T00:00" }],
    ])("rejects %s", (_, patch) => {
      expect(submitInputSchema.safeParse({ ...validInput, ...patch }).success).toBe(false);
    });
    it("accepts a null label with confidence 0 and an empty drawing", () => {});
    it("drops a pending entry older than yesterday and a corrupt one", () => {
      // stub Storage with a Map; loadPending returns null and the key is removed
    });
    it("keeps a pending entry from yesterday", () => {});
    ```

  - Step 2: run `make test-unit`; expected FAIL with "Cannot find module './daily'".
  - Step 3: implement the schemas with zod; the label rule is `z.string().max(64).regex(/^[A-Za-z0-9_-]+$/).nullable()`. `loadPending` parses with `submitInputSchema`.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 5.1, 7.1, 11.1, 11.2_

- [ ] 10. Daily service (needs the platform schema and ledger)
  - Files: create `src/features/daily-dig/server/service.ts`; test `src/features/daily-dig/server/service.db.test.ts`
  - Consumes: tasks 2 to 9; the platform's `dailyPrompts`, `dailySubmissions`, `players` tables and ledger append function from `~/server/db/schema` and the platform's ledger module (planned, names per the platform spec).
  - Produces: `ensurePrompt(db, date: string): Promise<PromptRow>`; `submitDaily(db, now: Date, playerId: string, input: SubmitInput): Promise<DailyResult>`; `getToday(db, now: Date, playerId: string)`; `getDistribution(db, now: Date, playerId: string, date: string)`; `getHistory(db, playerId: string, limit: number)`; `labelRarity(db, labels: string[]): Promise<Record<string, number>>`; `clearOldStrokes(db, now: Date): Promise<number>`.
  - Step 1: write the failing database tests with a helper that creates players and a fixed clock:

    ```ts
    it("creates the prompt row once, even for concurrent first requests", async () => {
      await Promise.all([ensurePrompt(db, D), ensurePrompt(db, D), ensurePrompt(db, D)]);
      expect(await countPrompts(D)).toBe(1);
    });
    it("keeps a stored class list when the theme data changes later", () => {});
    it("gives the first valid answer of the day 100% share and depth 0..10", () => {});
    it("gives depth 0 and fog to an off-class label, and ignores a client-claimed valid flag", () => {});
    it("accepts a null label with an empty drawing as fog and keeps the streak", () => {});
    it("returns the stored result and awards nothing on a second submit", async () => {
      const a = await submitDaily(db, now, p1, input);
      const b = await submitDaily(db, now, p1, { ...input, label: "pig" });
      expect(b).toEqual(a);
      expect(await ledgerRows(p1)).toHaveLength(1);
    });
    it("ends with one row and one set of points for two concurrent submits", () => { /* Promise.all */ });
    it("accepts yesterday's date and rejects two days ago", () => {});
    it("adds the 50-point streak bonus on the 7th consecutive day only", () => {});
    it("rolls back the submission when the ledger append fails", () => {});
    it("counts only valid rows in the distribution and refuses it before the player has played", () => {});
    it("returns null for a label never seen in labelRarity", () => {});
    it("clears strokes older than 30 days, keeps label and depth, and is a no-op the second time", () => {});
    ```

  - Step 2: run `make test` (needs `DATABASE_URL` and a migrated database); expected FAIL with "Cannot find module './service'".
  - Step 3: implement `submitDaily` as the eight steps in `design.md` ("The submit transaction"). `ensurePrompt` inserts with `onConflictDoNothing` then selects. The two counts in step 5 are one `select count(*) filter (...)` query over the partial index.
  - Step 4: run `make test`; expected PASS.
  - _Requirements: 1.3 to 1.5, 4.3, 4.4, 5.2 to 5.9, 6.1, 6.7, 6.8, 7.1 to 7.6, 8.4, 9.1 to 9.4, 13.1, 13.3, 14.1, 14.2_

- [ ] 11. Daily router, rate limits and registration (needs task 10)
  - Files: create `src/features/daily-dig/server/router.ts`, `src/features/daily-dig/index.ts`; modify `src/server/api/root.ts` (add `daily: dailyRouter` to the map); test `src/features/daily-dig/server/router.db.test.ts`
  - Consumes: task 10 functions; task 9 schemas; the platform's guest-level procedure and its stub router at `src/features/daily-dig/server/router.ts`; `limits.read` and `limits.dailySubmit` from `~/server/api/rate-limit`.
  - Produces: `dailyRouter` with `today`, `submit`, `distribution`, `history`, `labelRarity` as in `design.md`. The platform's stub body is replaced; no second router.
  - Step 1: write the failing tests, calling through `createCaller`:

    ```ts
    it("rejects a caller with no session with UNAUTHORIZED", async () => {
      await expect(callerWithoutSession.daily.today()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });
    it("lets an anonymous guest submit", async () => {});
    it("answers the 11th submit inside a minute with TOO_MANY_REQUESTS and retryAfterSeconds", async () => {});
    it("answers the 121st read inside a minute with TOO_MANY_REQUESTS", async () => {});
    it("keeps the two limits separate per player", async () => {});
    it("rejects a 65-character label with BAD_REQUEST before touching the database", async () => {});
    it("never returns a player id, handle or drawing from distribution or history", async () => {});
    ```

  - Step 2: run `make test`; expected FAIL with "daily is not a function" or a missing-module error.
  - Step 3: implement the router. Chain `.use(limits.dailySubmit)` on `submit` and `.use(limits.read)` on every other procedure; do not write a limiter. Add the barrel `index.ts` exporting the pure modules, schemas and types (R15.1).
  - Step 4: run `make test` and `make typecheck`; expected PASS.
  - _Requirements: 5.1, 12.1 to 12.5, 14.1, 15.1_

- [ ] 12. Retention cron route (needs task 10)
  - Files: create `src/app/api/cron/daily-cleanup/route.ts`; test `src/app/api/cron/daily-cleanup/route.test.ts`
  - Consumes: `cronAuthorized`, `unauthorized` from `~/server/cron`; `clearOldStrokes` from task 10.
  - Produces: `GET(request: Request): Promise<Response>` returning `{ cleared: number }`.
  - Step 1: write the failing test: a request with no bearer token (and `CRON_SECRET` set) returns 401 and does not call `clearOldStrokes`; one with the token returns 200 and `{ cleared: <n> }`.
  - Step 2: run `make test-unit`; expected FAIL with "Cannot find module './route'".
  - Step 3: implement the route handler; if `vercel.json` or the template's cron config lists crons, add a daily schedule there too.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 13.1, 13.2, 13.3_

- [ ] 13. Round components and hook
  - Files: create `src/features/daily-dig/components/use-daily-round.ts`, `daily-round.tsx`, `daily-result.tsx`, `strata-strip.tsx`, `share-button.tsx`, `guess-chips.tsx`; tests `daily-round.test.tsx`, `share-button.test.tsx`; stories `daily-round.stories.tsx`, `daily-result.stories.tsx`
  - Consumes: tasks 3, 5, 7, 8, 9; `recognizeDoodle`, `preloadRecognizer` from `~/features/doodle-recognition` (planned, injected as props so tests use a fake); canvas-engine's canvas components and `strokesToImageData`; `~/trpc/react` for `daily.*`.
  - Produces: `useDailyRound(deps: { recognize: Recognizer; preload: () => Promise<void>; now: () => number; submit: (i: SubmitInput) => Promise<DailyResult>; storage: Storage }): { state: RoundState; start(): void; submitEarly(): void; guesses: Guess[] }` where `type Recognizer = (px: ImageData) => Promise<Guess[]>`; `<DailyRound />` (start, countdown, drawing, loading bar, error with retry); `<DailyResult result={DailyResult} />`; `<ShareButton text={string} />`.
  - Step 1: write the failing tests with a fake recogniser and a fake clock:

    ```tsx
    it("submits an empty drawing as a null label when the timer ends", async () => {});
    it("submits the final recogniser result, not the last live guess", async () => {});
    it("never starts a second recogniser run while one is pending", async () => {});
    it("keeps the try unused and shows Retry when the model fails to load", async () => {});
    it("stores the pending submission and shows the offline state when submit rejects", async () => {});
    it("copies the card text and shows a toast; shows a selectable box when the clipboard rejects", async () => {});
    it("never shows the label in the copied card text", async () => {
      // result.label = "cat"; expect(copied).not.toContain("cat")
    });
    it("shows the dig depth with no animation when the user prefers reduced motion", async () => {});
    it("names every control for assistive technology and announces the result", async () => {});
    ```

  - Step 2: run `make test-unit`; expected FAIL with missing modules.
  - Step 3: implement. The hook owns the interval (a `setInterval` at `GUESS_INTERVAL_MS` that skips when a run is pending) and feeds `TICK` from `now()`. On round end it runs the recogniser once, builds the submit input (null label and confidence 0 on an empty drawing or no guess), calls `savePending`, then `submit`, then `clearPending`. Add the credit line `Quick, Draw! data CC BY 4.0` to the footer of the daily screen. Call `recognize(strokesToImageData(strokes))`; there is no adapter.
  - Step 4: run `make test-unit`; expected PASS.
  - _Requirements: 3.1 to 3.12, 4.1, 10.4, 11.1 to 11.5, 15.3 to 15.5, 2.9_

- [ ] 14. The `/daily` page and the end-to-end smoke
  - Files: create `src/app/daily/page.tsx` (planned), `e2e/daily.spec.ts` (planned)
  - Consumes: tasks 11 and 13.
  - Produces: the `/daily` route showing the round, the result, or the already-played screen with a countdown to `nextPromptAt`.
  - Step 1: write the failing Playwright test on a phone viewport: open `/daily` as a new guest, press Dig, wait through the countdown and the round with the fake recogniser, assert a depth in metres and a stratum name appear, press Copy, assert the clipboard text starts with `OddSketch #` and contains no prompt class name, reload and assert the already-played screen and a countdown show.
  - Step 2: run `make e2e`; expected FAIL with "page not found" or a missing element.
  - Step 3: implement the page: call `daily.today`; if `played` is set render the already-played screen, otherwise `<DailyRound />`. Link the result screen's bounty button to the ad-bounties route as a plain link.
  - Step 4: run `make e2e`; expected PASS.
  - _Requirements: 3.11, 15.3_

- [ ] 15. Demo seed data (needs tasks 10 and the platform schema)
  - Files: create `scripts/seed-daily-demo.ts` (planned); test `scripts/seed-daily-demo.db.test.ts` (planned); modify `package.json` scripts and the `Makefile` only if `make seed` is the template's entry point for seeds
  - Consumes: `promptForDate`, `themeById`, `utcDate` from `~/features/daily-dig`; `ensurePrompt` and the tables from task 10; the platform's `players` table.
  - Produces: `seedDailyDemo(db, opts: { recordingDate: string; haunted?: boolean; seed?: number }): Promise<{ players: number; submissions: number }>`; `removeDailyDemo(db): Promise<number>`; a CLI entry that calls them.
  - Step 1: write the failing database tests:

    ```ts
    it("inserts 14 days of past fake submissions and a long-tailed recording day", async () => {
      await seedDailyDemo(db, { recordingDate: D, seed: 1 });
      const share = await shareByLabel(D);
      expect(Math.max(...Object.values(share))).toBeLessThan(0.5);      // no label owns the day
      expect(Object.values(share).filter((x) => x < 0.02).length).toBeGreaterThanOrEqual(3);
    });
    it("lets a real player reach the Fossil layer or deeper with a rare in-class label", () => {});
    it("is idempotent: a second run adds no rows", () => {});
    it("writes no ledger entries for fake players", () => {});
    it("inserts the spooky prompt row for the recording day when haunted is true", () => {});
    it("removes every fake player and its rows with removeDailyDemo", () => {});
    ```

  - Step 2: run `make test`; expected FAIL with "Cannot find module".
  - Step 3: implement with a seeded pseudo-random generator so runs repeat. Fake players use ids with a fixed marker (a reserved UUID prefix, or the platform's flag if it has one). Insert submissions through the same insert as `submitDaily` step 4 with no ledger call. The recording day's weights follow a Zipf-like tail over its class list, with one or two labels near 30% and the rest falling away below 2%. With `haunted: true` insert `daily_prompts` for a spooky theme from `HAUNTED_WEEK` first (O2).
  - Step 4: run `make test`; expected PASS. Then run the script against the local database and play one round by hand to see a deep stratum.
  - _Requirements: 16.1 to 16.6_

- [ ] 16. Full check
  - Files: none
  - Step 1: run `make verify`; expected PASS (typecheck, lint, unit tests, anti-slop, policy, tokens, contrast, brand-check, db-check).
  - Step 2: run `make test`; expected PASS with the daily db tests included.
  - Step 3: run `make knip`; expected no unused exports from `src/features/daily-dig/` (remove or use any it reports).
  - _Requirements: all_
