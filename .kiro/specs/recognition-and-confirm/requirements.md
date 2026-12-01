# Requirements Document

## Introduction

This spec defines how OddSketch reads a doodle, which prompts the game draws and how the player submits the result. A pretrained QuickDraw model (DoodleNet first) runs in the browser on a throttle. The model input comes from the drawing's vector strokes, drawn the way Quick, Draw! made its training bitmaps (decisions S26). While the player draws, the screen shows the model's overall top-1 guess and an always-available submit button: "Bury it: <top guess>" in the Daily and "Pass it: <top guess>" in rooms (S57, S59). There is no confidence floor (S44, S60). A tap submits the current top-1 guess at any moment. The player never picks from a list and never waits for the timer. A round that ends with no submit fails. The spec also fixes the inference and broadcast rates, the fixed prompt data with its tiers, the canvas layout and the spike S1 bench.

There is no custom model training. Spike S1 chooses between pretrained models (decisions S26, Q4).

Related specs: [room-realtime-do](../room-realtime-do/requirements.md) (rate constants, message billing and the guess message), [room-settings-and-rules](../room-settings-and-rules/requirements.md) (fuse and match rules), [daily-dig](../daily-dig/requirements.md) (daily prompt, rotation and scoring), [canvas-engine](../canvas-engine/requirements.md) (stroke format), [admin-console](../admin-console/requirements.md) (theme fail rates view), [fe-be-contract](../fe-be-contract/requirements.md) (contract).

## Glossary

- **Recognizer**: The module with `recognizeDoodle` and `preloadRecognizer` (TRACKER T1).
- **Recognizer_Worker**: The Web Worker that runs the model.
- **Stroke**: One canvas-engine stroke: a palette colour, a pen size and a list of `[x, y, t]` points in the 320×240 logical space.
- **Ink_Stroke**: A Stroke whose colour is not the paper colour (palette index 0).
- **Eraser_Stroke**: A Stroke drawn in the paper colour.
- **Model_Input**: The 28×28 single-channel grid of values from 0 (background) to 1 (ink), row-major, that the model reads.
- **Guess**: One `{label, confidence}` pair from the Recognizer.
- **Top_Guess**: The Guess with the highest confidence over all the model's Classes. The live display, the Submit_Button and the room broadcast use only this Guess.
- **Submit_Button**: The always-visible button that submits the current Top_Guess, labelled "Bury it: <Top_Guess label>" on the daily screen and "Pass it: <Top_Guess label>" on the room screen (S59). It is disabled only while the canvas is empty or before the first Guess of a non-empty canvas arrives.
- **Submit**: One tap on the Submit_Button. It sends the label and the confidence that the button shows at that moment.
- **Outcome**: The result of a round or turn, derived on the server: `confirmed` (a submit whose label is in the Class_List and, in a room, is not a Tombstone), `timed_out` (no submit before the timer or the fuse ended) or `off_theme` (any other submit).
- **Stroke_Version**: A counter that increases each time the stroke list changes.
- **Holder**: The player whose turn it is in a room.
- **Room_DO**: The Durable Object that runs one room (see room-realtime-do).
- **Class**: One QuickDraw label that the pretrained model contains. The model has 345 Classes.
- **Category**: A named group of Classes. The same thing as a theme in the daily-dig prompt data.
- **Class_List**: The fixed list of Classes that a prompt accepts.
- **Tier**: One of six fixed levels (Crumb, Pebble, Nugget, Crystal, Relic, Moonstone) that a Class has in a theme.
- **Prompt_Data**: The committed module of themes, Class_Lists and Tiers in the Contract_Package (Requirement 4).
- **S1_Bench**: The development page `/dev/s1` that measures the Recognizer against the spike S1 pass bars.

## Requirements

### Requirement 1: Pretrained model and class mapping

**User Story:** As the team, I want a pretrained model with a fixed class list per prompt, so that no training work is needed and results are predictable.

#### Acceptance Criteria

1. THE Recognizer SHALL use a pretrained QuickDraw classifier and SHALL include no model training code or training data in the repository.
2. THE Recognizer SHALL expose `recognizeDoodle(strokes: readonly Stroke[]): Promise<{label, confidence}[]>`, returning the three highest Guesses over all Classes, best first, and `preloadRecognizer()` (TRACKER T1).
3. EACH theme SHALL map to a Class_List of 5 to 12 Classes that exist in the model's label set.
4. WHEN spike S1 reports, THE team SHALL record the chosen model, its size and its accuracy in TRACKER T1b and decisions Q4, and no code SHALL pick a model before then.
5. THE spike S1 pass bars SHALL be top-3 at least 80% on 200 team doodles drawn on the real canvas, model under 10 MB, and inference under 50 ms on a mid-range phone, all measured on the vector Model_Input.
6. IF DoodleNet misses a pass bar, THEN THE team SHALL try the next pretrained model in this order: another QuickDraw model converted to ONNX, then a smaller Class_List per prompt.
7. THE Recognizer SHALL load lazily, show a progress state while loading and be cached by the browser after first use.

### Requirement 2: Vector Model_Input

**User Story:** As a player, I want the AI to see my doodle the way it saw the doodles it learned from, so that a fair drawing gets a fair guess at any size and position.

#### Acceptance Criteria

1. THE Recognizer SHALL build the Model_Input from the Strokes only, never from canvas pixels or the display size.
2. THE Recognizer SHALL take the bounding box of the points of every Ink_Stroke and scale it uniformly so that its longer side spans 256 units, centred in a square of `256 + 2 × QD_PADDING + QD_LINE_WIDTH` units (`QD_PADDING` 16, `QD_LINE_WIDTH` 16).
3. THE Recognizer SHALL draw every Ink_Stroke as a polyline of width `QD_LINE_WIDTH` with round caps and round joins, in white on black, whatever its palette colour or pen size.
4. THE Recognizer SHALL draw every Eraser_Stroke in black with the same width and caps, in drawing order, so that erased ink leaves the input.
5. THE Recognizer SHALL ignore fills, stroke colour, pen size and point times.
6. THE Recognizer SHALL downsample the square to 28×28 by area averaging, giving each cell its ink coverage from 0 to 1, with no further contrast change.
7. WHEN the Strokes hold no Ink_Stroke, THE Recognizer SHALL return no Model_Input and no Guess.
8. WHEN every Ink_Stroke point sits at one position, THE Recognizer SHALL draw one round dot of width `QD_LINE_WIDTH` at the centre.
9. FOR ALL drawings and all whole-unit translations that keep the drawing on the canvas, THE Model_Input SHALL be identical (TRACKER T10).
10. FOR ALL drawings scaled by a factor from 0.5 to 2 about any point, THE Model_Input SHALL differ from the unscaled one by at most `SCALE_TOLERANCE` (0.15) in any cell.
11. FOR ALL drawings, changing only the colour or the pen size of Ink_Strokes SHALL leave the Model_Input identical.
12. FOR ALL drawings, THE ink of the Model_Input SHALL be centred: the middle of its bounding box SHALL lie within 0.5 cells of the grid centre.
13. FOR ALL lengths and positions of a single horizontal Ink_Stroke, THE ink in the middle column of the Model_Input SHALL sum to between 1 and 2.

### Requirement 3: Inference throttle and live guess

**User Story:** As a player on a phone, I want the canvas to stay smooth while the AI watches and to see its best guess, so that drawing never stutters and I know how I am doing.

#### Acceptance Criteria

1. THE Recognizer_Worker SHALL run the model off the main thread.
2. WHILE the Holder or the daily player is drawing, THE client SHALL start an inference run at most once per `INFERENCE_INTERVAL_MS`, default 250.
3. THE client SHALL start an inference run only when the Stroke_Version has changed since the last run.
4. THE client SHALL start no run while a previous run is pending.
5. WHILE the player is drawing, THE client SHALL show only the Top_Guess, with its label and confidence, and SHALL update it after each finished run.
6. THE live display and the Submit_Button SHALL apply no confidence threshold (S60).
7. WHILE the canvas is empty, THE client SHALL show no guess and start no inference run.
8. WHEN the player clears the canvas, THE client SHALL clear the displayed guess and discard any pending run result.
9. WHEN the player taps the Submit_Button, THE client SHALL submit the label and the confidence that the button shows and SHALL run no further inference for that Submit.
10. WHILE the canvas is idle, THE client SHALL run no inference and send no guess message.
11. FOR ALL stroke sequences, THE number of inference runs started SHALL not exceed `ceil(duration / INFERENCE_INTERVAL_MS) + 1` (invariant).
12. WHEN the first Ink_Stroke point lands on an empty canvas, THE client SHALL start an inference run at once.

### Requirement 4: Live guess to watchers

**User Story:** As a room watcher, I want to see what the AI thinks as the drawing grows, so that the room feels live without costing much.

#### Acceptance Criteria

1. THE Holder's client SHALL send the Top_Guess to the Room_DO as `{label, confidence}`, not as a list, at most once per `GUESS_BROADCAST_MS`, default 500.
2. THE Holder's client SHALL send a guess message only when the label differs from the last one sent or the confidence, rounded to 5 percentage points, differs.
3. WHEN the Holder clears the canvas, THE Holder's client SHALL send one message that clears the watchers' guess and then send no guess message until a stroke exists.
4. THE spectators' clients SHALL show the Holder's Top_Guess marked as in the Class_List, tombstoned or off prompt.
5. THE Contract_Package SHALL export `INFERENCE_INTERVAL_MS`, `GUESS_BROADCAST_MS` and `STROKE_BATCH_MS`, with the cost reason in a comment (see room-realtime-do Requirement 4), and SHALL export no confidence constant (S44).
6. THE stroke batch interval SHALL be between 50 and 100 ms with a default of 100 ms.

### Requirement 5: Fixed prompt data and tiers

**User Story:** As the team, I want every theme, class and tier fixed in committed data, so that rounds are fair and predictable and nothing is tuned at runtime.

#### Acceptance Criteria

1. THE Contract_Package SHALL export `ROOM_CATEGORY_MIN_UNUSED` (3), `CLASS_MIN_RECOGNISED_RATE` (0.8), `TIER_METRES` (Crumb 4, Pebble 8, Nugget 15, Crystal 28, Relic 45, Moonstone 70) and `TIER_ROOM_BONUS` (Crumb 0, Pebble 40, Nugget 80, Crystal 120, Relic 160, Moonstone 200).
2. THE Contract_Package SHALL export the prompt data module that [daily-dig](../daily-dig/requirements.md) Requirement 2 defines: the themes, each with its Class_List, a fixed tier for every Class and its pool (`main`, `spooky` or `wildcard`).
3. THE prompt data module SHALL be committed output of the offline pipeline in `.kiro/specs/daily-dig/prompt-themes.md` section 4, and THE app, the Worker and the browser SHALL never compute, change or fetch a tier or a Class_List at runtime.
4. THE Contract_Package SHALL export pure functions `tierOf(themeId, label)` (the tier of a Class in a theme, or null when the label is not in the theme), `unusedClasses(theme, tombstones)` and `pickNextTheme(pool, usedThemeIds, tombstones)`, and code under `workers/` SHALL import them from there and not from `src/`.
5. THE Contract_Package SHALL export the model's label list, and a unit test SHALL fail when any Class in a theme is missing from it.
6. THE client SHALL report a label (null only for a timeout) and a confidence with each submission and SHALL report no Outcome, because the server derives the Outcome, the tier and the depth from the label and the fixed data.
7. THE server SHALL store the reported label and confidence unchecked against the image (S8), SHALL use the confidence for stats only, and the daily router SHALL be the only writer of daily rounds.
8. THE platform schema SHALL hold no class-pool table, no per-class counter table and no promote, demote or retire state.
9. THE Recognizer SHALL treat the pretrained model's 345 Classes as the only label source, and a theme SHALL list only Classes that stay after the recognition filter of the pipeline.
10. WHEN a room needs a new theme, THE Room_DO SHALL call `pickNextTheme` with the room's theme pool, the themes used so far in the match and the tombstones, and SHALL pick only a theme that has at least `ROOM_CATEGORY_MIN_UNUSED` unused Classes.
11. WHEN no theme in the pool has at least `ROOM_CATEGORY_MIN_UNUSED` unused Classes, THE Room_DO SHALL end the match (see room-settings-and-rules Requirement 5.4).
12. THE live "% of players drew this" figure SHALL be a read of stored daily rounds, shown as social information, and SHALL never feed a tier, a depth or a score.
13. FOR ALL themes, the tier of a Class SHALL not fall as its rank rises, rank 1 SHALL be a Crumb and the last rank SHALL be a Moonstone (invariant).
14. FOR ALL selections by `pickNextTheme`, THE chosen theme SHALL belong to the pool and SHALL have at least `ROOM_CATEGORY_MIN_UNUSED` unused Classes (invariant).
15. FOR ALL labels, `tierOf` SHALL return a tier from 1 to 6 for a label in the theme and null otherwise, and SHALL give the same answer on every call (determinism).

### Requirement 6: Submitting in the Daily Dig

**User Story:** As a daily player, I want to submit what the AI thinks at the moment I am happy with my drawing, so that I decide when the round ends and no list stands between me and the dig.

#### Acceptance Criteria

1. WHILE the canvas is non-empty and a Top_Guess exists, THE daily screen SHALL show an enabled Submit_Button labelled "Bury it: <Top_Guess label>", and the label SHALL change as the Top_Guess changes.
2. WHILE the canvas is empty, THE daily screen SHALL show the Submit_Button disabled with the text "Draw something" and no guess.
3. WHILE the canvas is non-empty and the first Top_Guess has not arrived, THE daily screen SHALL show the Submit_Button disabled with the text "Bury it: …".
4. THE daily screen SHALL show no "Keep drawing" state, no "not this?" control, no alternatives list and no "none of these" control.
5. WHEN the player taps the enabled Submit_Button, THE client SHALL end the round at once, lock the canvas and submit the Top_Guess label and confidence shown on the button.
6. THE daily screen SHALL accept one Submit per round, and SHALL ignore any further tap after the first.
7. IF the Top_Guess label shown on the button is outside the round theme's Class_List, THEN THE daily screen SHALL still allow the Submit and mark the label "off prompt" on the button, and the round SHALL fail with Outcome `off_theme`, depth 0 and no retry.
8. IF `ROUND_MS` (30 s, daily-dig Requirement 4) elapses with no Submit, THEN THE client SHALL lock the canvas, submit a null label and a confidence of 0, and the round SHALL fail with Outcome `timed_out` and depth 0, with no pick and no extra time.
9. THE server SHALL treat a round as `confirmed` exactly when the label is in the round theme's Class_List, SHALL treat a null label as `timed_out` and any other label as `off_theme`, SHALL never read the confidence to decide, and SHALL ignore any Outcome or validity flag from the client.
10. WHEN a round fails, THE daily screen SHALL play the fail feedback of daily-dig Requirement 15.5, and the failed round SHALL keep the streak (daily-dig Requirement 9).
11. IF the player leaves before a Submit or the timer end, THEN THE client SHALL record nothing and the round SHALL stay unused (daily-dig Requirement 4.10).
12. IF the canvas is empty at time-up, THEN THE client SHALL submit a null label as in criterion 8.

### Requirement 7: Submitting in a room, against the fuse

**User Story:** As a Holder, I want to submit the AI's current guess whenever it looks right and keep drawing if the room rejects it, so that a wrong guess does not cost me a heart while the fuse still burns.

#### Acceptance Criteria

1. WHILE the Holder is drawing, THE room client SHALL show the Submit_Button labelled "Pass it: <Top_Guess label>" with the states of Requirement 6.1 to 6.3 ("Pass it: …" while the first guess is pending) and no "not this?" control, alternatives list or "none of these" control.
2. WHEN the Holder taps the enabled Submit_Button, THE room client SHALL send a `submit` message with the Top_Guess label and confidence shown on the button.
3. WHEN the Room_DO receives a `submit` from the Holder for the current undecided turn, THE Room_DO SHALL accept it only if the label is in the turn's Class_List and is not a Tombstone, and SHALL never read the confidence to decide.
4. WHEN the Room_DO accepts a `submit`, THE Room_DO SHALL decide the turn with Outcome `confirmed`, as ghost-rooms Requirement 7 describes.
5. IF a `submit` fails the check of criterion 3, THEN THE Room_DO SHALL send the Holder a `submit_rejected` message with the reason `off_theme`, SHALL keep the fuse running and the turn undecided, SHALL change no hearts and no points, and THE Holder SHALL be able to keep drawing and Submit again until the fuse ends.
6. THE Room_DO SHALL accept any number of `submit` messages in one turn until one is accepted or the fuse ends, subject to the rate limit of room-realtime-do Requirement 2.12.
7. WHEN the fuse alarm fires with no accepted `submit`, THE Room_DO SHALL decide the turn with Outcome `timed_out`, lock the canvas at once and remove one heart from the Holder as room-settings-and-rules Requirement 4 says, with no pick phase and no extra time.
8. WHEN the fuse alarm fires, THE Room_DO SHALL ignore a `submit` that arrives later for that turn.
9. THE room client SHALL show the "off prompt" mark on the Submit_Button when the Top_Guess label is outside the Class_List or is a Tombstone, and SHALL still allow the Submit.
10. THE Room_DO SHALL record the label and confidence without checking the image (S8).

### Requirement 8: Responsive canvas

**User Story:** As a phone player, I want the canvas to use most of my screen, so that drawing is comfortable.

#### Acceptance Criteria

1. THE canvas SHALL keep the logical size 320×240 and the vector stroke format of canvas-engine.
2. THE canvas SHALL scale up to the largest size that fits the available width and height while keeping the 4:3 aspect ratio.
3. THE canvas SHALL scale with nearest-neighbour rendering so that strokes keep their crayon-pixel look at any display size (S26).
4. THE canvas SHALL map pointer positions to integer logical coordinates at any scale.
5. WHEN the window or orientation changes, THE canvas SHALL rescale without losing strokes.
6. THE canvas page SHALL keep the toolbar, the timer or fuse and the Submit_Button visible without scrolling at 375 px width.
7. THE Model_Input SHALL not depend on the display size or the canvas pixels (Requirement 2.1).

### Requirement 9: Spike S1 bench

**User Story:** As the team, I want to measure the model on our own doodles and see what it receives, so that spike S1 picks a model on evidence.

#### Acceptance Criteria

1. THE S1_Bench SHALL exist at `/dev/s1` and SHALL answer 404 in production.
2. THE S1_Bench SHALL let a team member draw on the real canvas, choose the intended Class from the model's label list and add the drawing to a bench set held in the browser.
3. THE S1_Bench SHALL import and export the bench set as one JSON file of `{label, strokes}` entries, and SHALL reject a file whose entries fail the canvas-engine drawing schema or name an unknown Class.
4. WHEN a bench run finishes, THE S1_Bench SHALL report, for the vector Model_Input and for the raster input of the canvas pixels, the top-1 and top-3 accuracy, the median and 95th percentile inference time, and the model size.
5. THE S1_Bench SHALL mark each pass bar of Requirement 1.5 as passed or failed for the vector Model_Input.
6. WHEN a team member selects a bench drawing, THE S1_Bench SHALL show the drawing, its raster input and its vector Model_Input side by side as enlarged 28×28 grids, each with its top-3 Guesses.
7. THE raster input SHALL exist only in the S1_Bench code and SHALL not be importable from the Recognizer's public barrel.

## Open questions

| #   | Question                                                                                         | Default used here                                                                                   |
| --- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| RC1 | Should the vector input simplify strokes as Quick, Draw! did (Ramer–Douglas–Peucker, epsilon 2)? | No. At 28×28 the simplification moves lines by under a fifth of a cell. S1_Bench can test it later. |
| RC2 | What does the button show between the first stroke and the first guess?                          | "Bury it: …" or "Pass it: …", disabled. The first run starts at once, so the wait is one inference. |
| RC3 | Should the 200 S1 doodles be committed to the repository?                                        | No. The team keeps the bench JSON outside the repo and records the numbers in TRACKER T1b and Q4.   |
