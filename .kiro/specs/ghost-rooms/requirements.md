# Requirements: ghost-rooms

Multiplayer Ghost Rooms (Pillar 2): create or join a room by code or from the public list, then play a lives-based drawing match over Supabase Realtime. The host's browser is the single authority, every browser keeps a copy of the match state, and a new host can take over. This spec owns room create/join, the room channel protocol, the match rules, and the match result write. It does not own the stroke format, the database schema, auth, the points ledger or the CNN.

Spec authoring: drafted in Kiro Crew with the Superpowers-derived skills in `.kiro/skills/` (TRACKER T15), not in Kiro IDE spec mode.

## Brainstorm record

The brainstorming skill asks the owner one question at a time. This draft could not ask, so each question is answered from the project's own documents. Anything those documents do not decide is an assumption (A) or an open question (Q) in the last section, each with a default.

| Question the skill would ask            | Answer and source                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What is this and who is it for?         | A party survival game: a ghost token passes between living players, the holder draws something in the current category before their fuse burns out, and a valid unused answer passes the ghost on (`docs/product/game-design.md`, "Pillar 2 -- Ghost Rooms", match rules 1 to 7). Personas Party Pete (private room, code sent to friends in 30 seconds) and Judge Jo (joins a public room within 5 minutes) in `docs/product/experience.md` lines 18 and 20. |
| Why does it exist?                      | Pillar 2 is P0 (`docs/product/decisions.md` S2). Room mode is Puffer-Party-style survival with lives and host settings, plus chat (S11).                                                                                                                                                                                                                                                                                                                      |
| How do players get in?                  | Public room list plus private 4-letter codes, max 8 players, guests may join (S14). Guests are anonymous Supabase users (TRACKER T3, A3). Nobody presses a button to become a guest.                                                                                                                                                                                                                                                                          |
| What carries the game?                  | Supabase Realtime, no game server (`docs/product/tech-stack.md` line 13). Private channels `lobby` and `room:<CODE>` with RLS on `realtime.messages` (TRACKER T5, done: `supabase/migrations/20261126094711_ghost_room_realtime_channels.sql`). Play goes over Realtime, not tRPC (T3c).                                                                                                                                                                      |
| Which messages?                         | TRACKER T7 (Agreed): `stroke` (points, end, undo, clear), `guesses` (drawer, top 3), `answer` (drawer), `turn_start` (host), `turn_result` (host), `match_end` (host), `chat` (anyone, 1 per second, profanity filter), sync request and reply. Presence: handle, character, lives, ready. Public room cards on `lobby`.                                                                                                                                      |
| Who is in charge?                       | The host is the single authority and every client keeps its own copy of match state from the host's events (T7, A8 in `decisions.md`). Takeover goes to the earliest-joined remaining player in the presence list, each browser computing the same answer (T7). Resolved 2026-11-26 in the owner chat: when the host drops, the in-progress turn restarts with a fresh fuse.                                                                                  |
| How does the fuse work?                 | The host sends a duration and each browser counts it with `performance.now`, never a device clock time (T7).                                                                                                                                                                                                                                                                                                                                                  |
| When does a match end?                  | TRACKER T8 (Agreed, Q5): one or zero players remain, or someone reaches the host's max points (only if set). A disconnected player counts as out after a 20-second grace and can rejoin as the same player within it. An empty room saves no result and its row expires after 24 h.                                                                                                                                                                           |
| Who sends strokes?                      | The drawer, using canvas-engine's batcher (every 50 ms) and receiver. TRACKER T2 and T2b own the format. `.kiro/specs/canvas-engine/requirements.md` Requirement 9 defines the payloads and sequence numbers and says the channel, host authority and sync transport belong here.                                                                                                                                                                             |
| Who names the doodle?                   | The drawer's browser runs `recognizeDoodle` (TRACKER T1) about 4 times a second; a valid answer is top-1 inside the category at confidence 0.5 or more (`game-design.md` shared engine table).                                                                                                                                                                                                                                                                |
| How are rooms created and rate-limited? | `rooms` tRPC router, guest level (T3c); room create 10 per 10 minutes per user (T4). Chat and strokes bypass tRPC, so they need a client throttle plus Supabase Realtime limits "still to verify" (T4).                                                                                                                                                                                                                                                       |
| What is stored?                         | `rooms` (code unique, host, settings, visibility, expires 24 h after last activity) and `match_results` (30 days) per TRACKER T6 and `experience.md` lines 112 and 113. Chat is never stored (line 114). Drawings in rooms are not stored (`tech-stack.md` line 49).                                                                                                                                                                                          |
| Which prompts suit rooms?               | `.kiro/specs/daily-dig/prompt-themes.md` section 3 (catalogue owned by daily-dig, imported from `~/features/daily-dig`): a room theme needs many drawable, clearly different classes, because each accepted answer is a tombstone. Sets under 8 classes run out fast and stay out of rooms with 3 or more players (conductor default, changeable, see A1).                                                                                                    |
| What proves it works?                   | `experience.md` line 132: two browsers join one public room and play a full match with lives, tombstones, chat, live strokes and guesses. Spike S2 (`tech-stack.md` line 56): 8 clients, 5-minute room, median stroke latency under 150 ms. TRACKER T10: property "no repeat answer in a match".                                                                                                                                                              |

## Goals

- Two to eight people on any device can start and finish a match from a 4-letter code or the public list.
- The match is fair and consistent: every browser shows the same tombstones, lives and standings.
- The match survives the host leaving, a player dropping for under 20 seconds, and a late joiner.
- No game server and no extra service beyond Supabase.

## Non-goals

- Cheat prevention. The room code is the only secret and senders are not authenticated per message (S8: nothing valuable rides on room scores). See A11 for the one server-side plausibility check.
- Storing drawings or chat.
- Voice chat, emoji reactions, custom prompts, teams, tournaments.
- Visual design of the screens (frontend developer, `ui-brief.md` screens 5 to 7). This spec fixes behaviour and data, plus a thin hook the screens consume.

## Anti-goals

- A match that stalls because one browser vanished (a stuck fuse, a stuck host, a stuck turn).
- Two browsers disagreeing on whose turn it is or which answers are tombstoned for more than one event round trip.
- A player seeing a profanity-filtered message as unfiltered because a sender skipped the filter.
- Points inflated by a replayed `recordMatch` call.

## Constraints

- Stack: Next.js, tRPC, Drizzle, Supabase Realtime (`docs/product/tech-stack.md`). Game logic modules are pure TypeScript with no React, DOM or Supabase imports so they run in the Node unit-test project (`*.test.ts`, `.kiro/steering/testing.md`).
- Message names and rules are exactly TRACKER T7. This spec adds fields to payloads, never new event names, except where an assumption says otherwise.
- The stroke payload is canvas-engine's and is carried untouched.
- Rate limits are owned by platform: `rooms.create` uses `.use(limits.roomCreate)` (10 per 10 minutes, T4), `rooms.lookup` uses `limits.read` (120 per minute), `rooms.recordMatch` uses `limits.write` (30 per minute), all from `src/server/api/rate-limit.ts`. This spec never builds its own tRPC limiter.
- Room code: 4 upper-case letters, matching the RLS pattern `^room:[A-Z]{4}$`.
- Paths marked "(planned)" do not exist yet; the spec that builds them creates them.

## Requirements

### Requirement 1: Create a room

**User story:** As a guest, I want to create a room with my settings, so that friends can join with a code.

1. WHEN a signed-in player (guest or linked) calls `rooms.create` with valid settings THE SYSTEM SHALL create a room and return its 4-letter upper-case code and the stored settings (TRACKER T3c, T6).
2. THE SYSTEM SHALL accept only these settings and ranges, with these defaults (`game-design.md` host settings): category fixed or rotating (default rotating); starting fuse 8 to 30 s (15); fuse shrink 0 to 3 s per full lap (1); lives 1 to 5 (2); points to regain a life off or 100 to 1000 (300); max points off or 500 to 5000 (off); visibility public or private (public); max players 2 to 8 (8).
3. IF a setting is outside its range, or the fixed theme id does not exist, THEN THE SYSTEM SHALL reject the call with a validation error and create nothing.
4. THE SYSTEM SHALL choose a code not used by any unexpired room and SHALL retry a bounded number of times on collision.
5. IF a player makes an 11th create call inside 10 minutes THEN THE SYSTEM SHALL reject it with a rate-limit error that says when to retry (TRACKER T4).
6. WHEN a room is created THE SYSTEM SHALL record the creating player as host and set its expiry to 24 hours after creation (T6).

### Requirement 2: Join a room

**User story:** As a guest, I want to join by code or from the public list, so that I can play without an account.

1. WHEN a player enters a code THE SYSTEM SHALL look the room up through the `rooms` router and join the private channel `room:<CODE>` only if the room exists and has not expired.
2. IF the room does not exist or has expired THEN THE SYSTEM SHALL show "Room full or gone" with a link back to the room list (`experience.md` F2).
3. WHEN joining THE SYSTEM SHALL track presence with handle, character, lives, ready and a join time (see A2), keyed by the player's user id.
4. IF the number of people in the room (players and spectators) is above the room's max players THEN THE SYSTEM SHALL make the people ranked after the first max-players, by join time then user id, leave with the "room full" message, each browser computing its own rank.
5. THE SYSTEM SHALL join the channel with `config: { private: true }` and SHALL show a clear error if the channel is refused.
6. WHEN the page opens `/rooms/[code]` for a code already joined in this tab THE SYSTEM SHALL not open a second channel for it.

### Requirement 3: Public room list

**User story:** As a player, I want to see public rooms, so that I can jump into one.

1. WHILE a public room exists THE SYSTEM SHALL have its host publish a room card on the `lobby` channel with code, host handle, player count, max players, category and status (lobby or playing) (TRACKER T7).
2. WHEN the room's player count, category or status changes THE SYSTEM SHALL update the card, at most once every 2 seconds (see A12).
3. WHEN the host leaves or the room is private THE SYSTEM SHALL ensure no stale card remains: a private room never publishes a card, and the card of a departed host disappears when that host's presence ends.
4. WHEN the host role changes THE SYSTEM SHALL have the new host publish the card.
5. WHEN a viewer opens the room list THE SYSTEM SHALL show every card currently on `lobby`, and SHALL show the empty state "create a room and copy the invite link" when there are none (`experience.md` F2).
6. THE SYSTEM SHALL treat the list as read-only for viewers and SHALL ignore `lobby` messages that fail the card schema.

### Requirement 4: Lobby, ready and start

**User story:** As a host, I want to see who is here and start when ready, so that nobody is dropped into a half-started match.

1. WHILE the room is in the lobby phase THE SYSTEM SHALL show the code, an invite link, the player slots with characters, the host settings and each player's ready state (`ui-brief.md` screen 6).
2. WHEN the host changes a setting in the lobby THE SYSTEM SHALL show the new value to every browser within one presence update (see A2).
3. WHEN a non-host player toggles ready THE SYSTEM SHALL update their presence.
4. THE SYSTEM SHALL enable "start" for the host only when at least 2 players are present and every non-host player is ready (A6).
5. WHEN the host starts the match THE SYSTEM SHALL create a match id, fix the turn order, set every player's lives and points from the settings, and broadcast the first `turn_start`.
6. IF a fixed theme has fewer than 8 classes and 3 or more players are present THEN THE SYSTEM SHALL refuse to start and say why (A1).

### Requirement 5: Turns and the fuse

**User story:** As a player, I want clear turns with a visible fuse, so that I know when it is my go.

1. WHEN a turn starts THE SYSTEM SHALL have the host broadcast `turn_start` with the holder, the category (theme prompt and its classes), the fuse duration in milliseconds, the lap number and a fresh turn id (TRACKER T7).
2. THE SYSTEM SHALL compute the fuse for lap L as `max(6, startingFuse - shrink * L)` seconds, where L counts completed full laps since the match began and 6 s is the floor (`game-design.md` host settings).
3. WHEN a browser receives `turn_start` THE SYSTEM SHALL count the fuse down with `performance.now` from the moment of receipt and never compare against `Date.now` (TRACKER T7).
4. THE SYSTEM SHALL pass the ghost to the next living player in turn order and SHALL count a lap each time the order wraps past its first living player (`game-design.md` rule 2).
5. WHEN a turn starts THE SYSTEM SHALL start a fresh canvas for every browser, with the canvas-engine sequence number back at 0 (canvas-engine A8).
6. THE SYSTEM SHALL separate turns by a short pause so players can read the result (A13).
7. WHEN the fuse reaches zero on the host with no accepted answer THE SYSTEM SHALL burn the turn (see Requirement 7).

### Requirement 6: Drawing, guessing and answering

**User story:** As a watcher, I want to see the holder's strokes and the guesses live, so that the room feels shared.

1. WHILE a player is the holder THE SYSTEM SHALL send canvas-engine stroke messages unchanged as the `stroke` event, one batch every 50 ms while drawing, and nothing in idle intervals (canvas-engine Requirement 9).
2. WHEN a `stroke` message arrives from the current holder for the current turn id THE SYSTEM SHALL apply it with canvas-engine's receiver; IF the receiver reports a gap or stale message THEN THE SYSTEM SHALL send a sync request.
3. WHILE a player is the holder THE SYSTEM SHALL run `recognizeDoodle(strokesToImageData(strokes))` (canvas-engine's `strokesToImageData`) about 4 times a second and broadcast the top 3 guesses as the `guesses` event at most every 250 ms (`tech-stack.md` realtime model).
4. WHEN the holder's top-1 guess is a class of the current category, has confidence of at least 0.5 (the tuned threshold from `game-design.md`) and is not a tombstone, on 2 consecutive reads THE SYSTEM SHALL send the `answer` event with that label and confidence (A7).
5. THE SYSTEM SHALL mark guesses that are tombstones or outside the category for every viewer, so nobody is misled about why a guess did not count.
6. THE SYSTEM SHALL ignore `stroke`, `guesses` and `answer` messages for any turn id other than the current one, and from anyone other than the current holder.
7. IF a drawing is unrecognised or off-category THEN THE SYSTEM SHALL send no answer, and the fuse burns out normally (`game-design.md` shared engine: valid answer rule).

### Requirement 7: Results, scoring, lives and tombstones

**User story:** As a player, I want accepted answers to score and burnt fuses to cost lives, so that the match has stakes.

1. WHEN the host receives a valid `answer` before the fuse ends (plus a latency allowance, A8) THE SYSTEM SHALL accept it, pass the ghost on and broadcast `turn_result` with outcome accepted (TRACKER T7).
2. THE SYSTEM SHALL treat an answer as valid only if its label is a class of the turn's category, its confidence is at least 0.5, and its label is not already a tombstone this match.
3. THE SYSTEM SHALL award an accepted answer 100 points plus a rarity bonus of 0 to 200 (`game-design.md` room points; formula in A10), taking the share from `daily.labelRarity` and passing a `null` share (no data) through to a bonus of 0.
4. WHEN an answer is accepted THE SYSTEM SHALL add its label to the match's tombstones, and no later answer in the same match SHALL be accepted with that label (TRACKER T10, property).
5. WHEN the fuse burns out THE SYSTEM SHALL broadcast `turn_result` with outcome burnt, take one life from the holder, and pass the ghost on.
6. WHEN a player's lives reach zero THE SYSTEM SHALL mark them out and make them a spectator of the rest of the match (`game-design.md` rule 5).
7. WHERE the host set points to regain a life, WHEN a player's points cross another multiple of that value THE SYSTEM SHALL give them one life, up to the room's lives setting (A9).
8. THE SYSTEM SHALL include in every `turn_result` the new points, the tombstone (if any), lives changes and standings, so a client that applies it holds the full match state (TRACKER T7).
9. IF the host receives a second `answer` for a turn that is already decided THEN THE SYSTEM SHALL ignore it.
10. IF the whole category is tombstoned WHEN a turn would start THEN THE SYSTEM SHALL draw that turn's category from the rest of the room theme pool (A17).

### Requirement 8: Match end

**User story:** As a player, I want the match to end clearly, so that I know who won.

1. THE SYSTEM SHALL end the match when one or zero players remain, counting players who are not out, or when a player's points reach the host's max points if the host set one, whichever comes first (TRACKER T8, locked Q5).
2. WHEN exactly one player remains THE SYSTEM SHALL name that player the winner, and WHEN a player reaches max points THE SYSTEM SHALL name that player the winner.
3. WHEN zero players remain THE SYSTEM SHALL end the match with no winner and SHALL NOT write a match result (T8).
4. WHEN the match ends THE SYSTEM SHALL have the host broadcast `match_end` with the final standings, the winner (or none) and the reason (TRACKER T7).
5. WHEN the host checks for the end THE SYSTEM SHALL do so after every `turn_result` and every player-out event, not only at turn boundaries.
6. WHEN the match ends THE SYSTEM SHALL return the room to its lobby phase for a rematch, keeping the same code, with every player not ready (`experience.md` F2).
7. WHEN a room has no one in it THE SYSTEM SHALL save no result, and its row SHALL expire 24 hours after its last activity (T8, T6).
8. THE SYSTEM SHALL order standings and assign placement by points descending, then answers descending, then earliest `joinedAt`, then user id (A18).
9. WHEN the match ends with reason `pool_exhausted` (A17) THE SYSTEM SHALL name the first player in that standings order the winner, so the match is recorded like any other match with a winner (R15.1; platform requires `match_results.winner_id` not null).

### Requirement 9: Disconnects and rejoining

**User story:** As a player on a flaky connection, I want a short grace to come back, so that a blip does not cost me the match.

1. WHEN a player's presence leaves mid-match THE SYSTEM SHALL start a 20-second grace timer, counted with `performance.now` (TRACKER T8).
2. WHEN the same user id reappears in presence within the 20 seconds THE SYSTEM SHALL restore them as the same player with the same lives, points and turn position.
3. WHEN the grace passes with no rejoin THE SYSTEM SHALL mark the player out for the rest of the match, and the host SHALL re-check the match end.
4. IF the holder disconnects THEN THE SYSTEM SHALL let their fuse burn out normally (`experience.md` F2).
5. WHILE a player is disconnected but inside the grace THE SYSTEM SHALL still count them as a remaining player for the end check.
6. WHEN a player returns after the grace, or joins a match in progress for the first time, THE SYSTEM SHALL admit them as a spectator (A5).

### Requirement 10: Host authority and takeover

**User story:** As a player, I want the game to keep going when the host leaves, so that a closed laptop does not end the match.

1. THE SYSTEM SHALL accept `turn_start`, `turn_result` and `match_end` only from the current host (TRACKER T7).
2. THE SYSTEM SHALL keep a copy of the match state in every browser, built only from the host's events and the sync reply (TRACKER T7).
3. WHEN the host's presence leaves THE SYSTEM SHALL have every browser compute the new host as the earliest-joined remaining player in the presence list, ordered by join time then user id, with no message exchange (TRACKER T7).
4. WHEN a browser becomes host THE SYSTEM SHALL restart the in-progress turn with a fresh fuse, a fresh canvas and a new turn id, with the same holder, and SHALL toast "the next player becomes host" to everyone (`experience.md` F2, owner chat 2026-11-26).
5. WHEN the former host returns inside the grace THE SYSTEM SHALL not give the host role back (A4).
6. WHEN the host role changes THE SYSTEM SHALL have the new host publish the room card if the room is public (Requirement 3).
7. THE SYSTEM SHALL have the new host continue from its own copy of the match state, with no request to the old host.

### Requirement 11: Late joiners and sync

**User story:** As someone who joins mid-turn, I want to see the drawing so far, so that I am not looking at a blank canvas.

1. WHEN a browser joins during a turn THE SYSTEM SHALL broadcast a `sync_request` (TRACKER T7).
2. WHEN the current holder receives a `sync_request` THE SYSTEM SHALL reply with `sync_reply` carrying `strokes: { strokes, nextSeq }` (the full stroke list and the next op sequence number, the two arguments of canvas-engine's `resetTo`), the match state copy, and the elapsed fuse time measured on the holder's own `performance.now` (A3). The holder tracks `nextSeq` itself from the ops it forwards.
3. IF the holder is not present THEN THE SYSTEM SHALL have the host reply with the match state and no strokes.
4. WHEN a browser receives a `sync_reply` for its request THE SYSTEM SHALL check `strokes` with canvas-engine's `validateDrawing` and `nextSeq` as an integer at least 0, SHALL drop the reply when either fails (canvas-engine R9.8, R9.9), and otherwise SHALL reset its receiver and match state from it and start its fuse countdown from the remaining time.
5. THE SYSTEM SHALL apply a `sync_reply` only when it answers that browser's own request id, and SHALL ignore the rest.
6. WHEN a canvas-engine receiver reports a gap THE SYSTEM SHALL send at most one `sync_request` per 2 seconds.

### Requirement 12: Chat

**User story:** As a player, I want to chat during the match, so that the room feels social.

1. THE SYSTEM SHALL let anyone in the room, including spectators, send text chat for the whole match (`game-design.md` chat).
2. THE SYSTEM SHALL let a sender send at most 1 message per second, and SHALL cap a message at 140 characters (A12).
3. WHEN a message is received THE SYSTEM SHALL pass it through the profanity filter before showing it, whatever the sender did (TRACKER T7).
4. IF a sender's messages arrive faster than 1 per second THEN THE SYSTEM SHALL drop the extras at the receiver.
5. THE SYSTEM SHALL render chat as plain text only, never as HTML.
6. THE SYSTEM SHALL not store chat and SHALL not hide answer labels in chat (`game-design.md` chat; `experience.md` line 114).

### Requirement 13: Throttles and Realtime limits

**User story:** As the owner, I want the client to stay inside Realtime limits, so that one noisy browser cannot break a room or burn the quota.

1. THE SYSTEM SHALL send no more than 20 `stroke` messages and 4 `guesses` messages per second from one browser (24 a second, `tech-stack.md` message budget).
2. THE SYSTEM SHALL apply the chat limit of Requirement 12 before sending, and SHALL disable the send control while it applies.
3. THE SYSTEM SHALL drop incoming messages larger than 8 KB, except `sync_reply`, which it SHALL drop only above 140 KB (the 128 KB drawing limit, canvas-engine `LIMITS.maxBytes` 131072, plus the match state). Both caps stay until Q5 (Supabase Realtime payload limit) is verified.
4. THE SYSTEM SHALL record the verified Supabase Realtime limits (messages per second per client, payload size, joins per second, concurrent connections, messages per month) with their source, replacing every "to verify" in this spec (TRACKER T4).
5. WHEN the 8-client 5-minute run (spike S2) is run THE SYSTEM SHALL show a median stroke latency under 150 ms (`tech-stack.md` line 56).

### Requirement 14: Themes for rooms

**User story:** As a host, I want categories that suit a room, so that tombstones do not run dry.

1. THE SYSTEM SHALL read the room's categories from the daily-dig theme catalogue (`THEMES` in `~/features/daily-dig`, `themes.ts`), each theme being an id, a prompt line and 5 to 12 DoodleNet class labels (A1, Q1).
2. WHERE 3 or more players are in the room THE SYSTEM SHALL not offer or draw themes with fewer than 8 classes (conductor default, A1).
3. WHERE the room is fixed to one theme THE SYSTEM SHALL use only that theme until it is exhausted (A17).
4. WHERE the room is rotating THE SYSTEM SHALL draw each turn's theme from the eligible pool, never the same theme twice in a row when more than one is eligible, using a seed carried in the first `turn_start` so every browser can verify the choice (A1).
5. THE SYSTEM SHALL count an answer against the whole match across themes: a label tombstoned under one theme stays tombstoned under another.
6. THE SYSTEM SHALL include the spooky Ghost-suitable themes (`spk-storm`, `spk-witch`, `spk-trick` in the research) in the rotating pool at all times, and SHALL not make any theme seasonal in this spec (Q9).

### Requirement 15: Saving the result

**User story:** As a winner, I want my result and points recorded, so that the match counts.

1. WHEN a match ends with a winner THE SYSTEM SHALL have one browser call `rooms.recordMatch` with the match id, room code and standings (TRACKER T3c, `tech-stack.md`: the host writes results at match end).
2. THE SYSTEM SHALL make the call idempotent on the match id: a repeat creates nothing new and credits nothing twice.
3. WHEN the call succeeds THE SYSTEM SHALL store a `match_results` row kept 30 days and credit each player's room points to the points ledger, with +250 to the winner (`game-design.md` points economy, TRACKER T6).
4. IF the call fails THEN THE SYSTEM SHALL retry with backoff up to 3 times and, if the host has left, let the browser that is now host call it once more when its state copy shows the match ended with a winner (it cannot know whether the old host succeeded; R15.2 makes the extra call safe) (A11).
5. IF a standing's points are above the plausible maximum THEN THE SYSTEM SHALL reject the whole call (A11).
6. WHEN a match ends with no winner THE SYSTEM SHALL NOT call `rooms.recordMatch`.
7. WHEN `rooms.recordMatch` succeeds THE SYSTEM SHALL extend the room's expiry to 24 hours after that time.
8. THE SYSTEM SHALL credit a player at most 3000 room points per UTC day: the sum of that player's ledger deltas with reasons `room_answer` (room answer points) and `room_win` (the +250 win bonus) credited that UTC day, plus the new credit, SHALL NOT exceed 3000 (A11), also when two matches for the same player are recorded at the same moment (the call locks the players' rows before reading the day's total).
9. WHEN a credit would pass the 3000 cap THE SYSTEM SHALL credit only the part up to the cap and drop the rest, SHALL still store the `match_results` row, and `rooms.recordMatch` SHALL still return success.
10. `rooms.recordMatch` SHALL return `{ recorded, credited }`, where `credited` maps each player id to the points the ledger actually took for this match after the cap; a repeat of a stored match id returns `recorded: false` and `credited: {}` (success with a flag, R15.2). The match-end screen SHALL show the player's credited points, not the match points, as points earned.
11. THE SYSTEM SHALL fill each standing's handle on the server from the player's row (fallback `Player`); the call carries no handle.

### Requirement 16: Untrusted messages

**User story:** As the owner, I want every incoming message checked, so that a bad client cannot corrupt a room.

1. THE SYSTEM SHALL validate every incoming broadcast and presence payload with a schema and SHALL ignore (and not crash on) any that fail.
2. THE SYSTEM SHALL reject a `turn_start` whose holder is not the next living player in the receiver's copy of the order, unless its reason is a takeover.
3. THE SYSTEM SHALL ignore a host-only event whose `from` is not the receiver's current host.
4. THE SYSTEM SHALL ignore messages carrying a match id that is not the current match, except `turn_start` for a new match from the current host.
5. THE SYSTEM SHALL never render received text as HTML, and SHALL clamp displayed handles to the platform's handle rules.

## Requirements on the platform spec

Ghost-rooms depends on these from `platform` (owner of schema, auth, tRPC base and points ledger; not defined here). Names are what this spec will call.

1. A `rooms` table (TRACKER T6): code (unique among unexpired rooms; an expired row's code can be reused), host user id, settings (JSON matching Requirement 1.2), visibility, created, last-activity time, expiry 24 h after last activity. Row-level security on with no public policies; all access through tRPC.
2. A `match_results` table (T6): match id (unique), room code, ended time, winner user id (not null), standings (player id, handle, points, answers, placement), kept 30 days, cleaned by `src/server/cron.ts`.
3. A `rooms` tRPC router in `src/features/ghost-rooms/server/router.ts` (platform creates the stub; ghost-rooms replaces its body and never adds a second router) with guest-level procedures `create` (`limits.roomCreate`, 10 per 10 minutes, T4), `lookup` (`limits.read`) and `recordMatch` (`limits.write`) (T3c; `lookup` is an addition, A16).
4. A points ledger credit that is idempotent per match id and player (`match:<matchId>:<playerId>`), written in the same transaction as the match result, and that guests can earn into (T3: guests play rooms).
5. Cleanup of expired rooms and their results in `src/server/cron.ts`.
6. A read helper exported next to `earnPoints`, suggested name `pointsEarnedOn(tx, playerId, reasons, utcDate)`, that returns the sum of a player's ledger deltas for the given reasons on the given UTC day. `rooms.recordMatch` calls it with `room_answer` and `room_win` for the 3000 cap (R15.8). Platform adds it in a separate commit.
7. A `TOO_MANY_REQUESTS` error that carries `data.retryAfterSeconds` (platform 5.4), so R1.5 can say when to retry.
8. `earnPoints` and `pointsEarnedOn` exported from the barrel `~/features/points` (platform 9.13), and the `rooms` router stub exported as `roomsRouter`, already registered in `root.ts` (platform 4.1); ghost-rooms never edits `root.ts`.

## Requirements on other specs

- canvas-engine: exports the live message types, `seq` handling and a receiver with reset (Requirement 9 there). The `stroke` event carries its payload unchanged.
- canvas-engine: also exports `strokesToImageData(strokes): ImageData`, the input to `recognizeDoodle`.
- doodle-recognition: exports `recognizeDoodle(pixels: ImageData)` and `preloadRecognizer()` (TRACKER T1). Rooms call it; they do not define it. Until spike S1 delivers that module, ghost-rooms ships its own fake behind the same two signatures (`src/features/ghost-rooms/recogniser.ts`), and the fake is the default in a real run.
- daily-dig: `daily.labelRarity` (read) for the room points bonus: it returns the all-time share of a label, or `null` when the label has no data (A10, Q3). daily-dig also owns `roomEligible(theme, playerCount)`.
- daily-dig theme catalogue: `THEMES` and `roomEligible` from `~/features/daily-dig` (Q1, decided).

## Not doing

- Stroke format, rasteriser, batcher, receiver: canvas-engine (T2, T2b).
- The CNN, its model and preprocessing: doodle-recognition (T1).
- Schema, migrations, auth, points ledger internals: platform.
- Production deployment and production Realtime latency (T12, Parked).
- Visual design and animation of the room screens; sound effects.
- Moderation of drawings (not stored, `tech-stack.md` line 49) and prizes (T14, on hold).
- Anti-cheat beyond Requirement 15.5 and 16.

## Open questions and assumptions

### Open questions

Each has a recommended default that the design uses until answered.

- **Q1. Where do themes come from? DECIDED (cross-spec review).** The catalogue lives in daily-dig (`~/features/daily-dig`, `themes.ts`, built from `.kiro/specs/daily-dig/prompt-themes.md`). Ghost-rooms imports `THEMES` and `roomEligible` and does not own a catalogue; tests use a small fixture of the same `Theme` shape.
- **Q2. Can people join a match in progress?** T7 says late joiners ask the drawer for strokes, which implies yes. Default: they join as spectators and play from the next match (A5), and count towards max players.
- **Q3. Where does room rarity come from and what is the formula?** Source decided: `daily.labelRarity` (read). `game-design.md` says "all-time rarity across daily data, scaled 0 to 200" without a formula. Default: the read returns a share in `[0, 1]` or `null` when the label has no data; bonus = `round(200 * (1 - share))` and `null` gives 0 (A10). The host calls it once per accepted answer for that one label (the read takes at most 8 labels, so prefetching a whole pool is not possible), passes `null` through unchanged (no `?? 0`), and treats a failed or slow call (over 1 second) as `null`.
- **Q4. Who may call `recordMatch`?** T3c says "record match result; guest". The host may have left. Default: any signed-in user listed in the standings, idempotent on match id, with the plausibility cap in A11.
- **Q5. What are Supabase Realtime's real limits?** T4: "still to verify". Default: design for 24 messages a second per drawer (T4 and `tech-stack.md`), message size cap 8 KB for every message except `sync_reply` (140 KB, because it carries a drawing of up to 128 KB), and verify messages per second, payload size, joins per second and the free-tier quotas (200 connections, 2M messages a month per `tech-stack.md` line 13) in task 18 before relying on them. Local smoke already carried 20 messages a second without loss (`supabase/smoke/realtime-smoke.mjs`), which does not prove hosted limits. Follow-up, not designed now: if the verified Realtime payload limit is below 140 KB, `sync_reply` must be split into several messages. **Answered 2026-11-27 (task 20):** self-hosted per-tenant limits, raised at deploy; payload limit 256 KB, so no split; see `docs/product/realtime-limits.md`.
- **Q6. Profanity filter source.** A9 in `decisions.md`: "basic profanity filter", no list or library named. Default: a small in-repo word list and masking function, no dependency. A package would need the dependency ledger (`AGENTS.md` line 29).
- **Q7. Property-test library. DECIDED: `fast-check`, owner approved.** The platform spec's task 1 adds it and logs it in `docs/dependencies.md`; ghost-rooms only depends on that task.
- **Q8. Extra tRPC procedures. DECIDED yes.** `rooms.lookup` (read) is added next to `rooms.create` (limit class `roomCreate`) and `rooms.recordMatch` (write); `create` and `recordMatch` update last activity (A16). Platform's table uses these names.
- **Q9. Seasonal spooky pool.** The research (decision 2) suggests one Haunted week plus the Ghost Room pool all month. Default kept: this spec does not make themes seasonal; the three spooky Ghost-suitable themes are always in the rotating pool. This is consistent with the conductor default.
- **Q10. Exclude the research's "daily only" hard themes from rooms?** The conductor default only excludes themes under 8 classes. Default: size rule only, and the catalogue may later add a `roomSafe` flag without changing this spec.
- **Q11. Is host-meta in presence acceptable?** T7 lists presence as handle, character, lives, ready. Default: add `joinedAt` for everyone and `settings`, `phase` for the host (A2), because takeover needs a join order and the lobby needs settings with no new event name.

### Assumptions

- **A1. Theme rules.** A turn's category is one theme from the catalogue. Eligibility: 8 or more classes when 3 or more players are present; a fixed theme under 8 classes is refused at start for 3 or more players (Requirement 4.6). Rotating draws use a seed (a number in the first `turn_start`) and a pure function so every browser can verify the chosen theme. Why: tombstones run out fast on short themes (research section 3, decision 4).
- **A2. Presence extras.** Presence adds `joinedAt` (epoch ms set when the browser first joins, kept on rejoin) for everyone, and the host adds `settings`, `phase` (lobby, playing, results) and `matchId`. Order is `joinedAt` then user id. `joinedAt` is a device clock value but only an ordering hint, never used for the fuse, so T7's rule against device clock times for the fuse still holds. Why: Supabase presence has no join order of its own.
- **A3. Sync reply carries state.** `sync_reply` carries the match state copy and elapsed fuse time as well as strokes, because T7 has no other path for a late joiner to learn tombstones and lives.
- **A4. Host is sticky.** The host changes only when the current host's presence leaves. A returning former host does not reclaim the role, which prevents flapping because their `joinedAt` is still earliest.
- **A5. Late joiners are spectators.** See Q2.
- **A6. Start condition.** At least 2 players and every non-host player ready. `ready` exists in presence per T7 but no document says when start is allowed.
- **A7. Auto-answer.** The holder's browser sends `answer` the first time the same valid, unused label is top-1 at confidence 0.5 or more on 2 consecutive reads (about 500 ms), so a flicker does not end the turn. The player does not press a button; no document describes a submit control for rooms.
- **A8. Latency allowance.** The host accepts an `answer` up to 500 ms after its own fuse ends, because the holder's clock and the network lag behind the host's.
- **A9. Life regain.** Each time a player's points cross a further multiple of the "points to regain a life" setting they gain one life, capped at the room's starting lives. The doc names the setting but not the rule.
- **A10. Rarity bonus.** `round(200 * (1 - share))` from an all-time share; no data gives 0. See Q3.
- **A11. Plausibility cap.** `recordMatch` rejects a standing whose points exceed `300 * answers + 250` (100 plus at most 200 per answer, plus the win bonus), or whose answers exceed the number of classes in the catalogue. It also caps each player at 3000 room points per UTC day (R15.8, R15.9), so many forged matches cannot mint unlimited shop points; `recordMatch` trusts client-sent standings, so this is the bound on that. Not anti-cheat; it only bounds the damage of a forged call (S8).
- **A12. Chat and card limits.** 140-character chat, 1 per second at the sender, receivers drop messages closer than 800 ms from the same sender (jitter allowance), room card updates at most every 2 seconds.
- **A13. Pause between turns.** 3 seconds after each `turn_result`.
- **A14. Takeover turn.** The restarted turn is a normal `turn_start` with reason `takeover`, same holder and same theme.
- **A15. Envelope.** Every message carries `v: 1`, the sender's user id as `from`, and the match id. `from` is not authenticated (Non-goals).
- **A16. Room procedures.** `rooms.lookup` and last-activity updates, see Q8. A public room card's display name is "<host handle>'s room"; no name setting exists in T6.
- **A17. Exhausted theme.** If every class of the turn's theme is tombstoned, that turn draws from the rotating pool instead (even in fixed mode). If the whole pool is tombstoned the match ends with reason `pool_exhausted` and the winner is the player with the most points, ties broken as in A18 (R8.9); with a catalogue of around 300 classes this is not expected to happen.
- **A18. Standings order.** Standings and placement sort by points descending, then answers descending, then earliest `joinedAt`, then user id. The same order picks the `pool_exhausted` winner. The documents define no tie-break, so this is a drafter default.
