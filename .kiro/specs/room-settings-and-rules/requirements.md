# Requirements Document

## Introduction

This spec defines what a host can configure for a Ghost Room and the match rules that follow from those settings. The rules are hot-potato turns with a visible fuse: a burnt fuse costs a heart, surviving earns points that win hearts back, and the last player with hearts wins. Settings live in one typed Zod schema with defaults and bounds, shared by frontend and backend.

Transport, timing and cost are in [room-realtime-do](../room-realtime-do/requirements.md). The submit button and the Outcome values are in [recognition-and-confirm](../recognition-and-confirm/requirements.md). The shared package is in [fe-be-contract](../fe-be-contract/requirements.md).

The fixed prompt data, tiers and theme selection are in [recognition-and-confirm](../recognition-and-confirm/requirements.md) Requirement 4. Power-up prices, the purchase and the Purchase_Proof are in [power-ups](../power-ups/requirements.md); the room screens for a power-up are in [ghost-rooms](../ghost-rooms/requirements.md) Requirement 18. The public room list and its cap are in ghost-rooms Requirement 3.

## Glossary

- **Room_Settings**: The object validated by `roomSettingsSchema` in the Contract_Package.
- **Room_DO**: The Durable Object that runs one room (see room-realtime-do).
- **Heart**: One life. The `lives` count of a player.
- **Fuse**: The countdown on a turn. When it ends with no accepted submit, the holder loses a Heart. There is no extra time after it.
- **Holder**: The player whose turn it is.
- **Category_Pool**: The list of category ids the match draws prompts from. Each id is a theme of the fixed prompt data module in the Contract_Package (a named group of QuickDraw classes with fixed tiers).
- **Fuse_Balloon**: The crayon pumpkin balloon at the centre of the room screen that shows the Fuse by inflating (see `docs/design/motion-and-strata.md` section 6).
- **Lap**: One full pass of the turn order over living players.
- **Linked_Player**: A player with a linked Google or Discord account.
- **Guest**: A Supabase anonymous user.
- **Power_Up**: An item redeemed with points that helps the Holder in one turn (power-ups spec).
- **Purchase_Proof**: The short-lived signed proof of a power-up purchase, checked by the Room_DO (room-realtime-do).

## Requirements

### Requirement 1: Settings schema

**User Story:** As a host, I want a small set of clear settings, so that I can set up a room in seconds.

#### Acceptance Criteria

1. THE Contract_Package SHALL export `roomSettingsSchema` with the fields, ranges and defaults in the table below.
2. THE schema SHALL apply a default to every omitted field, so that `parse({})` returns a valid Room_Settings.
3. IF a field is outside its range, or `maxLives` is below `startingLives`, or a category id in `categoryPool` does not exist, THEN THE Room_DO SHALL reject the settings with a validation error and keep the previous settings.
4. THE frontend SHALL build its settings form from the schema bounds and defaults and hold no second copy of them.
5. FOR ALL valid Room_Settings, parsing the JSON form then serialising then parsing SHALL return an equal object (round-trip property).

| Field               | Default                      | Range                                                                      |
| ------------------- | ---------------------------- | -------------------------------------------------------------------------- |
| `visibility`        | `public`                     | `public` or `private`; `public` needs a free public slot (Requirement 2.8) |
| `maxPlayers`        | 8                            | 2 to 8                                                                     |
| `startingLives`     | 2                            | 1 to 5                                                                     |
| `maxLives`          | 3                            | `startingLives` to 5                                                       |
| `fuseSeconds`       | 15                           | 8 to 30                                                                    |
| `fuseShrinkSeconds` | 1 per Lap                    | 0 to 3, with a floor of 6 seconds for the fuse                             |
| `healPoints`        | 300                          | `null` (off) or 100 to 1000                                                |
| `maxPoints`         | `null` (off)                 | `null` or 500 to 5000                                                      |
| `categoryPool`      | all room-eligible categories | 1 or more category ids                                                     |
| `chatEnabled`       | `true`                       | boolean                                                                    |

### Requirement 2: Configuring in the lobby

**User Story:** As a host, I want to change settings before the match and have them locked after it starts, so that nobody changes the rules mid-game.

#### Acceptance Criteria

1. WHILE the room is in the lobby phase, THE Room_DO SHALL accept a settings change only from the host.
2. WHEN the host changes a setting, THE Room_DO SHALL validate the full object and broadcast the new Room_Settings to every connection.
3. WHEN the host starts the match, THE Room_DO SHALL lock the Room_Settings until the match ends.
4. IF a settings change arrives while the match is running or from a non-host, THEN THE Room_DO SHALL ignore it and answer with an `error` message with the code `settings_locked` or `not_host`.
5. WHEN the match ends and the room returns to the lobby, THE Room_DO SHALL unlock the Room_Settings and keep the last values.
6. WHEN `maxPlayers` is set below the number of players present, THE Room_DO SHALL reject the change.
7. WHILE no category in the Category_Pool has at least `ROOM_CATEGORY_MIN_UNUSED` unused classes, or the Category_Pool holds only categories with fewer than 8 classes and 3 or more players are present, THE Room_DO SHALL refuse to start with the error code `pool_too_small`, and the client SHALL show the generic start error (decided 2026-12-03: no reason text for now, so no contract change).
8. IF the host sets `visibility` to `public` while the Lobby_DO lists `PUBLIC_ROOMS_MAX` rooms, THEN THE Room_DO SHALL keep the room private and answer with an `error` message with the code `public_rooms_full` (decisions A30).
9. WHEN the host sets `visibility` to `private`, THE Room_DO SHALL remove the room's card from the Lobby_DO list.

### Requirement 3: Hot-potato turns and the visible fuse

**User Story:** As a player, I want to feel the fuse burning down, so that I can plan my drawing without reading a clock.

#### Acceptance Criteria

1. WHEN a turn starts, THE Room_DO SHALL pick the next living player in turn order as the Holder.
2. THE Room_DO SHALL set the fuse for Lap L to `max(6, fuseSeconds - fuseShrinkSeconds * L)` seconds, where L counts completed Laps. Requirement 8 adds one reset of that length per turn.
3. WHEN a turn starts, THE client SHALL show the Fuse_Balloon to the Holder and to every spectator, and SHALL inflate it from 100% to 160% of its size in proportion to the share of the Fuse that has passed.
4. WHILE the Fuse is below 40% used, THE Fuse_Balloon SHALL breathe gently; WHILE it is between 40% and 66% used, THE Fuse_Balloon SHALL wobble; WHILE it is above 66% used, THE Fuse_Balloon SHALL turn red-orange, shake and show sweat drops.
5. THE client SHALL show no seconds number and no countdown text during a turn, except under reduced motion.
6. WHERE the user prefers reduced motion, THE client SHALL show the remaining time as a whole-second number and a bar that steps once per second, and SHALL step the Fuse_Balloon size every 10% instead of inflating it smoothly.
7. WHEN the Fuse alarm fires with no accepted submit, THE client SHALL pop the Fuse_Balloon on the Holder at once, because the turn is burnt with Outcome `timed_out` and no pick window follows.
8. WHEN the Holder's submit is accepted before the Fuse ends, THE Room_DO SHALL pass the turn to the next living player and THE client SHALL deflate the Fuse_Balloon and hop it to the next Holder.
9. THE client SHALL derive the balloon size from the server clock (the received Fuse duration and the server sequence number), so that a player who joins mid-turn sees the correct size.
10. THE Room_DO SHALL remain the only owner of the Fuse timer; the Fuse_Balloon SHALL be a display of that timer and SHALL never decide a turn.
11. WHEN a `submit` is rejected because its label is off prompt or a Tombstone, THE Room_DO SHALL keep the Fuse running, leave the turn undecided and change no Heart, so that the Holder can keep drawing and submit again until the Fuse ends.
12. THE Room_DO SHALL never read the reported confidence when it judges a `submit` (decisions S60).

### Requirement 4: Hearts

**User Story:** As a player, I want failing to cost a heart and surviving to win it back, so that the match has tension and a path to recovery.

#### Acceptance Criteria

1. WHEN the fuse ends with no accepted submit, THE Room_DO SHALL remove one Heart from the Holder and pass the turn on.
2. WHEN a player's Hearts reach zero, THE Room_DO SHALL mark that player out and make that player a spectator for the rest of the match.
3. WHEN a player completes a Lap with at least one Heart, THE Room_DO SHALL add survival points to that player; the survival value is the constant `SURVIVAL_POINTS_PER_LAP`, default 50.
4. WHEN a valid answer is accepted, THE Room_DO SHALL add 100 points plus the rarity bonus `TIER_ROOM_BONUS` of the confirmed class's fixed tier in the turn's theme (Crumb 0, Pebble 40, Nugget 80, Crystal 120, Relic 160, Moonstone 200).
5. WHERE `healPoints` is not `null`, WHEN a player's points cross another multiple of `healPoints`, THE Room_DO SHALL add one Heart, up to `maxLives`.
6. WHERE `healPoints` is `null`, THE Room_DO SHALL give no Hearts for points.
7. WHEN a heal would pass `maxLives`, THE Room_DO SHALL keep the heal counter progress and add no Heart.
8. FOR ALL sequences of turn events, a player's Hearts SHALL stay between 0 and `maxLives`.

### Requirement 5: Winning and results

**User Story:** As a player, I want a clear winner, so that the match has a result worth sharing.

#### Acceptance Criteria

1. WHEN one or zero players hold Hearts, THE Room_DO SHALL end the match; the last player holding Hearts SHALL be the winner.
2. WHERE `maxPoints` is not `null`, WHEN a player's points reach `maxPoints`, THE Room_DO SHALL end the match and name that player the winner.
3. WHEN the match ends and no player holds Hearts, THE Room_DO SHALL name as winner the player with the most points, then the most Hearts at the last turn, then the earliest join time.
4. WHEN the match ends because no category in the Category_Pool can supply an unused class (Requirement 7), THE Room_DO SHALL order standings by points, then Hearts, then earliest join time, and name the first player the winner.
5. WHEN the match ends with a winner, THE Room_DO SHALL record a result only for each Linked_Player in the match, and SHALL record no result, win or points for any Guest.
6. THE client SHALL show a Guest a prompt to link an account to keep wins and points.
7. WHEN a Guest later links an account, THE app SHALL not back-fill earlier matches.
8. THE app route called by the Room_DO at match end SHALL credit room points to the ledger only for a match with at least 3 players on distinct user ids. The credit is the final in-match points divided by `ROOM_POINTS_RATE` (10), rounded down, plus `ROOM_WIN_BONUS` (25) for the winner, capped at `ROOM_POINTS_DAILY_MAX` (300) per Linked_Player per UTC day (ghost-rooms Requirement 15, A33).

### Requirement 6: Chat setting

**User Story:** As a host, I want to turn chat off, so that a room for friends or younger players stays quiet.

#### Acceptance Criteria

1. WHERE `chatEnabled` is `true`, THE Room_DO SHALL relay chat messages at no more than one message per `CHAT_MIN_INTERVAL_MS` per player (see room-realtime-do Requirement 4).
2. WHERE `chatEnabled` is `false`, THE Room_DO SHALL drop chat messages and the client SHALL hide the chat panel.
3. THE client SHALL show a visible chat on or off indicator in the lobby.

### Requirement 7: Category exhaustion

**User Story:** As a player, I want prompts that do not repeat and a category that changes before it runs dry, so that a long match stays fresh.

#### Acceptance Criteria

1. THE Room_DO SHALL pick each prompt theme only from the fixed prompt data module of the Contract_Package, from the themes in the Category_Pool, and SHALL read no database.
2. WHEN the current category has fewer than `ROOM_CATEGORY_MIN_UNUSED` unused classes left, THE Room_DO SHALL pick another theme from the Category_Pool with at least that many unused classes and send a `category_change` notice to every connection.
3. WHEN a class is used in a match, THE Room_DO SHALL record it as a tombstone and SHALL never accept it again in that match, in any theme.
4. WHEN no category in the Category_Pool has at least `ROOM_CATEGORY_MIN_UNUSED` unused classes, THE Room_DO SHALL end the match as in Requirement 5.4.
5. THE client SHALL show the new category name for the first turn after a `category_change` notice.
6. THE Contract_Package SHALL export `ROOM_CATEGORY_MIN_UNUSED` (3) and the pure `pickNextTheme` and `unusedClasses` functions the Room_DO calls.

### Requirement 8: Power-ups during a turn

**User Story:** As the Holder, I want a power-up to refill my fuse, so that redeeming help mid-turn is worth its points.

#### Acceptance Criteria

1. THE Room_DO SHALL accept a power-up only from the Holder, only for the current turn id, only while the turn is undecided and only with a Purchase_Proof that passes the room-realtime-do check.
2. THE Room_DO SHALL accept at most one power-up per turn (decisions A29) and reject a second with the reason `power_up_limit`.
3. WHILE the Holder's client shows the `RedeemDialog`, THE Room_DO SHALL keep the Fuse running and SHALL never pause it (decisions S64).
4. WHEN the Room_DO accepts a power-up, THE Room_DO SHALL reset the Fuse to the full length of Requirement 3.2 for the turn's Lap, counted from the moment of acceptance, and move the Fuse alarm to match.
5. WHEN the Room_DO resets the Fuse, THE Room_DO SHALL keep the turn id, the canvas, the Hearts, the points, the Tombstones, the Lap count and the turn order unchanged.
6. THE Fuse of every later turn SHALL follow Requirement 3.2 with no carry-over from a reset.
7. WHEN the Fuse alarm fires before a power-up is accepted, THE Room_DO SHALL burn the turn under Requirement 4.1 and reject the late power-up with the reason `wrong_turn` (room-realtime-do Requirement 8), which power-ups refunds.
8. WHEN the Fuse is reset, THE client SHALL restart the Fuse_Balloon at 100% and its breathing, wobble and sweat stages from the new duration (Requirement 3.3 and 3.4).
9. FOR ALL sequences of power-up uses in one turn, at most one SHALL be accepted, and the Fuse SHALL never exceed the turn's full length (property test).

## Open questions

1. Should the default visibility be `public` or `private`? Recommended default: `public`.
2. Is `SURVIVAL_POINTS_PER_LAP` 50 right? Recommended default: 50, tuned after the first playtest.
3. Do Guests earn any room points that count? Recommended default: no; Guests play and see in-match points but nothing is written.
4. Should a host be able to turn power-ups off for a room? Recommended default: no setting; power-ups are allowed in every room (decisions S64).
