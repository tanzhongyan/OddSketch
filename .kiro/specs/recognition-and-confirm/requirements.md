# Requirements Document

## Introduction

This spec defines how OddSketch reads a doodle, which prompts the game draws and how the player confirms the result. A pretrained QuickDraw model (DoodleNet first) runs in the browser on a throttle. While the player draws, the screen shows the model's top guess. Because the model only predicts, the player confirms the label to submit: the top guess with one tap, an alternative, or "none of these". The same confirm step works in the Daily Dig and in Ghost Rooms, where it runs against the fuse. The spec also fixes the inference and broadcast rates, the fixed prompt data with its tiers and how the canvas uses the screen.

There is no custom model training. Spike S1 chooses between pretrained models (decisions S26).

Related specs: [room-realtime-do](../room-realtime-do/requirements.md) (rate constants, message billing and the guess message), [room-settings-and-rules](../room-settings-and-rules/requirements.md) (fuse and match rules), [daily-dig](../daily-dig/requirements.md) (daily prompt and scoring), [canvas-engine](../canvas-engine/requirements.md) (stroke format), [admin-console](../admin-console/requirements.md) (Theme fail rates view), [fe-be-contract](../fe-be-contract/requirements.md) (contract).

## Glossary

- **Recognizer**: The module with `recognizeDoodle` and `preloadRecognizer` (TRACKER T1).
- **Recognizer_Worker**: The Web Worker that runs the model.
- **Guess**: One `{label, confidence}` pair from the Recognizer.
- **Top_Guess**: The Guess with the highest confidence. The live display and the room broadcast use only this Guess.
- **Alternatives**: The second and third highest Guesses that have a confidence of at least `CONFIRM_CONFIDENCE_MIN`.
- **CONFIRM_CONFIDENCE_MIN**: The constant 0.10. It limits the Alternatives and any label that counts for a prompt.
- **Confirm**: The player's choice of one Guess to submit, or "none of these".
- **Pick_Window**: The time a Holder has to Confirm after the fuse reaches zero. The constant `PICK_WINDOW_MS`, default 3000.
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
6. THE live display SHALL apply no confidence threshold; its only condition is a non-empty canvas.
7. WHILE the canvas is empty, THE client SHALL show no guess and start no inference run.
8. WHEN the player clears the canvas, THE client SHALL clear the displayed guess and discard any pending run result.
9. WHEN the drawing ends, THE client SHALL run one final inference on the final strokes and use that result for the Confirm.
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
5. THE Contract_Package SHALL export `INFERENCE_INTERVAL_MS`, `GUESS_BROADCAST_MS`, `STROKE_BATCH_MS`, `PICK_WINDOW_MS` and `CONFIRM_CONFIDENCE_MIN`, with the cost reason in a comment (see room-realtime-do Requirement 4).
6. THE stroke batch interval SHALL be between 50 and 100 ms with a default of 100 ms.

### Requirement 4: Fixed prompt data and tiers

**User Story:** As the team, I want every theme, class and tier fixed in committed data, so that rounds are fair and predictable and nothing is tuned at runtime.

#### Acceptance Criteria

1. THE Contract_Package SHALL export `ROOM_CATEGORY_MIN_UNUSED` (3), `CLASS_MIN_RECOGNISED_RATE` (0.8), `TIER_METRES` (Crumb 4, Pebble 8, Nugget 15, Crystal 28, Relic 45, Moonstone 70) and `TIER_ROOM_BONUS` (Crumb 0, Pebble 40, Nugget 80, Crystal 120, Relic 160, Moonstone 200).
2. THE Contract_Package SHALL export the prompt data module that [daily-dig](../daily-dig/requirements.md) Requirement 2 defines: the themes, each with its Class_List and a fixed tier for every Class, `DAILY_THEME_ORDER`, `SPOOKY_THEME_ORDER` and `WILDCARD_THEME_IDS`.
3. THE prompt data module SHALL be committed output of the offline pipeline in `.kiro/specs/daily-dig/prompt-themes.md` section 4, and THE app, the Worker and the browser SHALL never compute, change or fetch a tier or a Class_List at runtime.
4. THE Contract_Package SHALL export pure functions `tierOf(themeId, label)` (the tier of a Class in a theme, or null when the label is not in the theme), `unusedClasses(theme, tombstones)` and `pickNextTheme(pool, usedThemeIds, tombstones)`, and code under `workers/` SHALL import them from there and not from `src/`.
5. THE Contract_Package SHALL export the model's label list, and a unit test SHALL fail when any Class in a theme is missing from it.
6. THE client SHALL report a label and a confidence with each submission and SHALL report no other outcome, because the server derives validity, tier and depth from the label, the confidence and the fixed data.
7. THE server SHALL store the reported label and confidence unchecked against the image (decisions S8), and the daily router SHALL be the only writer of daily rounds.
8. THE platform schema SHALL hold no class-pool table, no per-class counter table and no promote, demote or retire state.
9. THE Recognizer SHALL treat the pretrained model's 345 Classes as the only label source, and a theme SHALL list only Classes that stay after the recognition filter of the pipeline.
10. WHEN a room needs a new theme, THE Room_DO SHALL call `pickNextTheme` with the room's theme pool, the themes used so far in the match and the tombstones, and SHALL pick only a theme that has at least `ROOM_CATEGORY_MIN_UNUSED` unused Classes.
11. WHEN no theme in the pool has at least `ROOM_CATEGORY_MIN_UNUSED` unused Classes, THE Room_DO SHALL end the match (see room-settings-and-rules Requirement 5.4).
12. THE live "% of players drew this" figure SHALL be a read of stored daily rounds, shown as social information, and SHALL never feed a tier, a depth or a score.
13. FOR ALL themes, the tier of a Class SHALL not fall as its rank rises, rank 1 SHALL be a Crumb and the last rank SHALL be a Moonstone (invariant).
14. FOR ALL selections by `pickNextTheme`, THE chosen theme SHALL belong to the pool and SHALL have at least `ROOM_CATEGORY_MIN_UNUSED` unused Classes (invariant).
15. FOR ALL labels, `tierOf` SHALL return a tier from 1 to 6 for a label in the theme and null otherwise, and SHALL give the same answer on every call (determinism).

### Requirement 5: Confirming in the Daily Dig

**User Story:** As a daily player, I want to choose what the AI should record, so that a wrong first guess does not ruin my one ranked try.

#### Acceptance Criteria

1. WHEN the 20-second round ends, THE daily screen SHALL run the final inference and show the Top_Guess as one large "confirm" button.
2. WHEN the player taps "not this?", THE daily screen SHALL show the Alternatives and a "none of these" button.
3. THE daily screen SHALL show "none of these" in the first view too if no Alternatives exist.
4. THE daily screen SHALL mark a Guess whose label is outside the round theme's Class_List as "off prompt" and still allow the player to confirm it.
5. WHEN the player confirms a Guess, THE client SHALL submit that label and that Guess's confidence.
6. WHEN the player picks "none of these", THE client SHALL submit a null label, and the round SHALL count as invalid with depth 0 and keep the streak (daily-dig Requirement 6.9).
7. THE daily screen SHALL not time the Confirm and SHALL hold the drawing until the player confirms or leaves.
8. IF the player leaves before confirming, THEN THE client SHALL record nothing and the round SHALL stay unused (daily-dig Requirement 4.10).
9. THE server SHALL treat a round as valid only when the label is in the round theme's Class_List and the confidence is at least `CONFIRM_CONFIDENCE_MIN`, and SHALL ignore any validity flag from the client.
10. THE server SHALL store the label and the confidence unchecked against the image (decisions S8).
11. IF the canvas is empty at time-up, THEN THE daily screen SHALL skip the Confirm, submit a null label and count the round as invalid with depth 0.

### Requirement 6: Confirming in a room, against the fuse

**User Story:** As a Holder, I want to confirm the AI's guess in a few seconds, so that a wrong first guess does not cost me a heart.

#### Acceptance Criteria

1. WHILE the Holder is drawing, THE room client SHALL show the live Top_Guess as a button, and a tap SHALL send an `answer` message with that label and confidence.
2. WHEN the fuse reaches zero, THE Room_DO SHALL lock the canvas, enter the pick phase and set an alarm `PICK_WINDOW_MS` later. The balloon of the fuse stays at its full size, trembling, during the pick phase (docs/design/motion-and-strata.md section 6).
3. WHEN the pick phase starts, THE Holder's client SHALL run the final inference, send the final Top_Guess to the Room_DO at once without waiting for `GUESS_BROADCAST_MS`, and show the Top_Guess as a one-tap button with a countdown of the Pick_Window.
4. WHEN the Holder taps "not this?", THE room client SHALL show the Alternatives and a "none of these" button.
5. WHEN the Room_DO receives an `answer` during the drawing phase or the pick phase, THE Room_DO SHALL accept it only if the label is in the turn's Class_List, is not a tombstone and has a confidence of at least `CONFIRM_CONFIDENCE_MIN`.
6. IF the pick-phase alarm fires with no `answer` and the final Top_Guess is in the turn's Class_List, is not a tombstone and has a confidence of at least `CONFIRM_CONFIDENCE_MIN`, THEN THE Room_DO SHALL accept the final Top_Guess as the answer.
7. IF the pick-phase alarm fires with no accepted answer and no valid final Top_Guess, THEN THE Room_DO SHALL burn the turn and remove one heart from the Holder.
8. WHEN the Holder picks "none of these", THE Room_DO SHALL burn the turn and remove one heart from the Holder.
9. THE client SHALL label the Pick_Window as extra time after the fuse so that the fuse display stays honest.
10. WHEN the answer is accepted in the pick phase, THE Room_DO SHALL treat it the same as an accepted answer before the fuse ended.
11. THE Room_DO SHALL record the label and confidence without checking the image (decisions S8).

### Requirement 7: Responsive canvas

**User Story:** As a phone player, I want the canvas to use most of my screen, so that drawing is comfortable.

#### Acceptance Criteria

1. THE canvas SHALL keep the logical size 320×240 and the vector stroke format of canvas-engine.
2. THE canvas SHALL scale up to the largest size that fits the available width and height while keeping the 4:3 aspect ratio.
3. THE canvas SHALL scale with nearest-neighbour rendering so that strokes stay aliased.
4. THE canvas SHALL map pointer positions to integer logical coordinates at any scale.
5. WHEN the window or orientation changes, THE canvas SHALL rescale without losing strokes.
6. THE canvas page SHALL keep the toolbar, the fuse bar and the Confirm controls visible without scrolling at 375 px width.
7. THE Recognizer input SHALL not depend on the display size.

## Open questions

None.
