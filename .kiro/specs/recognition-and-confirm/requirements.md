# Requirements Document

## Introduction

This spec defines how OddSketch reads a doodle, which prompts the game draws and how the player confirms the result. A pretrained QuickDraw model (DoodleNet first) runs in the browser on a throttle. While the player draws, the screen shows the model's top guess. Because the model only predicts, the player confirms the label to submit: the top guess with one tap, an alternative, or "none of these". The same confirm step works in the Daily Dig and in Ghost Rooms, where it runs against the fuse. The spec also fixes the inference and broadcast rates, the adaptive pool of prompt classes and how the canvas uses the screen.

There is no custom model training. Spike S1 chooses between pretrained models (decisions S26).

Related specs: [room-realtime-do](../room-realtime-do/requirements.md) (rate constants, message billing and the guess message), [room-settings-and-rules](../room-settings-and-rules/requirements.md) (fuse and match rules), [daily-dig](../daily-dig/requirements.md) (daily prompt and scoring), [canvas-engine](../canvas-engine/requirements.md) (stroke format), [admin-console](../admin-console/requirements.md) (Prompt classes view), [fe-be-contract](../fe-be-contract/requirements.md) (contract).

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
- **Category**: A named group of Classes.
- **Class_List**: The fixed list of Classes that a prompt accepts.
- **Outcome**: One of `confirmed`, `timed_out` or `rejected`, recorded per attempt (Requirement 4).
- **Class_Pool**: The `class_pool` table with a status per Class.
- **Active_Pool**: The Classes whose status is not `retired`, grouped by Category.
- **Fallback_Pool**: The fixed list `FALLBACK_CLASSES` in code.

## Requirements

### Requirement 1: Pretrained model and class mapping

**User Story:** As the team, I want a pretrained model with a fixed class list per prompt, so that no training work is needed and results are predictable.

#### Acceptance Criteria

1. THE Recognizer SHALL use a pretrained QuickDraw classifier and SHALL include no model training code or training data in the repository.
2. THE Recognizer SHALL keep the contract `recognizeDoodle(pixels: ImageData): Promise<{label, confidence}[]>` returning the three highest Guesses, best first, and `preloadRecognizer()` (TRACKER T1).
3. EACH prompt and Category SHALL map to a Class_List of 5 to 12 Classes that exist in the model's label set.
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

### Requirement 4: Class pool and outcomes

**User Story:** As the team, I want prompts to rotate and to drop classes that players cannot get recognised, so that rounds stay fair and varied without hand tuning.

#### Acceptance Criteria

1. THE Contract_Package SHALL export `RECENT_DAYS_NO_REPEAT` (14), `ROOM_CATEGORY_MIN_UNUSED` (3), `CLASS_MIN_SAMPLE` (30), `CLASS_DEMOTE_BELOW` (0.25), `CLASS_RETIRE_BELOW` (0.10), `CLASS_PROMOTE_ABOVE` (0.60) and the list `FALLBACK_CLASSES`.
2. THE selector SHALL give a Class a weight of 1 when its status is `active`, 2 when `promoted`, 0.25 when `demoted` and 0 when `retired`.
3. WHEN the daily prompt is chosen, THE selector SHALL pick a Category not used in the last 3 days where the pool allows it, and a Category SHALL be eligible only when at least 5 of its Classes are selectable and unused in the last `RECENT_DAYS_NO_REPEAT` days.
4. THE daily Class_List SHALL be the chosen Category's selectable Classes that were not used in the last `RECENT_DAYS_NO_REPEAT` days.
5. IF no Category is eligible, THEN THE selector SHALL choose from the Fallback_Pool.
6. WHEN a room needs a new prompt, THE selector SHALL pick only a Class from the class-pool snapshot that is not `retired` and was not used in the match (see room-settings-and-rules Requirement 7).
7. WHEN `rooms.create` initialises a room, THE app server SHALL pass a snapshot of `class_pool` statuses to the Room_DO, and the Room_DO SHALL select Classes from that snapshot and never read Postgres.
8. THE selector, weights and status rules SHALL be pure functions in `packages/shared/contract`, and code under `workers/` SHALL import them from there and not from `src/`.
9. THE client SHALL report an Outcome with each submission: `confirmed` when the player confirmed a label in the prompt's Class_List at a confidence of at least `CONFIRM_CONFIDENCE_MIN`, `timed_out` when the fuse or the 20-second round ended with no confirmation, and `rejected` when the player chose "none of these" or confirmed a label outside the Class_List, and the Outcome SHALL belong to the prompt Class.
10. THE server SHALL store the reported Outcome unchecked against the image (decisions S8), and the daily and rooms routers SHALL be the only writers.
11. THE platform schema SHALL hold `class_outcomes_daily(label text, day date, confirmed int, timed_out int, rejected int, primary key(label, day))`.
12. THE platform schema SHALL hold `class_pool(label text primary key, status enum active|promoted|demoted|retired, pinned boolean, override_by uuid null, override_reason text null, updated_at)`.
13. WHEN an Outcome is recorded, THE server SHALL increment the matching counter for the Class and the UTC day in one atomic upsert and SHALL store no user id with it; WHEN a daily submission has a null label, THE server SHALL write no counter row.
14. WHEN a room match ends, THE Room_DO SHALL include the Outcome of every turn in the match-result call, so that the counts cover Guests and Linked_Players alike (see room-realtime-do Requirement 6).
15. THE nightly cron job SHALL delete `class_outcomes_daily` rows older than 90 days.
16. THE nightly cron job SHALL recompute each Class status from the sum of the last 30 days of `class_outcomes_daily`, with success rate equal to `confirmed` divided by attempts and attempts equal to the sum of the three counters.
17. WHEN attempts are below `CLASS_MIN_SAMPLE`, THE cron job SHALL keep the current status.
18. WHEN attempts are at least `CLASS_MIN_SAMPLE` and the success rate is below `CLASS_DEMOTE_BELOW`, THE cron job SHALL set the status `demoted`.
19. WHEN attempts are at least 100 and the success rate is below `CLASS_RETIRE_BELOW`, THE cron job SHALL set the status `retired`.
20. WHEN attempts are at least `CLASS_MIN_SAMPLE` and the success rate is above `CLASS_PROMOTE_ABOVE`, THE cron job SHALL set the status `promoted`.
21. WHEN attempts are at least `CLASS_MIN_SAMPLE` and the success rate is between the demote and promote bounds, THE cron job SHALL set the status `active`.
22. THE cron job SHALL skip every row with `pinned = true` and SHALL never set `retired` on a Class in `FALLBACK_CLASSES`; such a Class becomes `demoted` instead.
23. THE `FALLBACK_CLASSES` list SHALL hold at least 40 easy Classes in code and SHALL not depend on the database.
24. WHEN a Category has fewer than 8 selectable Classes in the Active_Pool, or `class_pool` is empty or unreadable, THE selector SHALL choose from the Fallback_Pool.
25. THE admin console SHALL show a "Prompt classes" view with per-Class counts, success rate and status, and staff SHALL be able to pin, retire, restore or reset a Class (see admin-console).
26. WHEN staff pin, retire, restore or reset a Class, THE server SHALL set the status, `pinned`, `override_by` and `override_reason` accordingly, and SHALL write one `admin_audit` row; "reset" SHALL set `active`, clear `pinned` and delete that Class's outcome rows.
27. WHEN staff add a Class to a Category, THE server SHALL accept it only if the label is in the model's label list.
28. THE Contract_Package SHALL export the model's label list, and a unit test SHALL fail when any Class in a Category or in `FALLBACK_CLASSES` is missing from it.
29. FOR ALL selections, THE selected Class SHALL not be `retired` (invariant).
30. FOR ALL daily selections over a sequence of days with a pool larger than `RECENT_DAYS_NO_REPEAT`, THE selector SHALL not repeat a Class within `RECENT_DAYS_NO_REPEAT` days (invariant).

### Requirement 5: Confirming in the Daily Dig

**User Story:** As a daily player, I want to choose what the AI should record, so that a wrong first guess does not ruin my one ranked try.

#### Acceptance Criteria

1. WHEN the 20-second round ends, THE daily screen SHALL run the final inference and show the Top_Guess as one large "confirm" button.
2. WHEN the player taps "not this?", THE daily screen SHALL show the Alternatives and a "none of these" button.
3. THE daily screen SHALL show "none of these" in the first view too if no Alternatives exist.
4. THE daily screen SHALL mark a Guess whose label is outside the day's Class_List as "off prompt" and still allow the player to confirm it.
5. WHEN the player confirms a Guess, THE client SHALL submit that label, that Guess's confidence and the Outcome.
6. WHEN the player picks "none of these", THE client SHALL submit a null label and the Outcome `rejected`, and the submission SHALL count as invalid with depth 0 and keep the streak (daily-dig Requirement 5.9).
7. THE daily screen SHALL not time the Confirm and SHALL hold the drawing until the player confirms or leaves.
8. IF the player leaves before confirming, THEN THE client SHALL record nothing and the try SHALL stay unused (daily-dig Requirement 3.10).
9. THE server SHALL treat a submission as valid only when the label is in the day's Class_List and the confidence is at least `CONFIRM_CONFIDENCE_MIN`, and SHALL ignore any validity flag from the client.
10. THE server SHALL store the label and the confidence unchecked against the image (decisions S8).
11. IF the canvas is empty at time-up, THEN THE daily screen SHALL skip the Confirm, submit a null label with the Outcome `timed_out` and count the submission as invalid with depth 0.

### Requirement 6: Confirming in a room, against the fuse

**User Story:** As a Holder, I want to confirm the AI's guess in a few seconds, so that a wrong first guess does not cost me a heart.

#### Acceptance Criteria

1. WHILE the Holder is drawing, THE room client SHALL show the live Top_Guess as a button, and a tap SHALL send an `answer` message with that label and confidence.
2. WHEN the fuse reaches zero, THE Room_DO SHALL lock the canvas, enter the pick phase and set an alarm `PICK_WINDOW_MS` later.
3. WHEN the pick phase starts, THE Holder's client SHALL run the final inference, send the final Top_Guess to the Room_DO at once without waiting for `GUESS_BROADCAST_MS`, and show the Top_Guess as a one-tap button with a countdown of the Pick_Window.
4. WHEN the Holder taps "not this?", THE room client SHALL show the Alternatives and a "none of these" button.
5. WHEN the Room_DO receives an `answer` during the drawing phase or the pick phase, THE Room_DO SHALL accept it only if the label is in the turn's Class_List, is not a tombstone and has a confidence of at least `CONFIRM_CONFIDENCE_MIN`.
6. IF the pick-phase alarm fires with no `answer` and the final Top_Guess is in the turn's Class_List, is not a tombstone and has a confidence of at least `CONFIRM_CONFIDENCE_MIN`, THEN THE Room_DO SHALL accept the final Top_Guess as the answer.
7. IF the pick-phase alarm fires with no accepted answer and no valid final Top_Guess, THEN THE Room_DO SHALL burn the turn, record the Outcome `timed_out` and remove one heart from the Holder.
8. WHEN the Holder picks "none of these", THE Room_DO SHALL record the Outcome `rejected`, burn the turn and remove one heart from the Holder.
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
