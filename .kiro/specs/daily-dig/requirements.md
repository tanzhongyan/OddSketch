# Requirements: daily-dig

Pillar 1, the solo daily run. Everyone gets the same 7 themes on the same UTC day. A run is 7 rounds of 20 seconds. Each round has a live top-1 guess, a "Bury it" submit button and a dig animation to a depth set by a fixed rarity tier. Depth adds up toward the core, then an end-of-day summary and a share card close the run. The spec also covers streaks, points and the `daily` tRPC router. Prompt content, the fixed tiers and the offline tier pipeline are in `.kiro/specs/daily-dig/prompt-themes.md`. Asset and motion sources are `docs/design/cosmetics.md` and `docs/design/motion-and-strata.md`; this spec links them and does not copy them.

## Brainstorm record

The brainstorming skill asks the owner questions one at a time. This draft could not ask, so each question is answered from the project's own documents. Anything those documents do not decide is in "Open questions and assumptions" at the end, with a recommended default.

| Question the skill would ask            | Answer and source                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| What is this for, and who is it for?    | A short daily ritual and something to brag about for "Daily Dana", and the fastest wow for "Judge Jo" (`docs/product/experience.md`, personas). First ship criterion: a new visitor plays a daily run, sees the end-of-day summary and copies a share card, all on a phone (`experience.md`, Ship item 1).                                                               |
| What is a run and what is a round?      | A run is 7 rounds. A round is up to 20 seconds of drawing, one submit of the current top-1 guess (or a timeout that fails the round) and a dig (decisions S49, S57). One ranked run per player per day, then unlimited unranked practice (S5).                                                                                                                           |
| Which day is "today"?                   | 00:00 UTC for everyone (decisions A1).                                                                                                                                                                                                                                                                                                                                   |
| How does the guess work?                | In-browser function call `recognizeDoodle(pixels: ImageData): Promise<{label, confidence}[]>`, best first, plus `preloadRecognizer()` (TRACKER T1). The live display shows only the top-1 guess. [recognition-and-confirm](../recognition-and-confirm/requirements.md) owns the throttle, the submit button and the thresholds. The model is not chosen yet (T1b, Open). |
| What counts as a valid answer?          | The submitted label is in the round theme's class list and its confidence is at least `CONFIRM_CONFIDENCE_MIN` (0.10; recognition-and-confirm Requirement 5.9). Anything else, including a timeout with no submit and a submit of a label outside the list, is a fail round that scores 0 m with no retry (S6, S51, S57).                                                |
| Does the server check the CNN?          | No. The server stores the client-reported label and confidence unchecked (decisions S8). The depth is a lookup of the reported label's fixed tier in the round's theme.                                                                                                                                                                                                  |
| How is rarity set?                      | Fixed in advance. Each class has one tier per theme from six tiers, Crumb 4 m to Moonstone 70 m, and points equal metres (S50). The tiers come from a one-off offline pipeline and are committed as data. Live play never changes them.                                                                                                                                  |
| What does the player see after a round? | The dig animation with the equipped tool, block by block down the layers, the tier badge and the metres; then "what others drew" for that round's theme (social info only). Failed rounds get the shake, scribble and "Nothing dug up" beat (S51).                                                                                                                       |
| What happens after round 7?             | An end-of-day summary: the shaft with the 7 drawings at depth, total metres, the layer reached and a share card. There is no separate Results screen (S49).                                                                                                                                                                                                              |
| What is the share card?                 | A 1080×1350 image and a plain-text strip that never show a label, theme or prompt (`motion-and-strata.md` section 5).                                                                                                                                                                                                                                                    |
| What is a streak?                       | Consecutive UTC days with at least one ranked round submitted; a 0 m round keeps the streak (`game-design.md`, Streaks).                                                                                                                                                                                                                                                 |
| Who may call it?                        | Guests, as anonymous Supabase users (TRACKER T3, T3c: "daily ... guest").                                                                                                                                                                                                                                                                                                |
| What are the limits?                    | Daily submit 10/min per user, reads 120/min per user (TRACKER T4). A run needs 7 submits, so the limit holds with room to retry.                                                                                                                                                                                                                                         |
| What is kept, and for how long?         | Prompt row (date, 7 theme ids) forever; round rows keep strokes 30 days, label, tier and depth forever (`experience.md`, Data map; TRACKER T6).                                                                                                                                                                                                                          |
| What do the themes look like?           | Many small themed lists of 5 to 12 QuickDraw classes; only abstract or vague classes are excluded (TRACKER T13). The 65 themes and their rotation rules are in `prompt-themes.md`.                                                                                                                                                                                       |
| What happens in the failure cases?      | Model still loading, model load failure, offline at submit, already played, fail round (`experience.md`, F1 table).                                                                                                                                                                                                                                                      |
| Which parts do other specs own?         | Stroke format, drawing limits, recorder, canvas and the pixel buffer: canvas-engine. Schema, auth, base tRPC and the points ledger: platform. The CNN module and the submit button: [recognition-and-confirm](../recognition-and-confirm/requirements.md). This spec imports them and never redefines them.                                                              |

## Requirements

### Requirement 1: One shared run per UTC date

**User story:** As a player, I want everyone to get the same 7 themes on the same day, so that our totals are comparable.

1. THE SYSTEM SHALL define "today" as the current date in UTC, written `YYYY-MM-DD`, and SHALL reset the run at 00:00 UTC.
2. THE SYSTEM SHALL give every player the same 7 themes in the same round order for the same date.
3. WHEN a day is requested that has no `daily_prompts` row THE SYSTEM SHALL create the row from the schedule (requirement 2), and two concurrent requests SHALL end with exactly one row.
4. WHEN a `daily_prompts` row already exists for a date THE SYSTEM SHALL return it unchanged, even if the schedule or the prompt data has since changed, so that a day's themes are fixed forever.
5. THE SYSTEM SHALL keep `daily_prompts` rows forever.
6. THE SYSTEM SHALL number each day for display (`#12`) as the count of days from the launch date (inclusive, starting at 1) to that date.
7. THE SYSTEM SHALL let a player play rounds 1 to 7 of today's run in order, one ranked try per round, and SHALL let the player resume at the next unplayed round after a reload on the same UTC day.
8. WHEN all 7 rounds of the date are stored for the player THE SYSTEM SHALL show the end-of-day summary and a countdown to the next day instead of a round, and SHALL offer unranked practice.

### Requirement 2: Prompt data and schedule

**User story:** As the team, I want a fixed list of themes and a deterministic schedule, so that every day is fresh and nobody gets seven unfair rounds in a row.

1. THE SYSTEM SHALL ship the themes of `prompt-themes.md` as a typed, committed data module in `packages/shared/contract` (S39): id, mood, prompt text, difficulty, use (daily only, or daily and Ghost Room) and a class list in which every class carries its fixed tier (requirement 3).
2. THE SYSTEM SHALL keep every theme at 5 to 12 classes, with no duplicate class in a theme, no class from the exclude list (17 classes in `prompt-themes.md` section 0), and every class present in the pretrained model's label list.
3. THE SYSTEM SHALL export from the same module `DAILY_THEME_ORDER` (the ordered ids of the normal daily themes), `SPOOKY_THEME_ORDER` (the ordered ids of the spooky themes) and `WILDCARD_THEME_IDS`, and SHALL have the module read no database and no clock.
4. THE SYSTEM SHALL pick the 7 themes for a date as a pure function of that date: with `d` the number of days from the launch date and `N` the length of `DAILY_THEME_ORDER`, round `i` (0 to 6) uses `DAILY_THEME_ORDER[(7 * d + i) mod N]`, and `d` uses a positive modulo so a date before the launch still gets themes.
5. THE SYSTEM SHALL keep the 7 themes of one date distinct, SHALL never put two themes of the same mood on adjacent rounds of one date, and SHALL never put more than 3 hard themes in one date, for every date of one full cycle of `DAILY_THEME_ORDER`.
6. WHEN the date falls on 25 to 31 October (UTC) THE SYSTEM SHALL pick the 7 themes from `SPOOKY_THEME_ORDER` by the same index rule with its own length, instead of `DAILY_THEME_ORDER`. Default (conductor, changeable): one spooky week around 31 October.
7. WHEN the date is the third Thursday of a calendar month and no spooky week applies THE SYSTEM SHALL replace round 7 with a wildcard theme, choosing among bdy-limbs, shp-shapes, shp-wiggle and veh-jam by month, and SHALL mark the day as a challenge. THE SYSTEM SHALL never use a wildcard theme on any other day. Default (conductor, changeable): wildcard themes appear at most once a month.
8. THE SYSTEM SHALL expose, for each theme, whether it is allowed in a Ghost Room of a given player count, and SHALL refuse any theme with fewer than 8 classes for rooms of 3 or more players. Default (conductor, changeable): theme sets under 8 classes stay out of rooms with 3 or more players. The room spec decides how it uses this.
9. THE SYSTEM SHALL show the line "Quick, Draw! data CC BY 4.0" on the daily screen footer.
10. THE SYSTEM SHALL keep the 7 themes of a date and their order in the `daily_prompts` row as 7 theme ids, and SHALL read the class lists and tiers from the data module at request time.
11. THE SYSTEM SHALL pick the same 7 themes for the same date, whatever the server or the time of the request.

### Requirement 3: Fixed tiers and the offline pipeline

**User story:** As a player, I want a rarity that is the same for everyone and does not move with who played today, so that a score is fair and explainable.

1. THE SYSTEM SHALL give every class of every theme exactly one fixed tier of the six in the table below, and SHALL define `TIER_METRES` once in `packages/shared/contract` with these values.

   | Tier | Name      | Metres |
   | ---- | --------- | ------ |
   | 1    | Crumb     | 4      |
   | 2    | Pebble    | 8      |
   | 3    | Nugget    | 15     |
   | 4    | Crystal   | 28     |
   | 5    | Relic     | 45     |
   | 6    | Moonstone | 70     |

2. THE SYSTEM SHALL let the same class have a different tier in another theme.
3. THE SYSTEM SHALL derive a tier from the class's rank in its theme (rank 1 is the class most people would draw first) with the rule in `prompt-themes.md` section 3, in integer arithmetic, so that the most obvious class is always a Crumb, the least obvious a Moonstone and tier never falls as rank rises.
4. THE SYSTEM SHALL build the rank list once, offline, by the pipeline of `prompt-themes.md` section 4: a word-frequency prior from the `wordfreq` word list, one language-model pass that ranks each theme by what most people would draw first, a team review pass, and a recognition filter that drops every class whose QuickDraw `recognized` rate is below `CLASS_MIN_RECOGNISED_RATE` (default 0.8, a named constant).
5. THE SYSTEM SHALL commit the pipeline output as the data module of requirement 2.1 and SHALL never recompute a tier at runtime, in the browser, the server or the Worker.
6. IF the recognition filter leaves a theme with fewer than 5 classes THEN THE team SHALL review that theme by hand before the module is committed, and SHALL drop it from the module if it cannot be repaired.
7. THE SYSTEM SHALL show "% of players drew this" for a label only as social information and SHALL never use it in a tier, a depth or a point.
8. THE SYSTEM SHALL have unit tests prove that every class has a tier, every theme has at least one Crumb and one Moonstone, and tier is non-decreasing in rank (invariants).

### Requirement 4: The round

**User story:** As a player, I want a quick, clear 20-second round, so that I can play the whole run in a few minutes on my phone.

1. WHEN the player starts a round and the recogniser is ready THE SYSTEM SHALL show the round number (1 to 7) and the theme's prompt text, run a 3-2-1 countdown (one second per step) and then a 20-second drawing phase.
2. WHEN the player starts a round and the recogniser is still loading THE SYSTEM SHALL show the digging progress bar and start the countdown only after the recogniser is ready.
3. IF the recogniser fails to load THEN THE SYSTEM SHALL show an error state with a retry button and SHALL leave the round unused.
4. THE SYSTEM SHALL measure the 20 seconds from monotonic timestamps, so that a throttled background tab still ends the round on time.
5. WHEN the 20 seconds have elapsed with no submit THE SYSTEM SHALL end the round, lock the canvas and submit a null label with confidence 0 as a `timed_out` fail round, with no pick step and no extra time.
6. WHEN the player taps the "Bury it: <top guess>" button before zero THE SYSTEM SHALL end the round at once, lock the canvas and submit the top-1 label and confidence the button shows (criterion 12).
7. WHILE the drawing phase is active THE SYSTEM SHALL show the live top-1 guess (one label with its confidence) at most every `INFERENCE_INTERVAL_MS`, only when the strokes changed and never while a run is pending, as [recognition-and-confirm](../recognition-and-confirm/requirements.md) Requirement 2 says.
8. WHILE the drawing phase is active THE SYSTEM SHALL keep the submit button visible: disabled with the text "Draw something" while the canvas is empty, disabled with the text "Keep drawing" while the top-1 confidence is below `CONFIRM_CONFIDENCE_MIN`, and otherwise enabled with the text "Bury it: <top-1 label>".
9. WHEN the drawing is empty at the end of the round THE SYSTEM SHALL submit a null label as a `timed_out` fail round.
10. WHEN a round is abandoned (page closed or reloaded before it ends) THE SYSTEM SHALL record nothing for that round, and the player may start it again.
11. WHEN the player chooses practise after a ranked run THE SYSTEM SHALL run the same round with no server call and no points, and SHALL label it unranked.
12. THE SYSTEM SHALL accept one submit per round (recognition-and-confirm Requirement 5.6): the first tap on the enabled button submits and every later tap is ignored. THE SYSTEM SHALL offer no "not this?" control, no alternatives list and no "none of these" control.
13. WHEN the player submits a top-1 label that is outside the round theme's class list THE SYSTEM SHALL still accept the submit, mark the label "off prompt" on the button, and the round SHALL fail with Outcome `off_theme`, 0 m, the fail feedback of requirement 15.5 and no retry.
14. WHEN the server returns the round result THE SYSTEM SHALL play the dig animation with the equipped tool to the new total depth (requirement 15), then show "what others drew" for the round's theme, then offer the next round or, after round 7, the end-of-day summary.

### Requirement 5: Guess and validity

**User story:** As a player, I want a clear rule for what counts, so that a 0 m never feels random.

1. THE SYSTEM SHALL read the guess only through `recognizeDoodle` and `preloadRecognizer` (TRACKER T1), and SHALL call it as `recognizeDoodle(strokesToImageData(strokes))`, where `strokesToImageData(strokes): ImageData` is exported by canvas-engine.
2. THE SYSTEM SHALL call a round valid (Outcome `confirmed`) only when the submitted label is in the round theme's class list and its confidence is at least `CONFIRM_CONFIDENCE_MIN` (0.10), the constant exported by the contract package and never redefined here.
3. WHEN a submission arrives THE SYSTEM SHALL recompute validity on the server from the stored label, confidence and the round theme's class list, and SHALL ignore any validity flag from the client.
4. THE SYSTEM SHALL store the validity result, the tier and the depth with the round so that later changes to the threshold or to the prompt data never change past results.
5. THE SYSTEM SHALL treat a missing label (empty drawing or timeout) as invalid with Outcome `timed_out`, and a present label that is not valid as invalid with Outcome `off_theme`. THE SYSTEM SHALL derive the Outcome on the server from the stored label, tier and the round theme and SHALL accept no Outcome from the client.

### Requirement 6: Submit a round

**User story:** As a player, I want each round saved once, even on a flaky connection, so that I never lose a round or play it twice by accident.

1. WHEN a player submits a round THE SYSTEM SHALL validate the input at the tRPC boundary: the drawing with canvas-engine's shared drawing schema (one place, TRACKER T2), the date as `YYYY-MM-DD`, the round as an integer from 1 to 7, the label as null or a string of at most 64 characters matching `[A-Za-z0-9_-]+`, and the confidence as a number from 0 to 1.
2. THE SYSTEM SHALL accept a submission for today's UTC date at any time, and for yesterday's UTC date only until 02:00 UTC today (the grace window). WHEN the server clock is at or after 02:00 UTC THE SYSTEM SHALL accept only today's date. THE SYSTEM SHALL reject any other date, and yesterday's date after the window, with a `BAD_REQUEST` error. Acceptance: at 01:59:59 UTC a submission for yesterday is accepted; at 02:00:00 UTC it is rejected; at any time a submission for today is accepted and one for tomorrow or for two days ago is rejected. The server clock decides (requirement 13.5). Assumption A4.
3. THE SYSTEM SHALL enforce one stored round per player, date and round number with a database unique constraint on those three columns (TRACKER T6).
4. WHEN a player submits a round already stored THE SYSTEM SHALL return the stored result unchanged and SHALL change nothing, so a retry after a dropped response is safe.
5. WHEN two submits of the same player, date and round run at the same time THE SYSTEM SHALL end with one stored round and one set of points.
6. THE SYSTEM SHALL store the round, look up its tier and depth in the fixed prompt data, and append the points in one database transaction, so that a failure leaves neither a round without points nor points without a round.
7. THE SYSTEM SHALL return the round result: date, day number, round, valid, outcome (`confirmed`, `timed_out` or `off_theme`), label, tier, metres for the round, total metres of the player's stored rounds for the date, layer, streak length, and the points awarded split into depth and streak bonus.
8. THE SYSTEM SHALL create the prompt row for the date if it does not exist yet (requirement 1.3) before storing a round.
9. WHEN a round is not valid THE SYSTEM SHALL store it with tier null, depth 0 and its label (null for a timeout), and SHALL still count it toward the streak.
10. THE SYSTEM SHALL write no counter row anywhere; fail rates per theme come from a count query over the stored round rows (decisions S51).

### Requirement 7: Tier, depth and layer

**User story:** As a player, I want rarer answers to dig deeper and the metres to add up, so that the odd answer wins and the core feels like a jackpot.

1. THE SYSTEM SHALL set a valid round's depth to `TIER_METRES` of the fixed tier of the label in the round's theme, and an invalid round's depth to 0.
2. THE SYSTEM SHALL compute a player's total for a date as the sum of the stored depths of that date's rounds, with a maximum of 490 m (seven Moonstones).
3. THE SYSTEM SHALL map a total to one of nine layers with the table below. A total on a boundary belongs to the deeper layer.

   | Layer       | Total depth (m) |
   | ----------- | --------------- |
   | Sunny Lawn  | 0 to 10         |
   | Wormy Soil  | 10 to 40        |
   | Root Tangle | 40 to 80        |
   | Junk Drawer | 80 to 130       |
   | Clay Cellar | 130 to 190      |
   | Bone Attic  | 190 to 250      |
   | Gem Pocket  | 250 to 310      |
   | Gold Vein   | 310 to 400      |
   | Candy Core  | 400 and up      |

4. THE SYSTEM SHALL compare a total with the boundaries with integer arithmetic, so a total on a boundary lands in the same layer every time.
5. THE SYSTEM SHALL fix each round's tier and depth at submission time and store both, so that a result never changes after the fact.
6. THE SYSTEM SHALL guarantee that a rarer tier never digs less than a more common one (depth non-decreasing in tier), that the total equals the sum of the round depths, and that the layer is always the one that contains the total.
7. THE SYSTEM SHALL derive the layer from the total and never store it as the only record of a total.

### Requirement 8: Reads

**User story:** As a player, I want to see today's run, what others drew and my history, so that the dig feels worth sharing.

1. THE SYSTEM SHALL provide a read of today's run: date, day number, the 7 themes in round order with id, prompt text and class list (without tiers), the challenge flag, the time of the next day, and the player's own stored rounds so far with their results.
2. THE SYSTEM SHALL provide a read of "what others drew" for a date and a round: the theme id, the total number of valid answers and the top 8 labels by count with their counts and percentages, and the rest summed as "other". THE SYSTEM SHALL compute it with a count query over the stored round rows of that date and round.
3. IF a player asks for "what others drew" of a round they have not submitted THEN THE SYSTEM SHALL reject the call with `FORBIDDEN`, so that the chart cannot be used to copy popular answers before drawing. Assumption A7.
4. THE SYSTEM SHALL reject a "what others drew" request for a date after today with `BAD_REQUEST`.
5. THE SYSTEM SHALL provide the end-of-day summary read for a date the player has submitted all 7 rounds for: the 7 rounds with drawing, label, tier and metres, total metres, layer, streak, and the percentage of players with a complete run that date whose total is lower than the player's (best effort, S8).
6. THE SYSTEM SHALL provide a history read: the player's own days, newest first, 30 by default and at most 100, each with date, total metres, layer and rounds played.
7. WHEN a round's strokes are older than 30 days THE SYSTEM SHALL still return its label, tier and depth, and SHALL return no drawing.
8. THE SYSTEM SHALL provide a per-theme fail-rate query for the admin console (admin-console Requirement 8): for a date range, per theme and per class, the number of stored rounds, the number with 0 m and the share with a null label (timeouts) and the count of `off_theme` rounds, derived from the label and the theme.

### Requirement 9: Streaks

**User Story:** As a returning player, I want my streak counted for any ranked round, so that a 0 m round does not break it.

1. THE SYSTEM SHALL define a streak as the number of consecutive UTC dates, ending today or yesterday, on which the player has at least one stored round, valid or not.
2. WHEN the player has no stored round today and none yesterday THE SYSTEM SHALL report a streak of 0.
3. WHEN the player has a stored round yesterday but none yet today THE SYSTEM SHALL keep reporting yesterday's streak, so the home screen does not show 0 before the player has had a chance to play.
4. THE SYSTEM SHALL compute the streak from stored round dates, with no streak table.

### Requirement 10: Points

**User story:** As a player, I want my dig to earn points, so that I can spend them on cosmetics.

1. WHEN a round is stored with a depth above 0 THE SYSTEM SHALL append one points-ledger entry equal to that depth in metres (reason `daily`, `refKey` `<date>#<round>`), and for a 0 m round SHALL append none.
2. WHEN the first stored round of a date makes the streak a positive multiple of 7 THE SYSTEM SHALL also append a 50-point entry (reason `daily_streak`) for that date. Assumption A5: one bonus per completed 7-day run, counted by the streak length.
3. THE SYSTEM SHALL make each entry unique per player, reason and `refKey`, so a retry cannot award twice.
4. THE SYSTEM SHALL write entries only through the platform's ledger append function and never edit or delete one.

### Requirement 11: Share card

**User story:** As a player, I want to copy a card for my group chat that brags without spoiling, so that my friends can play fresh.

1. THE SYSTEM SHALL build the share text as one line: `OddSketch Daily Dig #<day number> · <total> m · <strip>`, where the strip holds one tier-coloured square per round in round order: Crumb 🟫, Pebble ⬜, Nugget 🟨, Crystal 🟦, Relic 🟧, Moonstone 🟪 and a fail round ⬛.
2. THE SYSTEM SHALL build the share image as a 1080×1350 PNG with the title and date at the top, the shaft with the 7 drawing thumbnails at their depths and tier dots in the middle, and the total with "Reached <layer>" at the bottom, plus the game link in the footer (`motion-and-strata.md` section 5).
3. THE SYSTEM SHALL never include a label, a prompt text, a theme id or a class list in the text or the image, for any input.
4. THE SYSTEM SHALL show the player's account name on the card only when the player turned that on.
5. THE SYSTEM SHALL choose a light or a dark card from the current theme.
6. WHEN the player presses the share button THE SYSTEM SHALL copy the card text to the clipboard (or share the image where the browser supports it) and confirm it with a toast; WHEN copying fails THE SYSTEM SHALL show the text in a selectable box.
7. THE SYSTEM SHALL work for a total of 0 m: a card of seven fail squares is valid.
8. THE SYSTEM SHALL build the card from the stored run only, with no server call and no label.

### Requirement 12: Failure handling

**User story:** As a player on a bad connection, I want my rounds kept, so that a dropped signal does not cost me a ranked round.

1. WHEN a submit fails because the player is offline or the server is unreachable THE SYSTEM SHALL keep the drawing, label, confidence, round and date in local storage and retry in round order on reconnect and on the next page load.
2. WHEN a stored pending submission is for a date the server would no longer accept (requirement 6.2) THE SYSTEM SHALL discard it. The client discards a pending submission for any date before today once the UTC clock is at or after 02:00; the server's `BAD_REQUEST` is authoritative.
3. WHEN a pending submission finally succeeds THE SYSTEM SHALL clear it and show the result.
4. WHEN the server answers with a rate-limit error THE SYSTEM SHALL wait for the `retryAfterSeconds` it returns and retry, and SHALL keep the pending submission meanwhile.
5. IF the server rejects a submission as invalid input (`BAD_REQUEST`) THEN THE SYSTEM SHALL discard the pending submission and show an error that says what to do next.

### Requirement 13: Access, rate limits and privacy

**User story:** As the operator, I want guests to play without friction and abuse to stay cheap, so that the demo works with no sign-in.

1. THE SYSTEM SHALL let any signed-in player, including an anonymous guest, call every `daily` procedure (TRACKER T3, T3c), and SHALL reject a caller with no session with `UNAUTHORIZED`.
2. THE SYSTEM SHALL limit `daily.submit` to 10 calls per minute per user and every `daily` read to 120 calls per minute per user (TRACKER T4), through the platform's `limits.dailySubmit` and `limits.read` middleware from `src/server/api/rate-limit.ts`. The platform owns the limit set; this spec builds no limiter of its own.
3. WHEN a limit is exceeded THE SYSTEM SHALL answer `TOO_MANY_REQUESTS` with `retryAfterSeconds`.
4. THE SYSTEM SHALL never return another player's id, handle or drawing from any `daily` procedure.
5. THE SYSTEM SHALL read the date from the server clock for "today", never from the client.

### Requirement 14: Retention

**User story:** As the operator, I want old drawings deleted, so that storage stays small and the retention promise holds.

1. THE SYSTEM SHALL rely on the platform's `runRetention` (platform spec, design section 8.1) to clear the `strokes` of `daily_submissions` older than 30 days while keeping the row, label, confidence, tier and depth forever (TRACKER T6). This spec adds no cleanup function and no cron route of its own.
2. THE SYSTEM SHALL keep working when `strokes` is null: no `daily` procedure reads the strokes of another player, and none fails on a row whose strokes were cleared.

### Requirement 15: Frontend contract and screens

**User story:** As the frontend developer, I want clear exports and screens, so that I can build the pages on them.

1. THE SYSTEM SHALL export the pure modules, types and zod schemas from `src/features/daily-dig/index.ts`, and other features SHALL import them only from `~/features/daily-dig`.
2. THE SYSTEM SHALL keep the schedule, tier lookup, layer, streak, share and round modules free of React, DOM and database imports so they run in the Node unit-test project and on the server.
3. THE SYSTEM SHALL provide the `/daily` page with the round (with its submit button), dig, "what others drew" and end-of-day summary screens (`docs/product/ui-brief.md` screens 2 to 4b), built on canvas-engine's canvas and tool components. There is no separate Results screen.
4. THE SYSTEM SHALL play the dig as block-breaking with the equipped tool, block by block per layer, with the number of blocks set by the round's metres, and SHALL break the tool apart only when the total reaches the core (400 m); the beats, durations and tool quirks are those of `docs/design/motion-and-strata.md` section 3.
5. THE SYSTEM SHALL play the fail feedback of `motion-and-strata.md` section 4 for a 0 m round: a screen shake, a scribble crossing out the hole and "Nothing dug up".
6. THE SYSTEM SHALL let a tap anywhere skip a dig or fail animation to its end state.
7. THE SYSTEM SHALL show the end-of-day summary after round 7 with the shaft, the 7 drawings at their depths, the total in metres, the layer reached and the share and practise buttons, as `motion-and-strata.md` section 5 describes.
8. THE SYSTEM SHALL make every control keyboard reachable with an accessible name, announce the countdown and each round result to screen readers, and respect reduced motion with the reduced-motion versions of `motion-and-strata.md` (final state without movement).
9. THE SYSTEM SHALL phrase buttons as verbs ("Dig", "Bury it: <top guess>", "Keep drawing") and errors as what happened and what to do next (`ui-brief.md`, voice).

### Requirement 16: Demo data

**User story:** As a judge opening the app on a fresh day, I want the day to already have answers, so that "what others drew" has numbers on my first play.

1. THE SYSTEM SHALL provide a seed script `scripts/seed-daily-demo.ts` that inserts fake stored rounds for fake players, for the 14 days before the recording day, and fake rounds for the recording day itself.
2. THE SYSTEM SHALL spread the recording day's fake answers across each round theme's class list with a long tail: a few common labels and several labels that hold under 5% of that round's valid answers.
3. THE SYSTEM SHALL mark every fake player by setting the platform's `players.is_seed = true` (a column the platform spec adds in its own migration). Only the seed script writes `is_seed`; no `daily` procedure, service function or screen reads it. Removing seed data is the platform's `scripts/unseed.ts`, not this script.
4. THE SYSTEM SHALL write fake rounds only through the same insert path as real ones except for the player id, and SHALL never write points for them.
5. WHEN the script is run twice THE SYSTEM SHALL not duplicate rows.
6. THE SYSTEM SHALL let the same script insert the spooky `daily_prompts` row for the recording day (O2).
7. THE script SHALL refuse to run (exit 1, nothing written) when `NODE_ENV` is `production` or `VERCEL_ENV` is `production` or `preview`, using the platform's guard in `scripts/unseed.ts` (platform 13.4).

## Not doing

- Server-side validation of the CNN result or of the drawing's content. Decision S8: the label is stored unchecked. A player who clears browser storage gets a new guest and a new run; accepted.
- The CNN module, model choice, vendored model files and the fake recogniser: recognition-and-confirm (TRACKER T1, T1b).
- The stroke format, limits, recorder, canvas and replay: canvas-engine. This spec only calls its exported schema and `strokesToImageData`.
- The `players`, `daily_prompts`, `daily_submissions` and ledger table definitions, auth, and base tRPC setup: platform. This spec lists only its requirements on them.
- Ghost-room use of the themes beyond the data and the rule in requirement 2.8: ghost-rooms owns room rules.
- Answering a Doodle Request beyond a link to the Draw tab on the summary: ad-bounties.
- Cosmetic art, sound production and the visual design: `docs/design/` and `frontend-design-direction`. This spec requires only the behaviours of requirement 15 and that animation can be skipped.
- Live rarity, outcome counters, class pools and admin class overrides (decisions S39, S50).
- The shop and cosmetic catalogue: sponsor-and-cosmetics.
- Leaderboards. Not in `game-design.md` for the daily.
- Analytics events (`experience.md` lists "play, share"): a shared analytics task, not this spec.

## Requirements on the platform schema

This spec does not define tables. It needs the following from the platform spec:

- `players`: a row for every signed-in user, anonymous or linked, created before the first daily call (the caller's `ctx` gives the player id and whether the user is anonymous).
- `daily_prompts`: one row per UTC date (primary key), with the 7 theme ids in round order and a challenge flag, kept forever.
- `daily_submissions`: one row per round, unique on (player, date, round); round (1 to 7), label (nullable), confidence, valid flag, tier (nullable, 1 to 6), depth in whole metres, strokes (nullable JSON, cleared after 30 days), created time. Row-level security on with no public policies (TRACKER T6).
- Indexes: one that serves "count valid rounds of a date and round grouped by label" (date, round, label, valid rows only); one that serves the per-theme fail-rate query (date, round); the unique (player, date, round) index also serves the streak, summary and history reads.
- Points ledger: an append function (`earnPoints`, imported from the barrel `~/features/points`) that takes a database transaction, a player, a positive amount, a reason and a `refKey`, is unique on (player, reason, `ref_key`), and does nothing on a repeat.
- A `TOO_MANY_REQUESTS` error that carries `data.retryAfterSeconds` (platform 5.4), which R12.4 and R13.3 rely on.
- The `daily` router stub at `src/features/daily-dig/server/router.ts`, a guest-level procedure that accepts anonymous users, and the `limits.<class>` middleware (`limits.read` 120 per minute, `limits.dailySubmit` 10 per minute) from `src/server/api/rate-limit.ts`. This spec replaces the stub's body and adds no second router.
- No class-pool table, no outcome-counter table and no `daily.labelRarity` route.
- Every schema item above is added by the platform in `src/server/db/schema.ts` and `drizzle/`; this spec plans no migration.

## Open questions and assumptions

### Open questions

Each has a recommended default that this spec already follows. None blocks drafting.

- **O1. Launch date.** Decided. The Kiroween submission deadline is Fri 2026-12-04 14:00 PT. `LAUNCH_DATE` stays a constant in the schedule module, set to `"2026-12-04"` (the deadline) until a deploy date exists; tests pass the date in. A date before it still gets themes (the index uses a positive modulo).
- **O2. Spooky week in the demo.** Decided. The spooky week (25 to 31 Oct) falls before judging, so the demo relies on a pre-inserted spooky `daily_prompts` row for the recording day, written by the demo seed script. A row, once present, wins by requirement 1.4. No runtime flag.
- **O3. Recognition filter size.** Default: `CLASS_MIN_RECOGNISED_RATE` 0.8. If the filter leaves fewer than 35 normal daily themes, lower it to 0.7 and rerun the pipeline. With 35 themes a theme returns every 5 days, which is the shortest cycle this spec accepts.
- **O4. Pixel adapter.** Decided. canvas-engine exports `strokesToImageData(strokes): ImageData`; daily-dig calls `recognizeDoodle(strokesToImageData(strokes))` and has no adapter of its own.
- **O5. Class list source for tests.** The theme tests need the 345 DoodleNet names. Default: import them from the contract package's model label list when it exports them; until then, use a test fixture copied from the vendored model's `class_names.txt`.
- **O6. Tiers in the client bundle.** The data module holds tiers, and rooms need them in the Worker. The browser can therefore read them. Default: accept it. `daily.today` returns class lists without tiers, and points buy cosmetics only (S27), so a player who reads the bundle gains nothing of value.
- **O7. Confidence threshold.** Decided. The only threshold is `CONFIRM_CONFIDENCE_MIN` (0.10) from the contract package; tests reference the constant.

### Assumptions

- **A1. Depth is fixed at submit time.** Points equal metres and must not change afterwards, so the round stores its tier and depth. The "what others drew" chart stays live.
- **A2. The core is a jackpot.** Seven Moonstones give 490 m; the core starts at 400 m (`motion-and-strata.md`). A typical day lands in layers 3 to 6.
- **A3. Boundary totals belong to the deeper layer.** The layer table shares its edge metres (10, 40, 80, 130, 190, 250, 310, 400), so a depth alone does not name its layer from the table; the rule picks the deeper one.
- **A4. Yesterday's date is accepted until 02:00 UTC.** A round that ends just after 00:00 UTC, and an offline retry (`experience.md` F1), must still count, but only for a two-hour grace window; after that only today's date counts. No stricter check is possible without server-held round state, which S8 makes pointless. The 02:00 UTC cut-off is one constant, `YESTERDAY_GRACE_END_UTC_HOUR = 2`.
- **A5. Streak bonus.** `game-design.md` says "+50 per 7-day streak". We pay 50 once on the date whose first stored round makes the streak a positive multiple of 7 (7, 14, 21, ...).
- **A6. Share strip emoji.** Taken from `motion-and-strata.md` section 5: brown, grey, yellow and teal squares. Relic gold 🟧, Moonstone purple 🟪 and the fail square ⬛ are ours.
- **A7. "What others drew" is gated on having played that round.** It costs one check and removes the cheapest way to copy popular answers.
- **A8. Guests use the same procedures as linked players.** `daily.*` needs a session, not a linked account (T3, T3c).
- **A9. A round abandoned mid-way is not recorded.** The server has no round state (S8); practice is unlimited anyway.
- **A10. The round timer starts when the countdown ends**, not at the first stroke, so a player cannot stall the clock.
- **A11. Any stored round keeps the streak.** A day with one round counts, so a player who stops early still keeps the streak.
- **A12. The wildcard replaces round 7 only.** A challenge day still has 6 normal themes.

### Postponed

- **P1. End-to-end test `e2e/daily.spec.ts` (Playwright).** Postponed: there is no frontend yet. Not a requirement. Revisit when `/daily` exists.
- **P2. Component tests (`*.test.tsx`).** Dropped: `vitest.config.ts` has only the Node `unit` and `db` projects, and adding jsdom was rejected. Screens are checked by hand and through the pure modules they call.
