# Requirements: daily-dig

Pillar 1, the solo daily run. Everyone gets the same 7 themes on the same UTC day, chosen by a deterministic rotation (S61). A run is 7 rounds of 30 seconds (S5, S49). Each round shows the theme, a "Things that count" list, a live top-1 guess, a "Bury it" submit button and a dig animation to a depth set by a fixed rarity tier. Depth adds up toward the core, then an end-of-day summary and a share card close the run. The spec also covers streaks, points, the power-up hooks of the round (S64), the Daily ad slots and the `daily` tRPC router. Prompt content, the rotation, the fixed tiers and the offline tier pipeline are in `.kiro/specs/daily-dig/prompt-themes.md`. Asset and motion sources are `docs/design/cosmetics.md` and `docs/design/motion-and-strata.md`; this spec links them and does not copy them.

## Brainstorm record

Each question is answered from the project's own documents. Anything those documents do not decide is in "Open questions and assumptions" at the end, with a recommended default.

| Question the skill would ask            | Answer and source                                                                                                                                                                                                                                                                                          |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What is this for, and who is it for?    | A short daily ritual and something to brag about for "Daily Dana", and the fastest wow for "Judge Jo" (`docs/product/experience.md`, personas). First ship criterion: a new visitor plays a daily run, sees the end-of-day summary and copies a share card, all on a phone (`experience.md`, Ship item 1). |
| What is a run and what is a round?      | A run is 7 rounds. A round is up to 30 seconds of drawing, one submit of the current top-1 guess (or a timeout that fails the round) and a dig (S5, S49, S57). One ranked run per player per day, then unlimited unranked practice (S5).                                                                   |
| Which day is "today"?                   | 00:00 UTC for everyone (A1).                                                                                                                                                                                                                                                                               |
| Which themes does a day get?            | 7 distinct themes from a deterministic shuffle of the catalogue, with no repeat until every eligible theme has been used and at most 2 shared classes between themes of one day (S61). An admin can override any date (S61, admin-console).                                                                |
| How does the guess work?                | `recognizeDoodle(strokes)` and `preloadRecognizer()` from [recognition-and-confirm](../recognition-and-confirm/requirements.md) (TRACKER T1). The screen shows only the overall top-1 guess, with no confidence floor (S60).                                                                               |
| What counts as a valid answer?          | The submitted label is in the round theme's class list (S60). Anything else, including a timeout with no submit, is a fail round that scores 0 m with no retry (S6, S51, S57).                                                                                                                             |
| Does the server check the CNN?          | No. The server stores the client-reported label and confidence unchecked (S8). The depth is a lookup of the reported label's fixed tier in the round's theme.                                                                                                                                              |
| How is rarity set?                      | Fixed in advance: one tier per class and theme from six tiers, Crumb 4 m to Moonstone 70 m, and points equal metres (S50).                                                                                                                                                                                 |
| What does the player see after a round? | The dig animation with the equipped tool, block by block down the layers, the tier badge and the metres; then "what others drew" (social info only). Failed rounds get the shake, scribble and "Nothing dug up" beat (S51).                                                                                |
| What happens after round 7?             | An end-of-day summary: the shaft with the 7 drawings at depth, total metres, the layer reached and a share card. There is no separate Results screen (S49).                                                                                                                                                |
| Can a player get help?                  | Yes. Power-ups may be used in the ranked run, one per round (S64, A29). The round timer pauses while the RedeemDialog is open and restarts at a full 30 s after a redeem. A run that used one is marked. The power-ups spec owns the economy.                                                              |
| Who may call it?                        | Guests, as anonymous Supabase users (TRACKER T3, T3c). Spending points needs a linked account (A4).                                                                                                                                                                                                        |
| What are the limits?                    | Daily submit 10/min per user, reads 120/min per user (TRACKER T4).                                                                                                                                                                                                                                         |
| What is kept, and for how long?         | Prompt row (date, 7 theme ids) forever; round rows keep strokes 30 days, label, tier and depth forever (`experience.md`, Data map; TRACKER T6).                                                                                                                                                            |
| Which parts do other specs own?         | Stroke format and canvas: canvas-engine. Schema, auth, base tRPC and the points ledger: platform. The CNN module and the submit button: recognition-and-confirm. Power-up prices, purchase and effects: power-ups. `AdSlot`: app-shell-and-comfort. The override screen: admin-console.                    |

## Requirements

### Requirement 1: One shared run per UTC date

**User story:** As a player, I want everyone to get the same 7 themes on the same day, so that our totals are comparable.

1. THE SYSTEM SHALL define "today" as the current date in UTC, written `YYYY-MM-DD`, and SHALL reset the run at 00:00 UTC.
2. THE SYSTEM SHALL give every player the same 7 themes in the same round order for the same date.
3. WHEN a day is requested that has no `daily_prompts` row THE SYSTEM SHALL create the row from the rotation (requirement 2), and two concurrent requests SHALL end with exactly one row.
4. WHEN a `daily_prompts` row already exists for a date THE SYSTEM SHALL return it unchanged, even if the rotation or the prompt data has since changed.
5. THE SYSTEM SHALL keep `daily_prompts` rows forever and SHALL change one only through the override or the clear of requirement 18.
6. THE SYSTEM SHALL number each day for display (`#12`) as the count of days from the launch date (inclusive, starting at 1) to that date.
7. THE SYSTEM SHALL let a player play rounds 1 to 7 of today's run in order, one ranked try per round, and SHALL let the player resume at the next unplayed round after a reload on the same UTC day.
8. WHEN all 7 rounds of the date are stored for the player THE SYSTEM SHALL show the end-of-day summary and a countdown to the next day instead of a round, and SHALL offer unranked practice.

### Requirement 2: Prompt data and rotation

**User story:** As a returning player, I want 7 fresh themes every day that do not repeat until I have seen them all, so that every day feels new and no day is seven versions of one idea.

1. THE SYSTEM SHALL ship the themes of `prompt-themes.md` section 1 as a typed, committed data module in `packages/shared/contract` (S39): id, pool (`main`, `spooky` or `wildcard`), mood, prompt text, difficulty, use (daily only, or daily and Ghost Room) and a class list in which every class carries its fixed tier (requirement 3).
2. THE SYSTEM SHALL keep every theme at 5 to 12 classes, with no duplicate class in a theme, no class from the exclude list of `prompt-themes.md` section 0, and every class present in the pretrained model's label list.
3. THE catalogue SHALL hold about 120 themes, and every usable class (the 345 model classes minus the 17 excluded) SHALL appear in at least one theme.
4. THE SYSTEM SHALL pick the 7 theme ids of a date with a pure function `scheduleForDate(date)` that reads no database and no clock, following the pools, day layout and cycles of `prompt-themes.md` section 2.
5. FOR ALL dates from `SCHEDULE_EPOCH` to 2040-12-31, `scheduleForDate` SHALL return the same result on every call (determinism).
6. FOR ALL dates, the 7 themes of the date SHALL be distinct, any two of them SHALL share at most `DAY_MAX_SHARED_CLASSES` (2) classes, and at most `DAY_MAX_HARD` (3) of them SHALL be hard.
7. FOR ALL pools, `scheduleForDate` SHALL report the pool and the cycle number of every slot, each cycle SHALL hold every theme of its pool exactly once, and every theme of a cycle SHALL appear on or before the first date that holds a theme of the next cycle (the S61 no-repeat rule).
8. FOR ALL themes, two dates that hold the same theme SHALL be more than `ROTATION_MIN_GAP_DAYS` (7) days apart.
9. WHEN the date falls on 25 to 31 October (UTC) THE SYSTEM SHALL fill rounds 6 and 7 from the `spooky` pool and rounds 1 to 5 from the `main` pool.
10. WHEN the date is the third Thursday of a calendar month and not in the spooky week THE SYSTEM SHALL fill round 7 from the `wildcard` pool, rounds 1 to 6 from the `main` pool, and SHALL mark the day as a challenge.
11. THE SYSTEM SHALL use `spooky` themes only in the spooky week and `wildcard` themes only on challenge days, unless an admin override names them (requirement 18).
12. IF `scheduleForDate` is called for a date before `SCHEDULE_EPOCH` (2026-01-01) or for an invalid date string, THEN it SHALL throw a `RangeError`.
13. THE SYSTEM SHALL expose, for each theme, whether it is allowed in a Ghost Room of a given player count, and SHALL refuse any theme with fewer than 8 classes for rooms of 3 or more players. The room spec decides how it uses this.
14. THE SYSTEM SHALL show the line "Quick, Draw! data CC BY 4.0" on the daily screen footer.
15. THE SYSTEM SHALL keep the 7 themes of a date and their order in the `daily_prompts` row as 7 theme ids, and SHALL read the class lists and tiers from the data module at request time.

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
4. THE SYSTEM SHALL build the rank list once, offline, by the pipeline of `prompt-themes.md` section 4: a word-frequency prior from the `wordfreq` word list, one language-model pass that ranks each theme, a team review pass, and a recognition filter that drops every class whose QuickDraw `recognized` rate is below `CLASS_MIN_RECOGNISED_RATE` (default 0.8).
5. THE SYSTEM SHALL commit the pipeline output as the data module of requirement 2.1 and SHALL never recompute a tier at runtime, in the browser, the server or the Worker.
6. IF the recognition filter leaves a theme with fewer than 5 classes THEN THE team SHALL review that theme by hand before the module is committed, and SHALL drop it from the module if it cannot be repaired.
7. WHEN the pipeline builds the module THE pipeline SHALL run the rotation from `SCHEDULE_EPOCH` to 2040-12-31 and SHALL fail when the `main` pool holds fewer than 70 themes, the `spooky` pool fewer than 14, the `wildcard` pool none, or any cycle needs more than `ROTATION_MAX_SALT` (20) tries.
8. THE SYSTEM SHALL show "% of players drew this" for a label only as social information and SHALL never use it in a tier, a depth or a point.
9. THE SYSTEM SHALL have unit tests prove that every class has a tier, every theme has at least one Crumb and one Moonstone, and tier is non-decreasing in rank (invariants).

### Requirement 4: The round

**User story:** As a player, I want a quick, clear 30-second round with a fair hint, so that I can play the whole run in a few minutes on my phone.

1. THE SYSTEM SHALL define the round length once as `ROUND_MS = 30000`, and every timer, copy line, story and test that names the round length SHALL derive it from `ROUND_MS`.
2. WHEN the player starts a round and the recogniser is ready THE SYSTEM SHALL show the round number (1 to 7) and the theme's prompt text, run a 3-2-1 countdown (one second per step) and then a drawing phase of `ROUND_MS`.
3. WHEN the player starts a round and the recogniser is still loading THE SYSTEM SHALL show the digging progress bar and start the countdown only after the recogniser is ready.
4. IF the recogniser fails to load THEN THE SYSTEM SHALL show an error state with a retry button and SHALL leave the round unused.
5. THE SYSTEM SHALL measure the drawing phase from monotonic timestamps, so that a throttled background tab still ends the round on time.
6. WHEN `ROUND_MS` of drawing time has elapsed with no submit THE SYSTEM SHALL end the round, lock the canvas and submit a null label with confidence 0 as a `timed_out` fail round, with no pick step and no extra time.
7. WHEN the player taps the "Bury it: <top guess>" button before zero THE SYSTEM SHALL end the round at once, lock the canvas and submit the top-1 label and confidence the button shows.
8. WHILE the drawing phase is active THE SYSTEM SHALL show the live overall top-1 guess, as recognition-and-confirm Requirement 3 says, with no confidence threshold.
9. WHILE the drawing phase is active THE SYSTEM SHALL keep the submit button visible with the states of recognition-and-confirm Requirement 6: "Draw something" (disabled) on an empty canvas, "Bury it: …" (disabled) until the first guess, and otherwise "Bury it: <top-1 label>" (enabled).
10. WHEN a round is abandoned (page closed or reloaded before it ends) THE SYSTEM SHALL record nothing for that round, and the player may start it again.
11. WHEN the player chooses practise after a ranked run THE SYSTEM SHALL run the same round with no submit call and no points, and SHALL label it unranked. A power-up used in practice still calls `powerups.use` with the `practice` context (requirement 17.10).
12. THE SYSTEM SHALL accept one submit per round: the first tap on the enabled button submits and every later tap is ignored. THE SYSTEM SHALL offer no "not this?" control, no alternatives list and no "none of these" control.
13. WHEN the player submits a top-1 label that is outside the round theme's class list THE SYSTEM SHALL still accept the submit, mark the label "off prompt" on the button, and the round SHALL fail with Outcome `off_theme`, 0 m, the fail feedback of requirement 15.5 and no retry.
14. WHEN the server returns the round result THE SYSTEM SHALL play the dig animation with the equipped tool to the new total depth (requirement 15), then show "what others drew" for the round's theme, then offer the next round or, after round 7, the end-of-day summary.
15. WHILE the round's prompt is shown (ready, countdown and drawing phases) THE SYSTEM SHALL show a "Things that count" list of every class of the round's theme, as player-readable words, in alphabetical order and with no tier.
16. WHILE the drawing phase is active and the top-1 label is in the "Things that count" list THE SYSTEM SHALL mark that entry as the current guess.
17. AT 375 px width THE SYSTEM SHALL keep the "Things that count" list behind one toggle under the round bar, so that the canvas, the timer and the submit button stay visible without scrolling.

### Requirement 5: Guess and validity

**User story:** As a player, I want a clear rule for what counts, so that a 0 m never feels random.

1. THE SYSTEM SHALL read the guess only through `recognizeDoodle(strokes)` and `preloadRecognizer` from `~/features/doodle-recognition` (TRACKER T1).
2. THE SYSTEM SHALL call a round valid (Outcome `confirmed`) exactly when the submitted label is in the round theme's class list (S60).
3. WHEN a submission arrives THE SYSTEM SHALL recompute validity on the server from the stored label and the round theme's class list, SHALL ignore any validity flag from the client, and SHALL never read the confidence to decide validity, tier or depth.
4. THE SYSTEM SHALL store the validity result, the tier and the depth with the round so that later changes to the prompt data never change past results.
5. THE SYSTEM SHALL treat a missing label (empty drawing or timeout) as invalid with Outcome `timed_out`, and a present label that is not in the class list as invalid with Outcome `off_theme`. THE SYSTEM SHALL derive the Outcome on the server and SHALL accept no Outcome from the client.

### Requirement 6: Submit a round

**User story:** As a player, I want each round saved once, even on a flaky connection, so that I never lose a round or play it twice by accident.

1. WHEN a player submits a round THE SYSTEM SHALL validate the input at the tRPC boundary: the drawing with the contract drawing schema, the date as `YYYY-MM-DD`, the round as an integer from 1 to 7, the label as null or a string of at most 64 characters matching `[A-Za-z0-9_-]+`, and the confidence as a number from 0 to 1, stored for stats only.
2. THE SYSTEM SHALL accept a submission for today's UTC date at any time, and for yesterday's UTC date only until 02:00 UTC today (the grace window). THE SYSTEM SHALL reject any other date, and yesterday's date after the window, with a `BAD_REQUEST` error. Acceptance: at 01:59:59 UTC a submission for yesterday is accepted; at 02:00:00 UTC it is rejected; at any time a submission for today is accepted and one for tomorrow or for two days ago is rejected. The server clock decides (requirement 13.5).
3. THE SYSTEM SHALL enforce one stored round per player, date and round number with a database unique constraint on those three columns (TRACKER T6).
4. WHEN a player submits a round already stored THE SYSTEM SHALL return the stored result unchanged and SHALL change nothing, so a retry after a dropped response is safe.
5. WHEN two submits of the same player, date and round run at the same time THE SYSTEM SHALL end with one stored round and one set of points.
6. THE SYSTEM SHALL store the round, look up its tier and depth in the fixed prompt data, and append the points in one database transaction, so that a failure leaves neither a round without points nor points without a round.
7. THE SYSTEM SHALL return the round result: date, day number, round, valid, outcome (`confirmed`, `timed_out` or `off_theme`), label, tier, metres for the round, total metres of the player's stored rounds for the date, layer, streak length, and the points awarded split into depth and streak bonus.
8. THE SYSTEM SHALL create the prompt row for the date if it does not exist yet (requirement 1.3) before storing a round.
9. WHEN a round is not valid THE SYSTEM SHALL store it with tier null, depth 0 and its label (null for a timeout), and SHALL still count it toward the streak.
10. THE SYSTEM SHALL write no counter row anywhere; fail rates per theme come from a count query over the stored round rows (S51).

### Requirement 7: Tier, depth and layer

**User story:** As a player, I want rarer answers to dig deeper and the metres to add up, so that the odd answer wins and the core feels like a jackpot.

1. THE SYSTEM SHALL set a valid round's depth to `TIER_METRES` of the fixed tier of the label in the round's theme, and an invalid round's depth to 0.
2. THE SYSTEM SHALL compute a player's total for a date as the sum of the stored depths of that date's rounds, with a maximum of `MAX_TOTAL_METRES` (490 m, seven Moonstones).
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
   | Candy Core  | 400 to 490      |

4. THE SYSTEM SHALL compare a total with the boundaries with integer arithmetic, so a total on a boundary lands in the same layer every time.
5. THE SYSTEM SHALL fix each round's tier and depth at submission time and store both, so that a result never changes after the fact.
6. THE SYSTEM SHALL guarantee that a rarer tier never digs less than a more common one, that the total equals the sum of the round depths, and that the layer is always the one that contains the total.
7. THE SYSTEM SHALL derive the layer from the total and never store it as the only record of a total.

### Requirement 8: Reads

**User story:** As a player, I want to see today's run, what others drew and my history, so that the dig feels worth sharing.

1. THE SYSTEM SHALL provide a read of today's run: date, day number, the 7 themes in round order with id, prompt text and class list (without tiers), the challenge flag, the time of the next day, and the player's own stored rounds so far with their results.
2. THE SYSTEM SHALL provide a read of "what others drew" for a date and a round: the theme id, the total number of valid answers and the top 8 labels by count with their counts and percentages, and the rest summed as "other", computed with a count query over the stored round rows of that date and round.
3. IF a player asks for "what others drew" of a round they have not submitted THEN THE SYSTEM SHALL reject the call with `FORBIDDEN`, so that the chart cannot be used to copy popular answers before drawing (A7 of this spec).
4. THE SYSTEM SHALL reject a "what others drew" request for a date after today with `BAD_REQUEST`.
5. THE SYSTEM SHALL provide the end-of-day summary read for a date the player has submitted all 7 rounds for: the 7 rounds with drawing, label, tier, metres and the power-up used in the round or null, total metres, layer, streak, `assisted`, and the percentage of players with a complete run that date whose total is lower than the player's (best effort, S8).
6. THE SYSTEM SHALL provide a history read: the player's own days, newest first, 30 by default and at most 100, each with date, total metres, layer, rounds played and `assisted`.
7. THE SYSTEM SHALL set `assisted` from the power-up use records of the player and date as the power-ups spec Requirement 10 defines, and SHALL never set it from a practice use.
8. WHEN a round's strokes are older than 30 days THE SYSTEM SHALL still return its label, tier and depth, and SHALL return no drawing.
9. THE SYSTEM SHALL provide a per-theme fail-rate query for the admin console (admin-console Requirement 3): for a date range, per theme and per class, the number of stored rounds, the number with 0 m, the share with a null label (timeouts) and the count of `off_theme` rounds, derived from the label and the theme.

### Requirement 9: Streaks

**User Story:** As a returning player, I want my streak counted for any ranked round, so that a 0 m round does not break it.

1. THE SYSTEM SHALL define a streak as the number of consecutive UTC dates, ending today or yesterday, on which the player has at least one stored round, valid or not.
2. WHEN the player has no stored round today and none yesterday THE SYSTEM SHALL report a streak of 0.
3. WHEN the player has a stored round yesterday but none yet today THE SYSTEM SHALL keep reporting yesterday's streak, so the home screen does not show 0 before the player has had a chance to play.
4. THE SYSTEM SHALL compute the streak from stored round dates, with no streak table.

### Requirement 10: Points

**User story:** As a player, I want my dig to earn points, so that I can spend them on power-ups and cosmetics.

1. WHEN a round is stored with a depth above 0 THE SYSTEM SHALL credit points equal to that depth in metres through `earnPlayPoints` (reason `daily`, `refKey` `<date>#<round>`), and for a 0 m round SHALL credit none (A33).
2. WHEN the first stored round of a date makes the streak a positive multiple of 7 THE SYSTEM SHALL also credit 50 points (reason `daily_streak`) for that date (A5 of this spec).
3. THE SYSTEM SHALL make each entry unique per player, reason and `refKey`, so a retry cannot award twice.
4. THE SYSTEM SHALL write entries only through `earnPlayPoints`, which calls the platform's ledger append function, and never edit or delete one.
5. THE credits SHALL count toward `DAILY_POINTS_CAP` (sponsor-and-cosmetics Requirement 5), and the round result SHALL report the points actually credited.

### Requirement 11: Share card

**User story:** As a player, I want to copy a card for my group chat that brags without spoiling, so that my friends can play fresh.

1. THE SYSTEM SHALL build the share text as one line: `OddSketch Daily Dig #<day number> · <total> m · <strip>`, where the strip holds one tier-coloured square per round in round order: Crumb 🟫, Pebble ⬜, Nugget 🟨, Crystal 🟦, Relic 🟧, Moonstone 🟪 and a fail round ⬛.
2. THE SYSTEM SHALL build the share image as a 1080×1350 PNG with the title and date at the top, the shaft with the 7 drawing thumbnails at their depths and tier dots in the middle, and the total with "Reached <layer>" at the bottom, plus the game link from the site URL (S65) in the footer (`motion-and-strata.md` section 5).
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
2. THE SYSTEM SHALL limit `daily.submit` to 10 calls per minute per user and every `daily` read to 120 calls per minute per user (TRACKER T4), through the platform's `limits.dailySubmit` and `limits.read` middleware from `src/server/api/rate-limit.ts`.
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
2. THE SYSTEM SHALL keep the rotation, tier lookup, layer, streak, share and round modules free of React, DOM and database imports so they run in the Node unit-test project and on the server.
3. THE SYSTEM SHALL provide the `/daily` page with the round (with its "Things that count" list, power-up button and submit button), dig, "what others drew" and end-of-day summary screens (`docs/product/ui-brief.md` screens 2 to 4b), built on canvas-engine's canvas and tool components. There is no separate Results screen.
4. THE SYSTEM SHALL play the dig as block-breaking with the equipped tool, block by block per layer, with the number of blocks set by the round's metres, and SHALL break the tool apart only when the total reaches the core (400 m); the beats, durations and tool quirks are those of `docs/design/motion-and-strata.md` section 3.
5. THE SYSTEM SHALL play the fail feedback of `motion-and-strata.md` section 4 for a 0 m round: a screen shake, a scribble crossing out the hole and "Nothing dug up".
6. THE SYSTEM SHALL let a tap anywhere skip a dig or fail animation to its end state.
7. THE SYSTEM SHALL show the end-of-day summary after round 7 with the shaft, the 7 drawings at their depths, the total in metres, the layer reached and the share and practise buttons, as `motion-and-strata.md` section 5 describes.
8. THE SYSTEM SHALL make every control keyboard reachable with an accessible name, announce the countdown and each round result to screen readers, and respect reduced motion with the reduced-motion versions of `motion-and-strata.md` (final state without movement).
9. THE SYSTEM SHALL phrase buttons as verbs ("Dig", "Bury it: <top guess>") and errors as what happened and what to do next (`ui-brief.md`, voice).
10. THE shaft view SHALL draw ground from 0 m down to `SHAFT_FLOOR_METRES` (`MAX_TOTAL_METRES` + 20) at every depth, width, height and theme, so that no sky or page colour ever shows below the surface.
11. THE shaft view SHALL show the Candy Core from 400 m to 490 m with its lava bubbles and lollipop crystals, and the giant glowing heart rock of `motion-and-strata.md` section 1 as the floor from 490 m to `SHAFT_FLOOR_METRES`, with no layer below it.
12. THE shaft camera SHALL keep the dig face in view and SHALL never scroll above the sky or below `SHAFT_FLOOR_METRES`. WHEN the view is taller than the whole shaft THE shaft view SHALL fill the space below the floor with the heart rock colour.
13. IN both Light and Dark, each stratum fill SHALL differ from the sky fill by a CIELAB ΔE76 of at least 15, and from each neighbouring stratum by at least 10, checked by a unit test over `packages/shared/tokens.ts`.
14. WHERE a ranked run is `assisted`, THE end-of-day summary SHALL show a "Dug with help" tag next to the total and next to the percentile line, and the power-up icon on each round that used one. The history list SHALL show the same tag on that date (S64).

### Requirement 16: Demo data

**User story:** As a judge opening the app on a fresh day, I want the day to already have answers, so that "what others drew" has numbers on my first play.

1. THE SYSTEM SHALL provide a seed script `scripts/seed-daily-demo.ts` that inserts fake stored rounds for fake players, for the 14 days before the recording day, and fake rounds for the recording day itself.
2. THE SYSTEM SHALL spread the recording day's fake answers across each round theme's class list with a long tail: a few common labels and several labels that hold under 5% of that round's valid answers.
3. THE SYSTEM SHALL mark every fake player by setting the platform's `players.is_seed = true`. Only the seed script writes `is_seed`; no `daily` procedure, service function or screen reads it. Removing seed data is the platform's `scripts/unseed.ts`.
4. THE SYSTEM SHALL write fake rounds only through the same insert path as real ones except for the player id, and SHALL never write points for them.
5. WHEN the script is run twice THE SYSTEM SHALL not duplicate rows.
6. THE SYSTEM SHALL let the same script set the recording day's themes through the override rule of requirement 18 (O2), before it inserts any round for that day.
7. THE script SHALL refuse to run (exit 1, nothing written) when `NODE_ENV` is `production` or `VERCEL_ENV` is `production` or `preview`, using the platform's guard in `scripts/unseed.ts` (platform 13.4).

### Requirement 17: Power-ups in the Daily

**User story:** As a Daily player, I want to redeem a power-up mid-round without losing drawing time, so that help never costs me the round.

1. WHILE the drawing phase is active and the round has no power-up yet THE round screen SHALL show the power-up button of the power-ups spec (Requirement 5), for linked and guest players alike.
2. WHEN the player picks a power-up and the shared `RedeemDialog` opens (shop-and-profile Requirement 10) THE round SHALL enter a `paused` phase in which time does not count, the canvas is locked and no inference runs.
3. WHEN the player cancels the dialog THE round SHALL return to drawing with the time left it had when the dialog opened (open question O7).
4. WHEN a power-up redeem succeeds THE round SHALL return to drawing with a fresh drawing time of the length the power-ups spec returns (`ROUND_MS`, or `ROUND_MS + EXTRA_TIME_MS` for Extra_Time in practice), counted from the moment of success.
5. WHILE a redeem is failing and the dialog stays open THE round SHALL stay paused.
6. THE round SHALL accept at most one successful power-up (A29), and the button SHALL read "Used" and be disabled afterwards. WHILE the player has no power-up uses left today (A35), the button SHALL read "No power-ups left today" and be disabled.
7. WHILE the round is paused THE submit button SHALL be disabled, and no timeout SHALL fire.
8. THE strokes drawn before the dialog opened SHALL stay on the canvas after it closes.
9. THE round reducer SHALL take time only from events, so that FOR ALL sequences of open, cancel and success events the drawing time used never exceeds `ROUND_MS` since the last restart (invariant).
10. WHEN the player presses Redeem THE client SHALL call `powerups.use` with the `ranked` context (date and round) in a ranked round and the `practice` context in practice, and SHALL map the power-ups hook callbacks `onOpen`, `onCancel` and `onApplied(roundMs)` to the reducer events `POWER_UP_OPEN`, `POWER_UP_CANCEL` and `POWER_UP_APPLIED`.

### Requirement 18: Admin override of a date

**User story:** As staff, I want to set the themes of a chosen date, so that a demo day or an event day shows the right themes.

1. THE SYSTEM SHALL provide a server function `overridePrompt(db, { date, themeIds, actorId })` that admin-console and the demo seed script call, and no `daily` procedure SHALL expose it.
2. THE function SHALL accept exactly 7 distinct theme ids that exist in the data module, from any pool, that pass the valid-day rules of requirement 2.6.
3. IF any player has a stored round for that date THEN THE function SHALL refuse the override with `CONFLICT` and change nothing.
4. WHEN the function accepts an override THE SYSTEM SHALL create or replace that date's `daily_prompts` row with the 7 ids in the given order, and SHALL set `challenge` to true exactly when one of them is a `wildcard` theme.
5. THE override SHALL change no other date's themes.
6. THE function SHALL accept any valid UTC date with no stored round, today and past dates included (S61). IF the date is not a valid UTC date, THEN THE function SHALL refuse it with `BAD_REQUEST`.
7. THE admin-console spec SHALL record each override and clear in its audit log; this spec writes no audit row.
8. THE SYSTEM SHALL provide `clearOverride(db, { date, actorId })`, which rewrites the date's row with the themes of `scheduleForDate(date)` under the checks of 18.3 and 18.6.
9. THE SYSTEM SHALL provide `scheduleView(db, { from, to })`, which returns per date the 7 theme ids (the stored row, else the rotation), `played` (true when any round of the date is stored) and `source`: `override` when a stored row differs from `scheduleForDate`, otherwise `rotation`.

### Requirement 19: Daily ad slots

**User story:** As the operator, I want the Daily to carry house and sponsor cards in its spare space, so that the game stays free without getting in the way of drawing.

1. THE `/daily` page SHALL render the shared `AdSlot` of app-shell-and-comfort in two named slots: `daily-side` in the right column at 1180 px and wider, and `daily-bottom` (shape `wide`) below the board at every width. The end-of-day summary keeps the `daily-summary` slot that app-shell-and-comfort places after the share button.
2. THE ad slots SHALL keep their fixed sizes from app-shell-and-comfort, so that loading or a missing ad never moves the canvas, the timer or the submit button.
3. AT widths under 1180 px THE page SHALL render no `daily-side` slot.
4. THE ad slots SHALL never sit between the canvas and the submit button, and SHALL never cover the canvas, the shaft or a dialog.
5. WHEN a slot gets no impression THE slot SHALL show the house card of adblock-monetisation (S30).

## Not doing

- Server-side validation of the CNN result or of the drawing's content (S8). A player who clears browser storage gets a new guest and a new run; accepted.
- The CNN module, model choice, vendored model files and the fake recogniser: recognition-and-confirm (TRACKER T1, T1b).
- The stroke format, limits, recorder, canvas and replay: canvas-engine.
- The `players`, `daily_prompts`, `daily_submissions` and ledger table definitions, auth, and base tRPC setup: platform.
- Power-up prices, purchase, payment order, peek doodles and hint content: power-ups. This spec owns only the round phases and the `assisted` display.
- `AdSlot` itself, its sizes and its house card: app-shell-and-comfort and adblock-monetisation.
- The override screen and its audit log: admin-console.
- Ghost-room use of the themes beyond the data and the rule in requirement 2.13: ghost-rooms owns room rules.
- Answering a Doodle Request beyond a link to the Draw tab on the summary: ad-bounties.
- Live rarity, outcome counters, class pools and admin class overrides (S39, S50).
- A ranked leaderboard screen. Any future leaderboard shows the same "Dug with help" mark (S64).
- Analytics events: a shared analytics task.

## Requirements on the platform schema

This spec does not define tables. It needs the following from the platform spec:

- `players`: a row for every signed-in user, anonymous or linked, created before the first daily call.
- `daily_prompts`: one row per UTC date (primary key), with the 7 theme ids in round order and a challenge flag, kept forever, updated only by `overridePrompt`.
- `daily_submissions`: one row per round, unique on (player, date, round); round (1 to 7), label (nullable), confidence, valid flag, tier (nullable, 1 to 6), depth in whole metres, strokes (nullable JSON, cleared after 30 days), created time. Row-level security on with no public policies (TRACKER T6).
- Indexes: one that serves "count valid rounds of a date and round grouped by label"; one that serves the per-theme fail-rate query (date, round); the unique (player, date, round) index also serves the streak, summary, history and override reads.
- Points ledger: `earnPoints` from `~/features/points`, unique on (player, reason, `ref_key`), doing nothing on a repeat.
- The power-ups `power_up_uses` table and its ranked-date read (power-ups design, "Dug with help data").
- A `TOO_MANY_REQUESTS` error that carries `data.retryAfterSeconds` (platform 5.4).
- The `daily` router stub at `src/features/daily-dig/server/router.ts`, a guest-level procedure and the `limits.<class>` middleware from `src/server/api/rate-limit.ts`.
- No class-pool table, no outcome-counter table and no `daily.labelRarity` route.

## Open questions and assumptions

### Open questions

Each has a recommended default that this spec already follows. None blocks drafting.

- **O1. Launch date.** `LAUNCH_DATE` stays `"2026-12-04"` (the Kiroween deadline) until a deploy date exists. It sets only the day number; the rotation starts at `SCHEDULE_EPOCH` (2026-01-01).
- **O2. Spooky week in the demo.** The spooky week falls before judging, so the demo seed sets the recording day's themes with the override rule, for example five spooky and two main themes. No runtime flag.
- **O3. Recognition filter size.** Default `CLASS_MIN_RECOGNISED_RATE` 0.8. If the filter leaves fewer than 70 `main` themes or 14 `spooky` themes, lower it to 0.7 and rerun the pipeline.
- **O4. Class list source for tests.** The theme tests import the 345 names from the contract model label list once it exists, and from `src/features/daily-dig/fixtures/class-names.ts` until then.
- **O5. Tiers in the client bundle.** The data module holds tiers, and rooms need them in the Worker, so the browser can read them. Accepted: `daily.today` returns class lists without tiers, and points buy only in-game items (S17).
- **O6. Spooky and wildcard themes under S61.** Default: each runs its own no-repeat pool, used only in the spooky week (rounds 6 and 7) and on challenge days (round 7). The owner may prefer spooky themes in the main pool all year.
- **O7. Cancelled power-up dialog.** Default: the timer resumes from where it paused (power-ups PU2).
- **O8. Assisted runs in "Deeper than X% of diggers".** Default: they count in the figure like any run. The share card shows no mark.
- **O9. Override after play.** Default: refused once any round of the date is stored, so a played day never changes.
- **O10. Day balance.** Default: at most 3 hard themes a day; moods are not balanced within a day.
- **O11. Hint list order.** Default: alphabetical, so the list never hints at the tiers.

### Assumptions

- **A1. Depth is fixed at submit time.** Points equal metres and must not change afterwards, so the round stores its tier and depth. The "what others drew" chart stays live.
- **A2. The core is a jackpot.** Seven Moonstones give 490 m; the core starts at 400 m. A typical day lands in layers 3 to 6.
- **A3. Boundary totals belong to the deeper layer.** The layer table shares its edge metres, so the rule picks the deeper one.
- **A4. Yesterday's date is accepted until 02:00 UTC.** `YESTERDAY_GRACE_END_UTC_HOUR = 2`.
- **A5. Streak bonus.** 50 points once on the date whose first stored round makes the streak a positive multiple of 7.
- **A6. Share strip emoji.** Brown, grey, yellow and teal squares from `motion-and-strata.md` section 5; Relic 🟧, Moonstone 🟪 and the fail square ⬛ are ours.
- **A7. "What others drew" is gated on having played that round.** It costs one check and removes the cheapest way to copy popular answers.
- **A8. Guests use the same procedures as linked players.** `daily.*` needs a session, not a linked account.
- **A9. A round abandoned mid-way is not recorded.** The server has no round state (S8).
- **A10. The round timer starts when the countdown ends**, not at the first stroke.
- **A11. Any stored round keeps the streak.**
- **A12. The wildcard replaces round 7 only.** A challenge day still has 6 `main` themes.

### Postponed

- **P1. Component tests (`*.test.tsx`) for the daily screens.** Screens are checked by the click-through and axe steps of `tasks-frontend.md` and through the pure modules they call.
