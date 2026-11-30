# Requirements: daily-dig

Pillar 1, the solo daily loop: one shared prompt per day, a 20-second round, an in-browser guess the player confirms, a rarity-based depth, a spoiler-free share card, streaks and the `daily` tRPC router. Prompt content lives in `.kiro/specs/daily-dig/prompt-themes.md`.

## Brainstorm record

The brainstorming skill asks the owner questions one at a time. This draft could not ask, so each question is answered from the project's own documents. Anything those documents do not decide is in "Open questions and assumptions" at the end, with a recommended default.

| Question the skill would ask              | Answer and source                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| What is this for, and who is it for?      | A one-minute ritual and something to brag about for "Daily Dana", and the fastest wow for "Judge Jo" (`docs/product/experience.md`, personas). First ship criterion: a new visitor plays a daily round, sees a dig result and copies a share card, all on a phone (`experience.md`, Ship item 1).                                                                                                                                                |
| What is one round?                        | 20 seconds, one ranked try per player per day, unlimited unranked practice afterwards (`decisions.md` S5). 3-2-1 countdown, auto-submit at zero, early submit allowed (`game-design.md`, Daily Dig loop steps 1 and 2).                                                                                                                                                                                                                          |
| Which day is "today"?                     | 00:00 UTC for everyone (`decisions.md` A1).                                                                                                                                                                                                                                                                                                                                                                                                      |
| How does the guess work?                  | In-browser function call `recognizeDoodle(pixels: ImageData): Promise<{label, confidence}[]>`, best first, plus `preloadRecognizer()` (TRACKER T1). The live display shows only the top-1 guess. [recognition-and-confirm](../recognition-and-confirm/requirements.md) owns the throttle, the confirm step and the thresholds. The model is not chosen yet (T1b, Open), so this spec depends only on that contract.                              |
| What counts as a valid answer?            | The confirmed label is inside the day's class list and its confidence is at least `CONFIRM_CONFIDENCE_MIN` (0.10; recognition-and-confirm Requirement 5.9). An off-category or unrecognised drawing scores 0 with no retry (S6).                                                                                                                                                                                                                 |
| Does the server check the CNN?            | No. The server stores the client-reported label and confidence unchecked; rarity is best-effort (`decisions.md` S8).                                                                                                                                                                                                                                                                                                                             |
| How is rarity computed?                   | Share of today's valid submissions with the same label; lower share, deeper burial (`game-design.md`, Rarity and depth). No tally table: a count query over `daily_submissions` with an index on date and label (TRACKER T6).                                                                                                                                                                                                                    |
| What is depth worth?                      | Depth in metres equals daily points. Streak bonus +50 per 7-day streak (`game-design.md`, Points economy).                                                                                                                                                                                                                                                                                                                                       |
| What does the player see after the round? | Drawing, AI label, share %, dig animation down the strata, depth in metres, "what others drew" chart, share button, practise and bounty buttons (`ui-brief.md` screen 3).                                                                                                                                                                                                                                                                        |
| What is the share card?                   | Text first, image optional, never names the label (`game-design.md`, Share card).                                                                                                                                                                                                                                                                                                                                                                |
| What is a streak?                         | Consecutive days with a ranked submission; a 0-point fail keeps the streak (`game-design.md`, Streaks).                                                                                                                                                                                                                                                                                                                                          |
| Who may call it?                          | Guests, as anonymous Supabase users (TRACKER T3, T3c: "daily ... guest").                                                                                                                                                                                                                                                                                                                                                                        |
| What are the limits?                      | Daily submit 10/min per user, reads 120/min per user (TRACKER T4).                                                                                                                                                                                                                                                                                                                                                                               |
| What is kept, and for how long?           | Prompt (date, category, class list) forever; submission strokes 30 days, label and depth forever (`experience.md`, Data map; TRACKER T6).                                                                                                                                                                                                                                                                                                        |
| What do the prompts look like?            | Many small themed categories of 5 to 12 DoodleNet classes, rotated daily; only abstract or vague classes are excluded (TRACKER T13). The day's class list is the category's classes not used in the last 14 days (S39). Content and the 30-day rotation are in `prompt-themes.md`.                                                                                                                                                               |
| What happens in the failure cases?        | Model still loading, model load failure, offline at submit, already played, unrecognised drawing (`experience.md`, F1 table).                                                                                                                                                                                                                                                                                                                    |
| Which parts do other specs own?           | Stroke format, drawing limits, recorder, canvas and the pixel buffer: canvas-engine (`.kiro/specs/canvas-engine/requirements.md`, requirements 4, 5 and 10). Schema, auth, base tRPC and the points ledger: platform (planned). The CNN module: doodle-recognition (planned). The confirm step, class pool and outcomes: [recognition-and-confirm](../recognition-and-confirm/requirements.md). This spec imports them and never redefines them. |

## Requirements

### Requirement 1: One shared prompt per UTC date

**User story:** As a player, I want everyone to get the same prompt on the same day, so that my rarity means something against other players.

1. THE SYSTEM SHALL define "today" as the current date in UTC, written `YYYY-MM-DD`.
2. THE SYSTEM SHALL give every player the same prompt for the same date: the same theme id, prompt text and class list.
3. WHEN a prompt is requested for a date that has no `daily_prompts` row THE SYSTEM SHALL create the row from the schedule (requirement 2), and two concurrent requests SHALL end with exactly one row.
4. WHEN a `daily_prompts` row already exists for a date THE SYSTEM SHALL return it unchanged, even if the schedule or the theme data has since changed, so that a day's class list is fixed forever.
5. THE SYSTEM SHALL keep `daily_prompts` rows forever.
6. THE SYSTEM SHALL number each day for display (`#12`) as the count of days from the launch date (inclusive, starting at 1) to that date.

### Requirement 2: Prompt schedule and themes

**User story:** As the team, I want a deterministic, fair rotation of themed prompts, so that every day is fresh and nobody gets two unfair days in a row.

1. THE SYSTEM SHALL ship the 65 themes of `prompt-themes.md` as typed data: id, mood, prompt text, class list, difficulty and use (daily only, or daily and Ghost Room).
2. THE SYSTEM SHALL keep every theme at 5 to 12 classes, with no duplicate class in a theme, no class from the exclude list (17 classes in `prompt-themes.md` section 0), and every class present in the DoodleNet class list.
3. THE SYSTEM SHALL pick the prompt for a date as a pure function of that date: the same date always gives the same theme.
4. WHEN no override applies THE SYSTEM SHALL pick the day's category from the 30-day rotation table in `prompt-themes.md` section 2, indexed by days since the launch date modulo 30.
5. THE SYSTEM SHALL keep the rotation's 30 themes distinct, never put two themes of the same mood on consecutive days (including day 30 to day 1), and never put two themes with the same id prefix less than 3 days apart (including across the wrap).
6. WHEN the date falls on 25 to 31 October (UTC) THE SYSTEM SHALL use the spooky themes in `prompt-themes.md` section 2 (Haunted-week column) instead of the rotation. Default (conductor, changeable): one week of Haunted prompts around 31 October.
7. WHEN the date is the third Thursday of a calendar month and no Haunted override applies THE SYSTEM SHALL use a wildcard (unfair) theme instead of the rotation, choosing among bdy-limbs, shp-shapes, shp-wiggle and veh-jam by month, and SHALL mark the prompt as a challenge. THE SYSTEM SHALL never use a wildcard theme on any other day. Default (conductor, changeable): wildcard themes appear at most once a month.
8. THE SYSTEM SHALL expose, for each theme, whether it is allowed in a Ghost Room of a given player count, and SHALL refuse any theme with fewer than 8 classes for rooms of 3 or more players. Default (conductor, changeable): theme sets under 8 classes stay out of rooms with 3 or more players. The room spec decides how it uses this; the spooky themes marked DG (spk-storm, spk-witch, spk-trick) stay available to rooms all month.
9. THE SYSTEM SHALL show the line "Quick, Draw! data CC BY 4.0" on the daily screen footer.
10. WHEN the prompt row for a date is created THE SYSTEM SHALL set its class list to the chosen category's classes that appear in no `daily_prompts` class list of the previous `RECENT_DAYS_NO_REPEAT` (14) dates and whose status in `class_pool` is not `retired` (constants and statuses: [recognition-and-confirm](../recognition-and-confirm/requirements.md) Requirement 4).
11. THE SYSTEM SHALL treat a category as eligible only when that list holds at least 5 classes, and WHEN the scheduled category is not eligible THE SYSTEM SHALL try the next category in the rotation, up to the whole rotation.
12. IF no category is eligible, or `class_pool` is empty or unreadable, THEN THE SYSTEM SHALL build the list from `FALLBACK_CLASSES` as recognition-and-confirm Requirement 4.21 says, and SHALL name the prompt `fallback`.
13. THE SYSTEM SHALL pick the same class list for the same date, stored pool and stored history, and SHALL fix it in the row (requirement 1.4).

### Requirement 3: The round

**User story:** As a player, I want a quick, clear 20-second round, so that I can play in a minute on my phone.

1. WHEN the player starts a round and the recogniser is ready THE SYSTEM SHALL run a 3-2-1 countdown (one second per step) and then a 20-second drawing phase.
2. WHEN the player starts a round and the recogniser is still loading THE SYSTEM SHALL show the digging progress bar and start the countdown only after the recogniser is ready.
3. IF the recogniser fails to load THEN THE SYSTEM SHALL show an error state with a retry button and SHALL leave the daily try unused.
4. THE SYSTEM SHALL measure the 20 seconds from monotonic timestamps, so that a throttled background tab still ends the round on time.
5. WHEN the 20 seconds have elapsed THE SYSTEM SHALL end the round and show the confirm step (criterion 13).
6. WHEN the player presses submit before zero THE SYSTEM SHALL end the round at once and show the confirm step.
7. WHILE the drawing phase is active THE SYSTEM SHALL show the live top-1 guess (one label with its confidence) at most every `INFERENCE_INTERVAL_MS`, only when the strokes changed and never while a run is pending, as [recognition-and-confirm](../recognition-and-confirm/requirements.md) Requirement 2 says.
8. WHEN the round ends THE SYSTEM SHALL run the recogniser once on the final drawing and use that result, not the last live guess, for the confirm step.
9. WHEN the drawing is empty at the end of the round THE SYSTEM SHALL skip the confirm step and submit a null label with the outcome `timed_out`, as an unrecognised answer.
10. WHEN a round is abandoned (page closed or reloaded before it ends) THE SYSTEM SHALL record nothing, and the player may start again.
11. WHEN the player has already submitted today THE SYSTEM SHALL show today's result and a countdown to the next prompt instead of the round.
12. WHEN the player chooses practise after a ranked result THE SYSTEM SHALL run the same round with no server call and no points, and SHALL label it unranked.
13. WHEN the round ends with a non-empty drawing THE SYSTEM SHALL show the confirm step of recognition-and-confirm Requirement 5: one tap confirms the top-1 label, "not this?" shows the other two guesses with confidence at least `CONFIRM_CONFIDENCE_MIN`, and "none of these" is offered.
14. WHEN the player confirms or picks "none of these" THE SYSTEM SHALL submit the chosen label (null for "none of these"), its confidence and the outcome (requirement 5.1).

### Requirement 4: Guess and validity

**User story:** As a player, I want a clear rule for what counts, so that a 0 never feels random.

1. THE SYSTEM SHALL read the guess only through `recognizeDoodle` and `preloadRecognizer` (TRACKER T1), and SHALL call it as `recognizeDoodle(strokesToImageData(strokes))`, where `strokesToImageData(strokes): ImageData` is exported by canvas-engine.
2. THE SYSTEM SHALL call a submission valid only when the confirmed label is in the day's class list and its confidence is at least `CONFIRM_CONFIDENCE_MIN` (0.10), the constant exported by the contract package and never redefined here.
3. WHEN a submission arrives THE SYSTEM SHALL recompute validity on the server from the stored label, confidence and the day's class list, and SHALL ignore any validity flag from the client.
4. THE SYSTEM SHALL store the validity result with the submission so that later changes to the threshold or the class list never change past results.
5. THE SYSTEM SHALL treat a missing label (empty drawing, or "none of these") as invalid.

### Requirement 5: Submit

**User story:** As a player, I want one ranked try per day that survives a flaky connection, so that I never lose my round or play it twice by accident.

1. WHEN a player submits THE SYSTEM SHALL validate the input at the tRPC boundary: the drawing with canvas-engine's shared drawing schema (one place, TRACKER T2), the date as `YYYY-MM-DD`, the label as null or a string of at most 64 characters matching `[A-Za-z0-9_-]+`, the confidence as a number from 0 to 1, and the outcome as `confirmed`, `timed_out` or `rejected` (recognition-and-confirm Requirement 4.6). A null label is allowed only with `timed_out` or `rejected`, and a label only with `confirmed` or `rejected`.
2. THE SYSTEM SHALL accept a submission for today's UTC date at any time, and for yesterday's UTC date only until 02:00 UTC today (the grace window). WHEN the server clock is at or after 02:00 UTC THE SYSTEM SHALL accept only today's date. THE SYSTEM SHALL reject any other date, and yesterday's date after the window, with a `BAD_REQUEST` error. Acceptance: at 01:59:59 UTC a submission for yesterday is accepted; at 02:00:00 UTC it is rejected; at any time a submission for today is accepted and one for tomorrow or for two days ago is rejected. The server clock decides (requirement 12.5). Assumption A4.
3. THE SYSTEM SHALL enforce one submission per player and date with a database unique constraint on player and date (TRACKER T6).
4. WHEN a player submits for a date they have already submitted THE SYSTEM SHALL return the stored result unchanged and SHALL change nothing, so a retry after a dropped response is safe.
5. WHEN two submits from the same player and date run at the same time THE SYSTEM SHALL end with one stored submission and one set of points.
6. THE SYSTEM SHALL store the submission, compute rarity and depth, and append the points in one database transaction, so that a failure leaves neither a submission without points nor points without a submission.
7. THE SYSTEM SHALL return the player's result: date, day number, valid, label, depth in metres, stratum, share (percent of valid answers that day), streak length, and points awarded split into depth and streak bonus.
8. THE SYSTEM SHALL create the prompt row for the date if it does not exist yet (requirement 1.3) before storing a submission.
9. WHEN the recogniser result is not valid THE SYSTEM SHALL store the submission with depth 0 and SHALL still count it toward the streak.
10. WHEN a first submission carries a label THE SYSTEM SHALL increment the matching counter of `class_outcomes_daily` for that label and the submission date in the same transaction, store no player id with it, and keep the reported outcome unchecked (decisions S8).
11. WHEN a submission carries no label (empty canvas, or "none of these") THE SYSTEM SHALL write no `class_outcomes_daily` row.
12. WHEN a repeat submission returns the stored result (criterion 4) THE SYSTEM SHALL change no outcome counter.

### Requirement 6: Rarity and depth

**User story:** As a player, I want rarer answers to bury deeper, so that the odd answer wins.

1. THE SYSTEM SHALL compute rarity as the share of that date's valid submissions that carry the same label, counting the player's own submission, using a count query over `daily_submissions` filtered by date and validity (TRACKER T6, no tally table).
2. THE SYSTEM SHALL map a share to a stratum and a depth band as in the table below. A share on a boundary belongs to the deeper stratum.

   | Share of the day's valid answers | Stratum         | Depth band (m) |
   | -------------------------------- | --------------- | -------------- |
   | above 30%                        | Lawn            | 0 to 10        |
   | above 15% up to 30%              | Topsoil         | 10 to 50       |
   | above 5% up to 15%               | Grave row       | 50 to 150      |
   | above 2% up to 5%                | Catacombs       | 150 to 400     |
   | above 0.5% up to 2%              | Fossil layer    | 400 to 900     |
   | 0.5% or less                     | Molten core     | 900 to 1000    |
   | invalid                          | Lost in the fog | 0              |

3. THE SYSTEM SHALL set depth by linear interpolation inside the band, from the band's top at its upper share bound to the band's bottom at its lower share bound, rounded to whole metres. For the Lawn the share runs from 100% (0 m) to 30% (10 m); for the Molten core from 0.5% (900 m) to 0% (1000 m).
4. THE SYSTEM SHALL compare shares with integer arithmetic on counts (`count * 100` against `bound * total`), never floating point, so a boundary share lands in the same stratum every time.
5. THE SYSTEM SHALL guarantee that depth never decreases as the share falls: for any two valid answers, the one with the lower or equal share has depth greater than or equal to the other's.
6. THE SYSTEM SHALL guarantee that depth always lies inside the band of the stratum it is reported with, and that an invalid answer has depth 0 and stratum Lost in the fog.
7. THE SYSTEM SHALL fix the depth and the stratum at submission time and store both (the platform's `daily_submissions.stratum` column), so a result never changes after the fact and is never rebuilt from the depth, while the "what others drew" chart stays live. Bands share their edge metre (10, 50, 150, 400, 900), so a depth alone does not name its stratum.
8. THE SYSTEM SHALL count only valid submissions, so invalid answers neither change anyone's share nor appear in the chart.

### Requirement 7: Result and reads

**User story:** As a player, I want to see my result, what others drew, and my history, so that the dig feels worth sharing.

1. THE SYSTEM SHALL provide a read of today's prompt: date, day number, theme id, prompt text, class list, challenge flag, the time of the next prompt, and the player's own result if they have already submitted.
2. THE SYSTEM SHALL provide a read of "what others drew" for a date: the total number of valid answers and the top 8 labels by count with their counts, and the rest summed as "other".
3. IF a player asks for the chart of a date they have not submitted for THEN THE SYSTEM SHALL reject the call with `FORBIDDEN`, so that the chart cannot be used to copy popular answers before playing. Assumption A7.
4. THE SYSTEM SHALL reject a chart request for a date after today with `BAD_REQUEST`.
5. THE SYSTEM SHALL provide a history read: the player's own submissions, newest first, 30 by default and at most 100, each with date, label, depth and stratum.
6. WHEN a submission's strokes are older than 30 days THE SYSTEM SHALL still return its label and depth, and SHALL return no drawing.

### Requirement 8: Streaks

**User story:** As a returning player, I want my streak counted for any ranked try, so that a 0 does not break it.

1. THE SYSTEM SHALL define a streak as the number of consecutive UTC dates, ending today or yesterday, on which the player has a submission, valid or not.
2. WHEN the player has no submission today and none yesterday THE SYSTEM SHALL report a streak of 0.
3. WHEN the player has a submission yesterday but not yet today THE SYSTEM SHALL keep reporting yesterday's streak, so the home screen does not show 0 before the player has had a chance to play.
4. THE SYSTEM SHALL compute the streak from `daily_submissions` dates, with no streak table.

### Requirement 9: Points

**User story:** As a player, I want my dig to earn points, so that I can spend them on cosmetics.

1. WHEN a submission is stored THE SYSTEM SHALL append one points-ledger entry equal to the depth in metres (reason `daily`), unless the depth is 0, in which case it SHALL append none.
2. WHEN the streak after a submission is a positive multiple of 7 THE SYSTEM SHALL also append a 50-point entry (reason `daily_streak`) for that date. Assumption A5: one bonus per completed 7-day run, counted by the streak length.
3. THE SYSTEM SHALL make each entry unique per player, reason and date, so a retry cannot award twice.
4. THE SYSTEM SHALL write entries only through the platform's ledger append function and never edit or delete one.

### Requirement 10: Share card

**User story:** As a player, I want to copy a card for my group chat that brags without spoiling, so that my friends can play fresh.

1. THE SYSTEM SHALL build the card as three lines of plain text: `OddSketch #<day number> ⛏ <depth> m — <stratum>`, a strip of one emoji per stratum reached, and the app URL.
2. THE SYSTEM SHALL build the strip from the strata from Lawn down to the player's stratum: Lawn 🟩, Topsoil 🟫, Grave row 🟫, Catacombs ⬛, Fossil layer 🦴, Molten core 🔥 (Assumption A6: the example in `game-design.md` shows 🟩🟫🟫⬛🦴 for the Fossil layer; the Molten core emoji is new). A Lost in the fog result shows a single 🌫.
3. THE SYSTEM SHALL never include the label, the prompt text, the theme id or the class list in the card, for any input.
4. WHEN the player presses the share button THE SYSTEM SHALL copy the card text to the clipboard and confirm it with a toast; WHEN copying fails THE SYSTEM SHALL show the text in a selectable box.
5. THE SYSTEM SHALL work for a 0 m result: "Lost in the fog" still produces a card.
6. THE SYSTEM SHALL build the card from the stored result only, with no server call.

### Requirement 11: Failure handling

**User story:** As a player on a bad connection, I want my round kept, so that a dropped signal does not cost me my ranked try.

1. WHEN a submit fails because the player is offline or the server is unreachable THE SYSTEM SHALL keep the drawing, label, confidence, outcome and date in local storage and retry on reconnect and on the next page load.
2. WHEN a stored pending submission is for a date the server would no longer accept (requirement 5.2) THE SYSTEM SHALL discard it. The client discards a pending submission for any date before today once the UTC clock is at or after 02:00; the server's `BAD_REQUEST` is authoritative.
3. WHEN a pending submission finally succeeds THE SYSTEM SHALL clear it and show the result.
4. WHEN the server answers with a rate-limit error THE SYSTEM SHALL wait for the `retryAfterSeconds` it returns and retry, and SHALL keep the pending submission meanwhile.
5. IF the server rejects a submission as invalid input (`BAD_REQUEST`) THEN THE SYSTEM SHALL discard the pending submission and show an error that says what to do next.

### Requirement 12: Access, rate limits and privacy

**User story:** As the operator, I want guests to play without friction and abuse to stay cheap, so that the demo works with no sign-in.

1. THE SYSTEM SHALL let any signed-in player, including an anonymous guest, call every `daily` procedure (TRACKER T3c), and SHALL reject a caller with no session with `UNAUTHORIZED`.
2. THE SYSTEM SHALL limit `daily.submit` to 10 calls per minute per user and every `daily` read to 120 calls per minute per user (TRACKER T4), through the platform's `limits.dailySubmit` and `limits.read` middleware from `src/server/api/rate-limit.ts`. The platform owns the limit set; this spec builds no limiter of its own.
3. WHEN a limit is exceeded THE SYSTEM SHALL answer `TOO_MANY_REQUESTS` with `retryAfterSeconds`.
4. THE SYSTEM SHALL never return another player's id, handle or drawing from any `daily` procedure.
5. THE SYSTEM SHALL read the date from the server clock for "today", never from the client.

### Requirement 13: Retention

**User story:** As the operator, I want old drawings deleted, so that storage stays small and the retention promise holds.

1. THE SYSTEM SHALL rely on the platform's `runRetention` (platform spec, design section 8.1) to clear the `strokes` of `daily_submissions` older than 30 days while keeping the row, label, confidence and depth forever (TRACKER T6). This spec adds no cleanup function and no cron route of its own.
2. THE SYSTEM SHALL keep working when `strokes` is null: no `daily` procedure reads the strokes of another player, and none fails on a row whose strokes were cleared.

### Requirement 14: All-time label rarity for rooms

**User story:** As the rooms developer, I want a label's all-time rarity, so that a room answer's rarity bonus can use daily data.

1. THE SYSTEM SHALL provide `daily.labelRarity` taking up to 8 labels and returning, for each, its share of all valid daily submissions of all dates, from 0 to 1, and `null` (not 0) for a label with no stored valid submission, so that ghost-rooms gives no bonus for an unknown label.
2. THE SYSTEM SHALL count per label across all themes and dates, never per theme. Default (conductor, changeable): rarity per label, global.
3. THE SYSTEM SHALL leave the scaling to a 0 to 200 bonus to the ghost-rooms spec (`game-design.md`, Room points).

### Requirement 15: Frontend contract and screens

**User story:** As the frontend developer, I want clear exports and screens, so that I can build the pages on them.

1. THE SYSTEM SHALL export the pure modules, types and zod schemas from `src/features/daily-dig/index.ts` (planned), and other features SHALL import them only from `~/features/daily-dig`.
2. THE SYSTEM SHALL keep the schedule, themes, rarity, validity, streak, share and round modules free of React, DOM and database imports so they run in the Node unit-test project and on the server.
3. THE SYSTEM SHALL provide the `/daily` page with the round, result and already-played screens (`docs/product/ui-brief.md` screens 2 to 4), built on canvas-engine's canvas and tool components.
4. THE SYSTEM SHALL make every control keyboard reachable with an accessible name, announce the countdown and the final result to screen readers, and respect reduced motion by showing the final dig depth without the animation (`experience.md`, accessibility).
5. THE SYSTEM SHALL phrase buttons as verbs ("Dig", "Bury it") and errors as what happened and what to do next (`ui-brief.md`, voice).

### Requirement 16: Demo data

**User story:** As a judge opening the app on a fresh day, I want the day to already have answers, so that my first play can bury deep instead of landing on the Lawn.

1. THE SYSTEM SHALL provide a seed script `scripts/seed-daily-demo.ts` (planned) that inserts fake past `daily_submissions` for fake players, for the 14 days before the recording day, and fake submissions for the recording day itself.
2. THE SYSTEM SHALL spread the recording day's fake answers across the day's class list with a long tail: a few common labels and several labels that hold under 2% of the day's valid answers, so that players can reach Catacombs, Fossil layer and Molten core.
3. THE SYSTEM SHALL mark every fake player by setting the platform's `players.is_seed = true` (a column the platform spec adds in its own migration). Only the seed script writes `is_seed`; no `daily` procedure, service function or screen reads it. Removing seed data is the platform's `scripts/unseed.ts`, not this script.
4. THE SYSTEM SHALL write fake submissions only through the same insert path as real ones except for the player id, and SHALL never write points for them.
5. WHEN the script is run twice THE SYSTEM SHALL not duplicate rows.
6. THE SYSTEM SHALL let the same script insert the spooky `daily_prompts` row for the recording day (O2).
7. THE script SHALL refuse to run (exit 1, nothing written) when `NODE_ENV` is `production` or `VERCEL_ENV` is `production` or `preview`, using the platform's guard in `scripts/unseed.ts` (platform 13.4).

## Not doing

- Server-side validation of the CNN result or of the drawing's content. Decision S8: the label is stored unchecked. A player who clears browser storage gets a new guest and a new try; accepted.
- The CNN module, model choice, vendored model files and the fake recogniser: doodle-recognition (TRACKER T1, T1b).
- The stroke format, limits, recorder, canvas and replay: canvas-engine. This spec only calls its exported schema and `strokesToImageData`.
- The `players`, `daily_prompts`, `daily_submissions` and ledger table definitions, auth, and base tRPC setup: platform. This spec lists only its requirements on them.
- Ghost-room use of themes beyond the data and the two rules in requirements 2.8 and 14: ghost-rooms owns room rules.
- An image share card, social posting and deep links. Text only for now (`game-design.md`: "image optional").
- Ad bounty entry beyond a link button on the result screen: ad-bounties.
- Sounds, skin and the dig animation art: the Haunted skin and SFX tasks (`hackathon-plan.md`, day 7). This spec requires only that the animation can be skipped.
- Shop, cosmetics and frames.
- Leaderboards. Not in `game-design.md` for the daily.
- Analytics events (`experience.md` lists "play, share"): a shared analytics task, not this spec.

## Requirements on the platform schema

This spec does not define tables. It needs the following from the platform spec (planned):

- `players`: a row for every signed-in user, anonymous or linked, created before the first daily call (the caller's `ctx` gives the player id and whether the user is anonymous).
- `daily_prompts`: one row per UTC date (primary key), with theme id, prompt text, a challenge flag, and the class list, kept forever.
- `class_outcomes_daily` and `class_pool`, as recognition-and-confirm Requirement 4.8 and 4.9 define them. This spec writes `class_outcomes_daily` (R5.10) and reads `class_pool` when it creates a prompt row.
- `daily_submissions`: unique on (player, date); label (nullable), confidence, valid flag, depth in whole metres, stratum (text, R6.7), strokes (nullable JSON, cleared after 30 days), created time. Row-level security on with no public policies (TRACKER T6).
- Indexes: one that serves "count valid submissions of a date grouped by label" (date, label, valid rows only); one that serves "all valid submissions of a label" (label, valid rows only); the unique (player, date) index also serves the streak and history reads.
- Points ledger: an append function (`earnPoints`, imported from the barrel `~/features/points`) that takes a database transaction, a player, a positive amount, a reason and a `refKey`, is unique on (player, reason, `ref_key`), and does nothing on a repeat.
- A `TOO_MANY_REQUESTS` error that carries `data.retryAfterSeconds` (platform 5.4), which R11.4 and R12.3 rely on.
- The `daily` router stub at `src/features/daily-dig/server/router.ts`, a guest-level procedure that accepts anonymous users, and the `limits.<class>` middleware (`limits.read` 120 per minute, `limits.dailySubmit` 10 per minute) from `src/server/api/rate-limit.ts`. This spec replaces the stub's body and adds no second router.
- Every schema item above is added by the platform in `src/server/db/schema.ts` and `drizzle/`; this spec plans no migration.

## Open questions and assumptions

### Open questions

Each has a recommended default that this spec already follows. None blocks drafting.

- **O1. Launch date.** Decided. The Kiroween submission deadline is Fri 2026-12-04 14:00 PT. `LAUNCH_DATE` stays a constant in the schedule module, set to `"2026-12-04"` (the deadline) until a deploy date exists; tests pass the date in. A date before it still gets a prompt (the rotation index is a positive modulo).
- **O2. Haunted week in the demo.** Decided. The Haunted week (25 to 31 Oct) falls before judging, so the demo relies on a pre-inserted spooky `daily_prompts` row for the recording day, written by the demo seed script (task 15). A row, once present, wins by requirement 1.4. No runtime flag.
- **O3. Rotation after 30 days.** Default: the table repeats from day 1, so the weekday difficulty rhythm shifts after the first cycle. Revisit only if the game runs beyond one cycle.
- **O4. Pixel adapter.** Decided. canvas-engine exports `strokesToImageData(strokes): ImageData`; daily-dig calls `recognizeDoodle(strokesToImageData(strokes))` and has no adapter of its own.
- **O5. Class list source for tests.** The theme tests need the 345 DoodleNet names. Default: import them from doodle-recognition when it exports them; until then, use a test fixture copied from the vendored model's `class_names.txt`.
- **O6. Minimum sample size.** Decided for the hackathon: today's share stays the rule, with no minimum. The demo is covered by preloaded fake data (requirement 16), so a judge's first play can land in a deep stratum. Parked for after the hackathon, not built: use the all-time share of a label until the day has 30 valid answers.
- **O7. Confidence threshold.** Decided. The only threshold is `CONFIRM_CONFIDENCE_MIN` (0.10) from the contract package; tests reference the constant.
- **O8. Molten core cap.** `game-design.md` says "900 m+" with no cap. Default: cap at 1000 m (Assumption A2).
- **O9. Pool weights for the daily.** The daily list is a whole category, so `promoted` and `demoted` weights have nothing to weigh. Default: only `retired` removes a class from the daily list; the weights apply to room selection.

### Assumptions

- **A1. Depth is fixed at submit time.** `game-design.md` step 4 says the server "returns live rarity"; the data map keeps depth forever. We store the depth computed at submit, because points equal depth and must not change afterwards. The chart stays live.
- **A2. Molten core spans 900 to 1000 m.** Needed so interpolation and the monotonic property have a bound; "900 m+" is otherwise open-ended.
- **A3. Boundary shares belong to the deeper stratum.** The table in `game-design.md` overlaps at its edges ("15–30%" and "5–15%"). Depth is continuous at every boundary (10, 50, 150, 400, 900 m), so this only picks the stratum name.
- **A4. Yesterday's date is accepted until 02:00 UTC.** A round that ends just after 00:00 UTC, and an offline retry (`experience.md` F1), must still count, but only for a two-hour grace window; after that only today's date counts. No stricter check is possible without server-held round state, which S8 makes pointless. The 02:00 UTC cut-off is one constant, `YESTERDAY_GRACE_END_UTC_HOUR = 2`.

### Postponed

- **P1. End-to-end test `e2e/daily.spec.ts` (Playwright).** Postponed: there is no frontend yet. Not a requirement. Revisit when `/daily` exists.
- **P2. Component tests (`*.test.tsx`).** Dropped: `vitest.config.ts` has only the Node `unit` and `db` projects, and adding jsdom was rejected. Screens are checked by hand and through the pure modules they call.
- **A5. Streak bonus.** `game-design.md` says "+50 per 7-day streak". We pay 50 whenever the streak length reaches a positive multiple of 7 (7, 14, 21, ...).
- **A6. Share strip emoji.** Taken from the one example in `game-design.md`; the Molten core 🔥 and fog 🌫 are ours.
- **A7. Chart gated on having played.** Not in the docs. It costs one check and removes the cheapest way to copy popular answers.
- **A8. Guests use the same procedures as linked players.** `daily.*` needs a session, not a linked account (T3, T3c).
- **A9. A round abandoned mid-way is not recorded.** The server has no round state (S8); practice is unlimited anyway.
- **A10. The round timer starts when the countdown ends**, not at the first stroke, so a player cannot stall the clock.
