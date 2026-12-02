# Requirements Document

## Introduction

Ghost Rooms is Pillar 2: two to eight players create or join a room by code or from the public list, then play a hearts-based drawing match. A ghost token passes between living players. The Holder draws something in the current category before the fuse burns out, and a valid unused answer passes the ghost on.

One Cloudflare Durable Object runs each room and is the only authority for turn order, the fuse alarm, hearts, tombstones and standings. Browsers send intent (strokes, the top guess, a submit, chat) and render what the Room_DO sends back. Supabase stays for Auth and Postgres only.

This spec owns the room lifecycle seen by players: create, join, list, lobby, turns, answers, scoring, disconnects, host role, chat and the match result write. It links to the specs that own the details:

- [room-settings-and-rules](../room-settings-and-rules/requirements.md): the settings schema, the fuse formula, hearts, tombstones, category exhaustion, winning, the chat setting and the power-up fuse reset.
- [room-realtime-do](../room-realtime-do/requirements.md): the Worker, the Durable Objects, authentication, rate constants, the lobby list and the result route.
- [recognition-and-confirm](../recognition-and-confirm/requirements.md): the inference throttle, the live top-1 guess, the submit button and the fixed prompt data with its tiers.
- [fe-be-contract](../fe-be-contract/requirements.md): the Contract_Package, message schemas and protocol version.
- [canvas-engine](../canvas-engine/requirements.md): the stroke payload, batcher, receiver and `strokesToImageData`.
- [power-ups](../power-ups/requirements.md): power-up prices, the purchase route, the signed Purchase_Proof and the peek doodles.
- [app-shell-and-comfort](../app-shell-and-comfort/requirements.md): the home village, which uses the room list rules of Requirement 3.

This spec owns the room list rules, the `/rooms` page and the power-up screens of a turn. It does not own the stroke format, the database schema, auth, the points ledger internals, the power-up economy or the CNN.

## Glossary

- **Room_DO**: The Durable Object that runs one room (see room-realtime-do).
- **Lobby_DO**: The Durable Object that holds the public room list.
- **Realtime_Worker**: The Cloudflare Worker that verifies tokens and forwards WebSockets to a Room_DO.
- **Worker_Secret**: The shared secret between the app and the Realtime_Worker.
- **Contract_Package**: The shared package of Zod schemas, types and named constants (see fe-be-contract).
- **Room_Settings**: The object validated by `roomSettingsSchema`.
- **Holder**: The player whose turn it is.
- **Fuse**: The countdown of a turn.
- **Submit_Button**: The "Pass it: <top guess>" button (decisions S59) that sends the Holder's current top-1 guess as a `submit` (recognition-and-confirm Requirement 6).
- **Outcome**: `confirmed`, `timed_out` or `off_theme` (recognition-and-confirm Glossary).
- **Class_List**: The fixed set of QuickDraw class labels a category accepts.
- **Prompt_Data**: The committed module of themes, Class_Lists and tiers in the Contract_Package. The Room_DO imports it and never reads Postgres.
- **Fuse_Balloon**: The crayon pumpkin balloon that shows the Fuse by inflating (room-settings-and-rules Requirement 3).
- **Tombstone**: An answer label already accepted in the current match.
- **Spectator**: A person in the room who is not playing the current match.
- **Linked_Player**: A player with a linked Google or Discord account.
- **Guest**: A Supabase anonymous user.
- **Room_Card**: One public room in the Lobby_DO list.
- **Room_Name**: The display name the Lobby_DO gives a listed room from the fixed `ROOM_NAMES` list in the Contract_Package.
- **Room_State**: `open`, `mid_match` or `full`, derived from a Room_Card by `roomCardState` (Requirement 3.4).
- **Power_Up**: An item bought with points that helps the Holder in one turn (power-ups spec).
- **Purchase_Proof**: The short-lived signed proof the app returns after a power-up purchase (power-ups spec).

## Goals

- Two to eight people on any device can start and finish a match from a 4-letter code or the public list.
- Every browser shows the same turn, hearts, tombstones and standings, because the Room_DO sends the state.
- The match survives the host leaving, a player dropping for under 20 seconds and a late joiner.
- No game server beyond the Cloudflare Worker and Durable Objects.

## Non-goals

- Verifying the drawing against the reported label. The Room_DO stores the client-reported label and confidence unchecked (decisions S8), because nothing valuable rides on room scores.
- Storing drawings or chat.
- Voice chat, emoji reactions, custom prompts, teams and tournaments.
- Visual design of the room screens.

## Constraints

- Pure match logic (class selector, hearts, turn order, rules) lives in `packages/shared/contract` and runs in the Room_DO and in Node unit tests, with no React or DOM imports. `workers/` imports only from it and never from `src/`.
- Room messages are typed by the Contract_Package. A shape change bumps `PROTOCOL_VERSION`.
- The stroke payload is canvas-engine's and travels untouched.
- The room code is 4 upper-case letters.
- At most `PUBLIC_ROOMS_MAX` (20) public rooms exist at a time (decisions A30). The Lobby_DO enforces the cap; clients add no cap of their own.
- `rooms.create` uses `.use(limits.roomCreate)` from `src/server/api/rate-limit.ts`. This spec builds no limiter of its own.

## Requirements

### Requirement 1: Create a room

**User Story:** As a Guest, I want to create a room with my settings, so that friends can join with a code.

#### Acceptance Criteria

1. WHEN a signed-in player calls `rooms.create` with valid Room_Settings, THE app SHALL initialise a Room_DO through the Realtime_Worker with the Worker_Secret, passing the validated Room_Settings, and return the 4-letter code and the stored settings.
2. THE `rooms.create` procedure SHALL validate its input with `roomSettingsSchema` and SHALL create nothing when validation fails.
3. THE app SHALL choose a code that no live room uses and SHALL retry a bounded number of times when the Room_DO reports the code as taken.
4. IF a player makes an 11th create call within 10 minutes, THEN THE app SHALL reject it with a rate-limit error that says when to retry.
5. WHEN a room is created, THE Room_DO SHALL record the creating player as host.
6. WHEN a room has had no connection for 24 hours, THE Room_DO SHALL delete its stored state.
7. IF `rooms.create` asks for a public room while the Lobby_DO lists `PUBLIC_ROOMS_MAX` rooms, THEN THE app SHALL create nothing and reject the call with the app code `public_rooms_full`.
8. WHEN `rooms.create` is rejected with `public_rooms_full`, THE client SHALL show "All 20 public rooms are in use. Make a private room and share its code instead.", with the number taken from `PUBLIC_ROOMS_MAX`, and the buttons "Make it private" and "Cancel".
9. WHEN the player taps "Make it private", THE client SHALL call `rooms.create` again with the same Room_Settings and `visibility` set to `private`.
10. WHEN the player taps "Cancel", THE client SHALL create nothing and keep the create dialog open with the entered settings.

### Requirement 2: Join a room

**User Story:** As a Guest, I want to join by code or from the public list, so that I can play without an account.

#### Acceptance Criteria

1. WHEN a player enters a code or taps a room card, THE client SHALL open a WebSocket to `/rooms/<CODE>` with the Supabase access token.
2. IF the room does not exist, THEN THE Realtime_Worker SHALL answer 404 and THE client SHALL show "Room full or gone" with a link back to the room list.
3. IF the number of people in the room is already `maxPlayers`, THEN THE Room_DO SHALL refuse the join with a `room_full` error and THE client SHALL show the same message.
4. WHEN a connection is accepted, THE Room_DO SHALL send `hello` and then a snapshot (Requirement 11), and SHALL broadcast the player's handle, character, hearts and ready state.
5. WHEN a second connection arrives for the same user id, THE Room_DO SHALL close the older connection and keep one player.
6. WHEN the page opens `/rooms/[code]` for a code already joined in this tab, THE client SHALL not open a second WebSocket.

### Requirement 3: Public room list

**User Story:** As a player, I want to see every public room with its name, seats and state, so that I can jump into one.

The `/rooms` page (Requirement 17) and the home village (app-shell-and-comfort, village layout) both follow these rules.

#### Acceptance Criteria

1. THE Lobby_DO SHALL list at most `PUBLIC_ROOMS_MAX` (20) Room_Cards at any time (decisions A30; room-realtime-do Requirement 3).
2. WHEN a viewer opens a room list, THE client SHALL show every Room_Card the Lobby_DO sends, apply each later change and drop no card for layout reasons.
3. THE Room_Card SHALL show the Room_Name, the room code, the player count as "N of M players", the Room_State and the host handle.
4. THE `roomCardState` function SHALL return `full` when the player count is at least `maxPlayers`, otherwise `mid_match` when the phase is `playing`, otherwise `open`.
5. WHILE a room is `full`, THE client SHALL show its card with the label "Full", and THE card SHALL be neither a link nor a button.
6. WHEN a viewer taps an `open` card, THE client SHALL join that room as a player (Requirement 2).
7. WHEN a viewer taps a `mid_match` card, THE client SHALL join that room, and THE Room_DO SHALL admit the viewer as a Spectator until the match ends (Requirement 9.5).
8. THE `sortRoomCards` function SHALL order cards `open` first, then `mid_match`, then `full`, and within one state by most players, then Room_Name, then code.
9. THE client SHALL never receive a Room_Card for a private room, and a private room SHALL be joinable by code only.
10. WHEN a room's card is first listed, THE Lobby_DO SHALL give it a Room_Name from `ROOM_NAMES` that no other listed card uses, and keep that name until the card is removed.
11. WHEN two rooms ask for the last free public slot at once, THE Lobby_DO SHALL grant exactly one and refuse the other with `public_rooms_full`.
12. WHEN no card exists, THE client SHALL show the empty state "No public rooms yet" with the line "Create a room and copy the invite link to bring friends in."
13. THE client SHALL treat the list as read-only and SHALL ignore a message that fails the card schema.
14. THE ghost-rooms barrel SHALL export `roomCardState`, `sortRoomCards` and `useRoomList`, and the home village SHALL use them with no second copy of these rules.

### Requirement 4: Lobby, ready and start

**User Story:** As a host, I want to see who is here and start when ready, so that nobody is dropped into a half-started match.

#### Acceptance Criteria

1. WHILE the room is in the lobby phase, THE client SHALL show the code, an invite link, the player slots with characters, the Room_Settings and each player's ready state.
2. WHEN the host changes a setting, THE Room_DO SHALL validate and broadcast it as room-settings-and-rules Requirement 2 describes.
3. WHEN a non-host player toggles ready, THE Room_DO SHALL update that player's ready state and broadcast it.
4. THE Room_DO SHALL accept `start` only from the host, with at least 2 players present and every non-host player ready.
5. WHEN the host starts the match, THE Room_DO SHALL create a match id, fix the turn order by join time then user id, set every player's hearts and points from the Room_Settings, lock the settings and start the first turn.
6. IF the category pool is too small to start, THEN THE Room_DO SHALL refuse `start` with the reason of room-settings-and-rules Requirement 2.7.

### Requirement 5: Turns and the fuse

**User Story:** As a player, I want clear turns with a visible fuse, so that I know when it is my go.

#### Acceptance Criteria

1. WHEN a turn starts, THE Room_DO SHALL pick the next living player as the Holder and send `turn_start` with a turn id, the Holder, the category prompt and its Class_List, the lap number, the Fuse duration in milliseconds and a server sequence number.
2. THE Room_DO SHALL set the Fuse for the lap with the formula of room-settings-and-rules Requirement 3 and set a Durable Object alarm for its end.
3. WHEN a client receives `turn_start`, THE client SHALL count the Fuse down with `performance.now` from the received duration and SHALL treat the Room_DO result as final.
4. THE Room_DO SHALL count a lap each time the turn order wraps past its first living player.
5. WHEN a turn starts, THE client SHALL clear its canvas and reset its stroke receiver to sequence 0.
6. WHEN a turn is decided, THE Room_DO SHALL send `turn_result` and wait `TURN_PAUSE_MS` (3000) before the next `turn_start`.
7. THE client SHALL display the Fuse as the Fuse_Balloon of room-settings-and-rules Requirement 3 and SHALL show no seconds number unless the player prefers reduced motion.

### Requirement 6: Drawing, live guess and submitting

**User Story:** As a watcher, I want to see the Holder's strokes and the AI's current guess live, so that the room feels shared.

#### Acceptance Criteria

1. WHILE a player is the Holder, THE client SHALL send canvas-engine stroke batches every `STROKE_BATCH_MS` while drawing and nothing while idle, and THE Room_DO SHALL relay them to the other connections.
2. WHEN a stroke message arrives from the Holder for the current turn id, THE client SHALL apply it with canvas-engine's receiver.
3. IF the receiver reports a gap or a stale message, THEN THE client SHALL request a snapshot, at most once per 2 seconds.
4. WHILE the Holder is drawing, THE Holder's client SHALL run recognition as recognition-and-confirm describes and send the top-1 guess `{label, confidence}` in a `guess` message at most once per `GUESS_BROADCAST_MS`, only when the guess changed.
5. WHEN the Holder clears the canvas, THE Holder's client SHALL send a cleared guess, and THE watchers SHALL show no guess.
6. THE Room_DO SHALL relay the Holder's top-1 guess to watchers, and THE watchers' clients SHALL show it marked as in the Class_List, a Tombstone or off prompt.
7. WHILE the Holder is drawing, THE Holder's client SHALL show the Submit_Button of recognition-and-confirm Requirement 6, and a tap on the enabled button SHALL send a `submit` message with the label and the confidence the button shows.
8. IF a `submit` is rejected, THEN THE Room_DO SHALL send the Holder `submit_rejected` with the reason `off_theme`, keep the Fuse running and the canvas open, and THE Holder SHALL be able to keep drawing and send another `submit` until a `submit` is accepted or the Fuse ends.
9. WHEN the Fuse alarm fires with no accepted `submit`, THE Room_DO SHALL lock the canvas at once and burn the turn with Outcome `timed_out`, with no pick phase, no extra time and no auto-accept of the latest guess.
10. THE room client SHALL show no "not this?" control, no alternatives list and no "none of these" control.

### Requirement 7: Scoring and turn results

**User Story:** As a player, I want accepted answers to score and burnt fuses to cost hearts, so that the match has stakes.

#### Acceptance Criteria

1. THE Room_DO SHALL accept a `submit` only when it comes from the Holder for the current turn id, the turn is undecided, the label is in the turn's Class_List and it is not a Tombstone.
2. WHEN a `submit` is accepted before the Fuse ends, THE Room_DO SHALL decide the turn with Outcome `confirmed`, add its label to the Tombstones, award points and pass the turn on.
3. THE Room_DO SHALL award 100 points plus a rarity bonus for an accepted answer.
4. THE rarity bonus SHALL be `TIER_ROOM_BONUS` of the label's fixed tier in the turn's theme: Crumb 0, Pebble 40, Nugget 80, Crystal 120, Relic 160, Moonstone 200.
5. THE Room_DO SHALL read the tier from the Prompt_Data with `tierOf` and SHALL call no route and no database for it.
6. WHEN a `submit` is rejected, THE Room_DO SHALL leave the turn undecided and change no hearts and no points (Requirement 6.8).
7. WHEN a turn is burnt, THE Room_DO SHALL apply the heart rules of room-settings-and-rules Requirement 4.
8. THE Room_DO SHALL ignore a `submit` for a turn that is already decided.
9. THE Room_DO SHALL apply the no-repeat-answer rule and the category exhaustion rule of [room-settings-and-rules](../room-settings-and-rules/requirements.md).
10. THE `turn_result` message SHALL carry the Outcome (`confirmed` or `timed_out`), the new Tombstone if any, new points, new hearts, players newly out and the standings, so that a client holds the full match state.
11. THE Room_DO SHALL store the reported confidence for stats and SHALL never check it (decisions S8, S60).

### Requirement 8: Match end

**User Story:** As a player, I want the match to end clearly, so that I know who won.

#### Acceptance Criteria

1. THE Room_DO SHALL check for the end of the match after every `turn_result` and every player-out event, using room-settings-and-rules Requirement 5.
2. WHEN the match ends, THE Room_DO SHALL send `match_end` with the final standings, the winner and the reason.
3. THE Room_DO SHALL order the standings and assign placement as room-settings-and-rules Requirement 5 orders them.
4. WHEN the match ends, THE Room_DO SHALL return the room to the lobby phase with the same code, every player not ready and the Room_Settings unlocked.
5. WHEN a room has no connection at match end, THE Room_DO SHALL save no result.

### Requirement 9: Disconnects and rejoining

**User Story:** As a player on a flaky connection, I want a short grace to come back, so that a blip does not cost me the match.

#### Acceptance Criteria

1. WHEN a connection closes mid-match, THE Room_DO SHALL keep the player for `RECONNECT_GRACE_MS` (20 seconds) and count the player as remaining.
2. WHEN the same user id reconnects inside the grace, THE Room_DO SHALL restore the same player with the same hearts, points and turn position and send a snapshot.
3. WHEN the grace passes with no reconnect, THE Room_DO SHALL mark the player out for the rest of the match and re-check the match end.
4. IF the Holder disconnects, THEN THE Room_DO SHALL let the Fuse run to its end and apply the normal rules.
5. WHEN a player returns after the grace, or joins during a match for the first time, THE Room_DO SHALL admit that person as a Spectator.
6. THE room client SHALL reconnect as room-realtime-do Requirement 5 describes.

### Requirement 10: Host role

**User Story:** As a player, I want the game to keep going when the host leaves, so that a closed laptop does not end the match.

#### Acceptance Criteria

1. THE host role SHALL carry settings and start rights only and no timing duty (see room-realtime-do Requirement 1).
2. WHEN the host leaves or the host's grace passes, THE Room_DO SHALL give the host role to the earliest-joined remaining player, ordered by join time then user id, and broadcast the new host id.
3. WHEN the host role changes, THE client SHALL show a toast that names the new host.
4. WHEN the host role changes, THE Room_DO SHALL leave the running turn, its Fuse and its canvas untouched.
5. WHEN a former host returns, THE Room_DO SHALL not give the host role back.
6. WHEN the host role changes in a public room, THE Room_DO SHALL update the host handle on its Lobby_DO card.
7. IF the Room_DO restarts during a turn, THEN THE Room_DO SHALL restart that turn with a full Fuse and a blank canvas, and THE clients SHALL reset on the new `turn_start`.

### Requirement 11: Late joiners and snapshots

**User Story:** As someone who joins mid-turn, I want to see the drawing so far, so that I am not looking at a blank canvas.

#### Acceptance Criteria

1. WHEN a connection is accepted or a client requests one, THE Room_DO SHALL send a snapshot with the Room_Settings, phase, players, Tombstones, current turn with its `powerUpUsed` flag, the remaining Fuse in milliseconds, the current strokes and the next stroke sequence number.
2. WHEN a client receives a snapshot, THE client SHALL check the strokes with canvas-engine's `validateDrawing` and the sequence number as an integer of at least 0, and SHALL drop the snapshot when either fails.
3. WHEN a valid snapshot arrives, THE client SHALL reset its receiver and match state from it and count the remaining Fuse with `performance.now`.
4. THE Room_DO SHALL answer at most one snapshot request per connection every 2 seconds.

### Requirement 12: Chat

**User Story:** As a player, I want to chat during the match, so that the room feels social.

#### Acceptance Criteria

1. WHERE `chatEnabled` is `true`, THE Room_DO SHALL let anyone in the room, including Spectators, send text chat for the whole match.
2. THE Room_DO SHALL cap a message at 140 characters and accept at most one message per `CHAT_MIN_INTERVAL_MS` from a player, dropping the extras.
3. THE Room_DO SHALL pass each message through the profanity filter before relaying it.
4. THE client SHALL disable the send control while the interval applies and SHALL render chat as plain text, never as HTML.
5. THE Room_DO SHALL not store chat and SHALL not hide answer labels in chat.
6. WHERE `chatEnabled` is `false`, THE chat behaviour of room-settings-and-rules Requirement 6 SHALL apply.

### Requirement 13: Rates and message limits

**User Story:** As the owner, I want every rate named and limited, so that one noisy browser cannot break a room or raise the bill.

#### Acceptance Criteria

1. THE client and the Room_DO SHALL use the Rate_Constants of room-realtime-do Requirement 4 and SHALL hold no second copy of them.
2. THE Contract_Package SHALL define a size cap for every incoming message type, and THE Room_DO SHALL apply room-realtime-do Requirements 2.6 to 2.8 to messages above it.
3. THE Contract_Package SHALL cap a snapshot below the Worker's WebSocket message limit, with room for a drawing of 128 KB (canvas-engine `LIMITS.maxBytes`).
4. WHEN the 8-client, 5-minute run of spike S2 completes, THE median stroke latency SHALL be under 150 ms.

### Requirement 14: Room categories

**User Story:** As a host, I want categories that suit a room, so that tombstones do not run dry.

#### Acceptance Criteria

1. THE Room_DO SHALL draw each turn's category from the `categoryPool` of the Room_Settings.
2. THE category catalogue SHALL be the daily-dig theme list in the Prompt_Data, each theme being an id, a prompt line and a Class_List of 5 to 12 labels with fixed tiers (see recognition-and-confirm Requirements 1 and 4).
3. WHERE the pool has more than one theme, THE Room_DO SHALL not pick the same theme twice in a row.
4. WHERE the pool is one theme, THE Room_DO SHALL use it until room-settings-and-rules exhaustion rules apply.
5. WHEN the Room_DO changes category during a match, THE client SHALL show the `category_change` notice of [room-settings-and-rules](../room-settings-and-rules/requirements.md).
6. WHEN the current theme has fewer than `ROOM_CATEGORY_MIN_UNUSED` unused classes, THE Room_DO SHALL pick another theme from the pool with `pickNextTheme` of recognition-and-confirm Requirement 4, read only the Prompt_Data, never read Postgres and never accept a class already used in the match.

### Requirement 15: Saving the result

**User Story:** As a winner, I want my result and points recorded, so that the match counts.

#### Acceptance Criteria

1. WHEN a match ends with a winner, THE Room_DO SHALL call the server-only app route of room-realtime-do Requirement 6 with the match id, room code and the standings of Linked_Players.
2. THE route SHALL be idempotent on the match id: a repeat creates nothing new and credits nothing twice.
3. WHEN the route succeeds, THE app SHALL store a `match_results` row kept 30 days and credit each Linked_Player the final in-match points divided by `ROOM_POINTS_RATE` (10), rounded down, with reason `room_answer`, plus `ROOM_WIN_BONUS` (25) to the winner with reason `room_win` (A33).
4. THE app SHALL credit nothing for a Guest and nothing for a match with fewer than 3 players on distinct user ids.
5. THE app SHALL credit through `earnPlayPoints`, so that a player gets at most `ROOM_POINTS_DAILY_MAX` (300) room points per UTC day across `room_answer` and `room_win`, within `DAILY_POINTS_CAP` (sponsor-and-cosmetics Requirement 5).
6. WHEN a credit would pass the cap, THE app SHALL credit only the part up to the cap, still store the `match_results` row and still return success.
7. WHEN two matches for the same player are recorded at once, THE app SHALL lock the players' rows before reading the day's total, so that the cap holds.
8. THE route SHALL return `{ recorded, credited }`, where `credited` lists `{ playerId, points }` for each player the ledger credited; a repeat of a stored match id returns `recorded: false` and `credited: []`.
9. WHEN the route returns, THE Room_DO SHALL send the credited points to the room, and THE match-end screen SHALL show a Linked_Player's credited points as points earned.
10. THE app SHALL fill each standing's handle on the server from the player's row, falling back to `Player`.
11. THE `rooms.recordMatch` browser procedure SHALL not exist.
12. THE in-match points of Requirement 7 SHALL stay gameplay points for hearts and standings. Only the credit of 15.3 SHALL reach the points ledger.
13. The stored standings and a Guest winner follow [room-results-guests](../room-results-guests/requirements.md).

### Requirement 16: Untrusted messages

**User Story:** As the owner, I want every incoming message checked, so that a bad client cannot corrupt a room.

#### Acceptance Criteria

1. THE Room_DO SHALL validate every incoming message with its Contract_Package schema and SHALL drop and count any that fail.
2. THE Room_DO SHALL take the sender's identity from the verified token and ignore any identity in a message body.
3. THE Room_DO SHALL accept `stroke`, `guess`, `submit` and `power_up` only from the current Holder for the current turn id.
4. THE Room_DO SHALL accept settings changes and `start` only from the host.
5. THE client SHALL ignore a server message whose turn id or match id is not the current one, except `turn_start` and `snapshot`.
6. THE client SHALL never render received text as HTML and SHALL clamp displayed handles to the platform's handle rules.

### Requirement 17: The `/rooms` page

**User Story:** As a player on any device, I want to create or join a room first and then browse every public room, so that I get into a match fast.

#### Acceptance Criteria

1. THE `/rooms` page SHALL show "Create a room" and "Join by code" above the room list at 375 px and 1440 px.
2. THE page SHALL show the count of listed rooms against the cap, for example "12 of 20 public rooms in use".
3. THE page SHALL list every Room_Card in the order of `sortRoomCards`, with no "show more" control and no cap below `PUBLIC_ROOMS_MAX`.
4. WHILE the viewport is 375 px wide, THE page SHALL list the rooms in one column.
5. WHEN the list holds 0, 1, 6, 7, 12 or 20 rooms, THE page SHALL show every Room_Name in full at 375 px and 1440 px, with no overlapping cards and no horizontal scroll.
6. THE Room_Card link SHALL be at least 44 px tall, and its accessible name SHALL hold the Room_Name, the code, the player count and the Room_State.
7. WHILE the lobby socket connects, THE page SHALL show placeholder cards inside a status region named "Loading rooms".
8. IF the lobby socket fails, THEN THE page SHALL show "The room list did not load" with a "Try again" button that reconnects the lobby socket.
9. WHILE no Realtime_Worker URL is configured, THE page SHALL show "Rooms are not open yet" and no create or join control.
10. THE page SHALL have no axe violations in Light and Dark at 375 px and 1440 px, in the loading, empty, error and listed states.

### Requirement 18: Power-ups during a turn

**User Story:** As the Holder, I want to redeem points for a power-up mid-turn, so that a hard prompt does not cost me a heart.

#### Acceptance Criteria

1. WHILE a player is the Holder and the turn is undecided, THE client SHALL show the power-ups button for each Power_Up that the power-ups spec allows in rooms.
2. THE client SHALL show no power-up button to watchers or Spectators.
3. WHEN the Holder picks a power-up, THE client SHALL open the shared `RedeemDialog` (shop-and-profile Requirement 10) with the Power_Up's name, its cost and the player's balance, in the `sheet` placement.
4. WHILE the dialog is open, THE Room_DO SHALL keep the Fuse running, and THE client SHALL keep the Fuse_Balloon visible outside the dialog at 375 px and 1440 px (decisions S64).
5. WHEN the Holder presses Redeem, THE client SHALL call `powerups.use` with a room context of the room code and turn id, then send the returned Purchase_Proof to the Room_DO in a `power_up` message.
6. WHEN the Room_DO accepts a Purchase_Proof, THE Room_DO SHALL reset the Fuse as room-settings-and-rules Requirement 8 describes and send `power_up_applied` to every connection.
7. WHEN a client receives `power_up_applied`, THE client SHALL restart the Fuse_Balloon at 100% from the received duration and keep the canvas and strokes.
8. WHEN a client receives `power_up_applied`, THE client SHALL show a 3-second notice "<handle> used <name>", such as "Mo used Peek".
9. WHEN a Power_Up is accepted, THE Holder's client SHALL show its effect from the power-ups spec, and watchers SHALL see only the notice.
10. WHEN a Power_Up has been accepted in a turn, THE client SHALL disable every power-up button with the label "Used this turn" until the next turn (decisions A29).
11. WHILE the Holder is a Guest, THE client SHALL show the power-up button disabled with the visible reason "Link your account to use power-ups" (decisions A4).
12. WHILE the player cannot pay for a Power_Up, THE dialog SHALL disable the Redeem button and show "Need N more points".
13. WHEN the Holder cancels the dialog or presses Escape, THE client SHALL redeem nothing, close the dialog and return focus to the power-up button.
14. WHEN the turn is decided or the Fuse ends while the dialog is open, THE client SHALL close the dialog, redeem nothing and show "The fuse burnt out first."
15. IF the Room_DO rejects a Purchase_Proof, THEN THE Room_DO SHALL change nothing in the turn and send the Holder `power_up_rejected` with the reason.
16. WHEN the Holder receives `power_up_rejected`, THE client SHALL show "That power-up was not used. You get it back." for a reason that power-ups Requirement 6.5 refunds. For `malformed`, `bad_signature` or `replayed` it SHALL show "That power-up could not be used."
17. WHEN a snapshot shows that the current turn already used a Power_Up, THE client SHALL show the "Used this turn" state.
18. THE room screens with the power-up button and dialog SHALL have no axe violations in Light and Dark at 375 px and 1440 px.
19. WHILE the Holder has no power-up uses left today (power-ups Requirement 4.12), THE client SHALL show the power-up button disabled with "No power-ups left today".

## Requirements on other specs

- **platform:** a `match_results` table with a unique match id, room code, ended time, a non-null winner user id and standings (player id, handle, points, answers, placement), kept 30 days and cleaned by `src/server/cron.ts`.
- **platform:** a points ledger credit that is idempotent per match id and player (`match:<matchId>:<playerId>`), written in the same transaction as the match result, and a read helper `pointsEarnedOn(tx, playerId, reasons, utcDate)` next to `earnPoints`.
- **sponsor-and-cosmetics:** `earnPlayPoints` exported from `~/features/points`, with the `room` Cap_Group at `ROOM_POINTS_DAILY_MAX`.
- **fe-be-contract:** `ROOM_POINTS_RATE`, `ROOM_WIN_BONUS` and `ROOM_POINTS_DAILY_MAX` in the contract economy module.
- **platform:** a `TOO_MANY_REQUESTS` error carrying `data.retryAfterSeconds`, and the `rooms` router stub exported as `roomsRouter`.
- **room-realtime-do:** the server-only result route, authenticated with the Worker_Secret.
- **canvas-engine:** the live stroke message types, the receiver with reset and `strokesToImageData(strokes)`.
- **recognition-and-confirm:** `recognizeDoodle`, `preloadRecognizer`, the Submit_Button, `tierOf`, `unusedClasses` and `pickNextTheme`.
- **daily-dig:** the prompt data module in the Contract_Package (themes, Class_Lists and tiers), which the Room_DO imports.
- **fe-be-contract:** `ROOM_NAMES` (at least 40 spooky names of at most 18 characters, none a brand name, decisions A13), `name` on `lobbyCardSchema` and on the snapshot (null for a private room), and `powerUpUsed` on the turn state.
- **room-realtime-do:** the Lobby_DO gives each listed room a Room_Name that no other listed card uses, and the snapshot carries `powerUpUsed`.
- **shop-and-profile:** the shared `RedeemDialog` with its `sheet` placement.
- **power-ups:** the shared power-up button and effect views; `powerups.use` with a room context, which returns a Purchase_Proof; the void route that refunds a rejected proof.
- **app-shell-and-comfort:** the home village lists rooms with `useRoomList`, `roomCardState` and `sortRoomCards` from the ghost-rooms barrel.

## Not doing

- The stroke format, rasteriser, batcher and receiver (canvas-engine).
- The CNN, its model and preprocessing (recognition-and-confirm).
- Schema, migrations, auth and ledger internals (platform).
- Moderation of drawings, because room drawings are not stored.
- Anti-cheat beyond Requirements 7.1 and 16.
- The power-up economy, prices, ledger and proof format (power-ups).
- The home village layout (app-shell-and-comfort).

## Open questions

1. Is the rarity bonus table right? Recommended default: `TIER_ROOM_BONUS` of 0, 40, 80, 120, 160 and 200 for Crumb to Moonstone, tuned after the first playtest.
2. Which profanity filter does the Room_DO use? Recommended default: a small in-repo word list and masking function, with no dependency.
3. Where does a Room_Name come from? Recommended default: the Lobby_DO picks an unused name from the fixed `ROOM_NAMES` list; hosts never type a name, so no free text needs moderation.
4. How are rooms in one state ordered? Recommended default: most players first, then Room_Name, then code.
5. Can a viewer join a `mid_match` room from the list? Recommended default: yes, as a Spectator until the match ends.
