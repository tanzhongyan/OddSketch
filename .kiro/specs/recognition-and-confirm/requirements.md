# Requirements Document

## Introduction

This spec defines how OddSketch reads a doodle, which prompts the game draws and how the player submits the result. A pretrained QuickDraw model (DoodleNet first) runs in the browser on a throttle. While the player draws, the screen shows the model's top guess and an always-available submit button, "Bury it: <top guess>" in the Daily and "Pass it: <top guess>" in rooms. A tap submits the current top guess at any moment. The player never picks from a list and never waits for the timer: there is no alternatives list, no "none of these" and no pick window after the fuse. A round that ends with no submit fails. The same button works in the Daily Dig, where one submit ends the round, and in Ghost Rooms, where a rejected submit leaves the fuse running. The spec also fixes the inference and broadcast rates, the fixed prompt data with its tiers and how the canvas uses the screen.

There is no custom model training. Spike S1 chooses between pretrained models (decisions S26).

Related specs: [room-realtime-do](../room-realtime-do/requirements.md) (rate constants, message billing and the guess message), [room-settings-and-rules](../room-settings-and-rules/requirements.md) (fuse and match rules), [daily-dig](../daily-dig/requirements.md) (daily prompt and scoring), [canvas-engine](../canvas-engine/requirements.md) (stroke format), [admin-console](../admin-console/requirements.md) (Theme fail rates view), [fe-be-contract](../fe-be-contract/requirements.md) (contract).

## Glossary

- **Recognizer**: The module with `recognizeDoodle` and `preloadRecognizer` (TRACKER T1).
- **Recognizer_Worker**: The Web Worker that runs the model.
- **Guess**: One `{label, confidence}` pair from the Recognizer.
- **Top_Guess**: The Guess with the highest confidence. The live display and the room broadcast use only this Guess.
- **CONFIRM_CONFIDENCE_MIN**: The constant 0.10. The Top_Guess is submittable only at or above it, and a label counts for a prompt only at or above it.
- **Submit_Button**: The always-visible button that submits the current Top_Guess, labelled "Bury it: <Top_Guess label>" on the daily screen and "Pass it: <Top_Guess label>" on the room screen (decisions S59). It is disabled while the canvas is empty and shows "Keep drawing" while the Top_Guess confidence is below `CONFIRM_CONFIDENCE_MIN`.
- **Submit**: One tap on the Submit_Button. It sends the label and the confidence that the button shows at that moment.
- **Outcome**: The result of a round or turn, derived on the server: `confirmed` (a valid submit), `timed_out` (no submit before the timer or the fuse ended) or `off_theme` (a submit whose label is not in the Class_List, or in a room is a Tombstone, or has a confidence below `CONFIRM_CONFIDENCE_MIN`).
- **Stroke_Version**: A counter that increases each time the stroke list changes.
- **Holder**: The player whose turn it is in a room.
- **Room_DO**: The Durable Object that runs one room (see room-realtime-do).
- **Class**: One QuickDraw label that the pretrained model contains. The model has 345 Classes.
- **Category**: A named group of Classes. The same thing as a theme in the daily-dig prompt data.
- **Class_List**: The fixed list of Classes that a prompt accepts.
- **Tier**: One of six fixed levels (Crumb, Pebble, Nugget, Crystal, Relic, Moonstone) that a Class has in a theme.
- **Prompt_Data**: The committed module of themes, Class_Lists and Tiers in the Contract_Package (Requirement 4).

## Requirements

### Requirement 1: Pretrained model and class mapping

**User Story:** As the team, I want a pretrained model with a fixed class list per prompt, so that no training work is needed and results are predictable.

#### Acceptance Criteria

1. THE Recognizer SHALL use a pretrained QuickDraw classifier and SHALL include no model training code or training data in the repository.
2. THE Recognizer SHALL keep the contract `recognizeDoodle(pixels: ImageData): Promise<{label, confidence}[]>` returning the three highest Guesses, best first, and `preloadRecognizer()` (TRACKER T1).
3. EACH theme SHALL map to a Class_List of 5 to 12 Classes that exist in the model's label set.
4. WHEN spike S1 reports, THE team SHALL record the chosen model, its size and its accuracy in TRACKER T1b and decisions Q4, and no code SHALL pick a model before then.
5. THE spike S1 pass bars SHALL be top-3 at least 80% on 200 team doodles from the real canvas, model under 10 MB, and inference under 50 ms on a mid-range phone.
6. IF DoodleNet misses a pass bar, THEN THE team SHALL try the next pretrained model in this order: another QuickDraw model converted to ONNX, then a smaller Class_List per prompt.
7. THE Recognizer SHALL crop to the bounding box, pad to a square, flatten colours to white on black and downsample to 28×28 grayscale, so that the input is the same wherever the doodle sits on the canvas.
8. THE Recognizer SHALL load lazily, show a progress state while loading and be cached by the browser after first use.

### Requirement 2: Inference throttle and live guess

**User Story:** As a player on a phone, I want the canvas to stay smooth while the AI watches and to see its best guess, so that drawing never stutters and I know how I am doing.

#### Acceptance Criteria

1. THE Recognizer_Worker SHALL run the model off the main thread.
2. WHILE the Holder or the daily player is drawing, THE client SHALL start an inference run at most once per `INFERENCE_INTERVAL_MS`, default 250.
3. THE client SHALL start an inference run only when the Stroke_Version has changed since the last run.
4. THE client SHALL start no run while a previous run is pending.
5. WHILE the player is drawing, THE client SHALL show only the Top_Guess, with its label and confidence, and SHALL update it after each finished run.
6. THE live display SHALL apply no confidence threshold; its only condition is a non-empty canvas. The threshold applies to the Submit_Button (Requirement 5).
7. WHILE the canvas is empty, THE client SHALL show no guess and start no inference run.
8. WHEN the player clears the canvas, THE client SHALL clear the displayed guess and discard any pending run result.
9. WHEN the player taps the Submit_Button, THE client SHALL submit the label and the confidence that the button shows and SHALL run no further inference for that Submit.
10. WHILE the canvas is idle, THE client SHALL run no inference and send no guess message.
11. FOR ALL stroke sequences, THE number of inference runs started SHALL not exceed `ceil(duration / INFERENCE_INTERVAL_MS) + 1` (invariant).
12. FOR ALL pairs of doodles that differ only by a translation on the canvas, THE Recognizer input SHALL be identical (TRACKER T10).

### Requirement 3: Live guess to watchers

**User Story:** As a room watcher, I want to see what the AI thinks as the drawing grows, so that the room feels live without costing much.

#### Acceptance Criteria

1. THE Holder's client SHALL send the Top_Guess to the Room_DO as `{label, confidence}`, not as a list, at most once per `GUESS_BROADCAST_MS`, default 500.
2. THE Holder's client SHALL send a guess message only when the label differs from the last one sent or the confidence, rounded to 5 percentage points, differs.
3. WHEN the Holder clears the canvas, THE Holder's client SHALL send one message that clears the watchers' guess and then send no guess message until a stroke exists.
4. THE spectators' clients SHALL show the Holder's Top_Guess marked as in the Class_List, tombstoned or off prompt.
5. THE Contract_Package SHALL export `INFERENCE_INTERVAL_MS`, `GUESS_BROADCAST_MS`, `STROKE_BATCH_MS` and `CONFIRM_CONFIDENCE_MIN`, with the cost reason in a comment (see room-realtime-do Requirement 4).
6. THE stroke batch interval SHALL be between 50 and 100 ms with a default of 100 ms.

### Requirement 4: Fixed prompt data and tiers

**User Story:** As the team, I want every theme, class and tier fixed in committed data, so that rounds are fair and predictable and nothing is tuned at runtime.

#### Acceptance Criteria

1. THE Contract_Package SHALL export `ROOM_CATEGORY_MIN_UNUSED` (3), `CLASS_MIN_RECOGNISED_RATE` (0.8), `TIER_METRES` (Crumb 4, Pebble 8, Nugget 15, Crystal 28, Relic 45, Moonstone 70) and `TIER_ROOM_BONUS` (Crumb 0, Pebble 40, Nugget 80, Crystal 120, Relic 160, Moonstone 200).
2. THE Contract_Package SHALL export the prompt data module that [daily-dig](../daily-dig/requirements.md) Requirement 2 defines: the themes, each with its Class_List and a fixed tier for every Class, `DAILY_THEME_ORDER`, `SPOOKY_THEME_ORDER` and `WILDCARD_THEME_IDS`.
3. THE prompt data module SHALL be committed output of the offline pipeline in `.kiro/specs/daily-dig/prompt-themes.md` section 4, and THE app, the Worker and the browser SHALL never compute, change or fetch a tier or a Class_List at runtime.
4. THE Contract_Package SHALL export pure functions `tierOf(themeId, label)` (the tier of a Class in a theme, or null when the label is not in the theme), `unusedClasses(theme, tombstones)` and `pickNextTheme(pool, usedThemeIds, tombstones)`, and code under `workers/` SHALL import them from there and not from `src/`.
5. THE Contract_Package SHALL export the model's label list, and a unit test SHALL fail when any Class in a theme is missing from it.
6. THE client SHALL report a label (null only for a timeout) and a confidence with each submission and SHALL report no Outcome, because the server derives the Outcome, the tier and the depth from the label, the confidence and the fixed data.
7. THE server SHALL store the reported label and confidence unchecked against the image (decisions S8), and the daily router SHALL be the only writer of daily rounds.
8. THE platform schema SHALL hold no class-pool table, no per-class counter table and no promote, demote or retire state.
9. THE Recognizer SHALL treat the pretrained model's 345 Classes as the only label source, and a theme SHALL list only Classes that stay after the recognition filter of the pipeline.
10. WHEN a room needs a new theme, THE Room_DO SHALL call `pickNextTheme` with the room's theme pool, the themes used so far in the match and the tombstones, and SHALL pick only a theme that has at least `ROOM_CATEGORY_MIN_UNUSED` unused Classes.
11. WHEN no theme in the pool has at least `ROOM_CATEGORY_MIN_UNUSED` unused Classes, THE Room_DO SHALL end the match (see room-settings-and-rules Requirement 5.4).
12. THE live "% of players drew this" figure SHALL be a read of stored daily rounds, shown as social information, and SHALL never feed a tier, a depth or a score.
13. FOR ALL themes, the tier of a Class SHALL not fall as its rank rises, rank 1 SHALL be a Crumb and the last rank SHALL be a Moonstone (invariant).
14. FOR ALL selections by `pickNextTheme`, THE chosen theme SHALL belong to the pool and SHALL have at least `ROOM_CATEGORY_MIN_UNUSED` unused Classes (invariant).
15. FOR ALL labels, `tierOf` SHALL return a tier from 1 to 6 for a label in the theme and null otherwise, and SHALL give the same answer on every call (determinism).

### Requirement 5: Submitting in the Daily Dig

**User Story:** As a daily player, I want to submit what the AI thinks at the moment I am happy with my drawing, so that I decide when the round ends and no list stands between me and the dig.

#### Acceptance Criteria

1. WHILE the canvas is non-empty and the Top_Guess confidence is at or above `CONFIRM_CONFIDENCE_MIN`, THE daily screen SHALL show an enabled Submit_Button labelled "Bury it: <Top_Guess label>", and the label SHALL change as the Top_Guess changes.
2. WHILE the canvas is empty, THE daily screen SHALL show the Submit_Button disabled with the text "Draw something" and no guess.
3. WHILE the Top_Guess confidence is below `CONFIRM_CONFIDENCE_MIN`, THE daily screen SHALL show the Submit_Button disabled with the text "Keep drawing".
4. THE daily screen SHALL show no "not this?" control, no alternatives list and no "none of these" control.
5. WHEN the player taps the enabled Submit_Button, THE client SHALL end the round at once, lock the canvas and submit the Top_Guess label and confidence shown on the button.
6. THE daily screen SHALL accept one Submit per round, and SHALL ignore any further tap after the first.
7. IF the Top_Guess label shown on the button is outside the round theme's Class_List, THEN THE daily screen SHALL still allow the Submit, mark the label "off prompt" on the button, and the round SHALL fail with Outcome `off_theme`, depth 0 and no retry.
8. IF the 20 seconds elapse with no Submit, THEN THE client SHALL lock the canvas, submit a null label and a confidence of 0, and the round SHALL fail with Outcome `timed_out` and depth 0, with no pick and no extra time.
9. THE server SHALL treat a round as `confirmed` only when the label is in the round theme's Class_List and the confidence is at least `CONFIRM_CONFIDENCE_MIN`, SHALL treat a null label as `timed_out` and any other submission as `off_theme`, and SHALL ignore any Outcome or validity flag from the client.
10. WHEN a round fails, THE daily screen SHALL play the fail feedback of daily-dig Requirement 4, and the failed round SHALL keep the streak (daily-dig Requirement 6.9).
11. IF the player leaves before a Submit or the timer end, THEN THE client SHALL record nothing and the round SHALL stay unused (daily-dig Requirement 4.10).
12. THE server SHALL store the label and the confidence unchecked against the image (decisions S8).
13. IF the canvas is empty at time-up, THEN THE client SHALL submit a null label as in criterion 8.

### Requirement 6: Submitting in a room, against the fuse

**User Story:** As a Holder, I want to submit the AI's current guess whenever it looks right and keep drawing if the room rejects it, so that a wrong guess does not cost me a heart while the fuse still burns.

#### Acceptance Criteria

1. WHILE the Holder is drawing, THE room client SHALL show the Submit_Button labelled "Pass it: <Top_Guess label>" with the states of Requirement 5.1 to 5.3 and no "not this?" control, alternatives list or "none of these" control.
2. WHEN the Holder taps the enabled Submit_Button, THE room client SHALL send a `submit` message with the Top_Guess label and confidence shown on the button.
3. WHEN the Room_DO receives a `submit` from the Holder for the current undecided turn, THE Room_DO SHALL accept it only if the label is in the turn's Class_List, is not a Tombstone and has a confidence of at least `CONFIRM_CONFIDENCE_MIN`.
4. WHEN the Room_DO accepts a `submit`, THE Room_DO SHALL decide the turn with Outcome `confirmed`, as ghost-rooms Requirement 7 describes.
5. IF a `submit` fails the check of criterion 3, THEN THE Room_DO SHALL send the Holder a `submit_rejected` message with the reason `off_theme`, SHALL keep the Fuse running and the turn undecided, SHALL change no hearts and no points, and THE Holder SHALL be able to keep drawing and Submit again until the Fuse ends.
6. THE Room_DO SHALL accept any number of `submit` messages in one turn until one is accepted or the Fuse ends, subject to the rate limit of room-realtime-do Requirement 2.9.
7. WHEN the Fuse alarm fires with no accepted `submit`, THE Room_DO SHALL decide the turn with Outcome `timed_out`, lock the canvas at once and remove one heart from the Holder as room-settings-and-rules Requirement 4 says, with no pick phase and no extra time.
8. WHEN the Fuse alarm fires, THE Room_DO SHALL ignore a `submit` that arrives later for that turn.
9. THE room client SHALL show the "off prompt" mark on the Submit_Button when the Top_Guess label is outside the Class_List or is a Tombstone, and SHALL still allow the Submit.
10. THE Room_DO SHALL record the label and confidence without checking the image (decisions S8).

### Requirement 7: Responsive canvas

**User Story:** As a phone player, I want the canvas to use most of my screen, so that drawing is comfortable.

#### Acceptance Criteria

1. THE canvas SHALL keep the logical size 320×240 and the vector stroke format of canvas-engine.
2. THE canvas SHALL scale up to the largest size that fits the available width and height while keeping the 4:3 aspect ratio.
3. THE canvas SHALL scale with nearest-neighbour rendering so that strokes stay aliased.
4. THE canvas SHALL map pointer positions to integer logical coordinates at any scale.
5. WHEN the window or orientation changes, THE canvas SHALL rescale without losing strokes.
6. THE canvas page SHALL keep the toolbar, the fuse bar and the Submit_Button visible without scrolling at 375 px width.
7. THE Recognizer input SHALL not depend on the display size.

## Open questions

None.
