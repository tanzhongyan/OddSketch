# Requirements Document

## Introduction

This spec defines Ghost Room traffic on Cloudflare Workers and Durable Objects. One Durable Object runs each room and is the authority for turn order, the fuse timer, hearts and standings. A Lobby Durable Object holds the public room list. Supabase stays for Auth and Postgres only. The reference project is [doodleflare](https://github.com/fayazara/doodleflare), which uses the same shape: one Durable Object per room, hibernating WebSockets, alarms for phase timers and a second Durable Object for the public directory.

Rules for what a room contains are in [room-settings-and-rules](../room-settings-and-rules/requirements.md). The shared protocol package is in [fe-be-contract](../fe-be-contract/requirements.md). CNN inference rates, the live guess and the fixed prompt data are in [recognition-and-confirm](../recognition-and-confirm/requirements.md).

## Glossary

- **Realtime_Worker**: The Cloudflare Worker that accepts WebSocket upgrades and forwards them to a Room_DO.
- **Room_DO**: One Durable Object per room, with SQLite storage and hibernating WebSockets.
- **Lobby_DO**: The single Durable Object that holds the public room list.
- **Hibernation**: The state where a Durable Object holds open WebSockets while idle and is not billed for duration.
- **Billable_Request**: A Cloudflare Durable Object billing unit. Twenty incoming WebSocket messages count as one.
- **Rate_Constants**: The named constants in the Contract_Package listed in Requirement 4.
- **Fuse**: The turn countdown defined in room-settings-and-rules.
- **Prompt_Data**: The committed module of themes, classes and tiers in the Contract_Package (see recognition-and-confirm Requirement 4). The Room_DO imports it and never reads Postgres.
- **Contract_Package**: The folder `packages/shared/contract/` (see fe-be-contract).
- **Worker_Secret**: The shared secret that authenticates calls between the app and the Realtime_Worker.

## Requirements

### Requirement 1: Worker and Durable Objects

**User Story:** As a player, I want rooms that stay fast and fair, so that a slow browser cannot stall or cheat a match.

#### Acceptance Criteria

1. THE Realtime_Worker SHALL accept a WebSocket upgrade at `/rooms/<CODE>` and forward it to the Room_DO named by the code.
2. THE Room_DO SHALL accept connections with the WebSocket Hibernation API.
3. THE Room_DO SHALL keep its match state in SQLite storage written at turn boundaries, and SHALL keep the current drawing only in memory.
4. IF the Room_DO restarts during a turn, THEN THE Room_DO SHALL restart that turn with a full Fuse and a blank canvas.
5. THE Room_DO SHALL own turn order, the Fuse, hearts, tombstones, standings and the host role.
6. WHEN a turn starts, THE Room_DO SHALL set a Durable Object alarm for the Fuse end and send the Fuse duration in milliseconds with a server sequence number.
7. WHEN the Fuse alarm fires with no accepted `submit`, THE Room_DO SHALL lock the canvas, decide the turn with Outcome `timed_out`, apply the heart rules of room-settings-and-rules and start the next turn, with no pick phase and no extra time.
8. WHEN the host leaves, THE Room_DO SHALL give the host role to the earliest-joined remaining player; THE host role SHALL carry settings and start rights only and no timing duty.
9. WHEN a connection closes mid-match, THE Room_DO SHALL keep the player for 20 seconds and let the player resume with the same user id.
10. THE client SHALL track the Fuse with `performance.now` from the received duration, show it as the inflating balloon of room-settings-and-rules Requirement 3 and SHALL treat the server result as final.
11. THE match logic (class selector, hearts, turn order and rules) SHALL be pure functions in the Contract_Package, and the files under `workers/` SHALL import only from the Contract_Package and never from `src/`.
12. WHEN a category has fewer than `ROOM_CATEGORY_MIN_UNUSED` unused classes left, THE Room_DO SHALL pick a new category from the room's category pool and send a `category_change` notice to every connection (see room-settings-and-rules Requirement 7).
13. THE Contract_Package SHALL define the Holder's `submit` message as `{ type: "submit", turnId, label, confidence }`, where `label` is a string and `confidence` is a number from 0 to 1, and SHALL define no message for a pick phase, a pick or a "none of these".
14. WHEN the Room_DO rejects a `submit` (label outside the turn's Class_List, a Tombstone, or confidence below `CONFIRM_CONFIDENCE_MIN`), THE Room_DO SHALL send the sender `{ type: "submit_rejected", turnId, reason: "off_theme" }`, keep the Fuse alarm and the turn unchanged, and accept further `submit` messages for that turn until one is accepted or the Fuse alarm fires.
15. WHEN the Room_DO accepts a `submit`, THE Room_DO SHALL cancel the Fuse alarm and send `turn_result` with Outcome `confirmed`; WHEN the Fuse alarm fires first, THE Room_DO SHALL send `turn_result` with Outcome `timed_out` and SHALL ignore a `submit` that arrives afterwards for that turn.

### Requirement 2: Authentication and trust

**User Story:** As the owner, I want every connection tied to a verified user, so that nobody can play as someone else.

#### Acceptance Criteria

1. WHEN a WebSocket upgrade arrives, THE Realtime_Worker SHALL verify the Supabase access token and refuse the upgrade with status 401 when the token is missing, expired or invalid.
2. THE Realtime_Worker SHALL read the user id and the Guest or Linked_Player state from the verified token and ignore any identity in query strings or message bodies.
3. THE Realtime_Worker SHALL read the verification key and the Worker_Secret only from environment bindings and SHALL never log tokens.
4. WHEN the app creates a room, THE `rooms.create` procedure SHALL call the Realtime_Worker with the Worker_Secret to initialise the Room_DO with the host id and the validated Room_Settings.
5. IF a call to the Realtime_Worker lacks a valid Worker_Secret, THEN THE Realtime_Worker SHALL answer 401 and change nothing.
6. THE Room_DO SHALL select every prompt theme and class from the Prompt_Data and SHALL never read Postgres.
7. IF a message fails schema validation, THEN THE Room_DO SHALL drop it and increment a per-room counter.
8. IF a message exceeds the size cap for its type, THEN THE Room_DO SHALL close that connection with an error code and keep the room running.
9. IF a connection sends more than 30 messages per second, THEN THE Room_DO SHALL close that connection.

### Requirement 3: Lobby and public room list

**User Story:** As a player, I want a live list of public rooms, so that I can join one in a tap.

#### Acceptance Criteria

1. THE Lobby_DO SHALL hold one card per public room: code, host handle, player count, max players, category pool size and phase.
2. WHEN a public room's player count or phase changes, THE Room_DO SHALL update the Lobby_DO at most once per `LOBBY_UPDATE_MS`.
3. WHEN a room becomes private, ends or stays empty for 5 minutes, THE Room_DO SHALL remove its card.
4. WHEN a viewer opens the room list, THE Lobby_DO SHALL send the current cards and then each change.
5. THE Lobby_DO SHALL accept viewers from Guests and Linked_Players and accept writes only from a Room_DO.

### Requirement 4: Rates and billing constants

**User Story:** As a developer, I want every rate named in one place with its cost reason, so that nobody raises one without seeing the bill.

#### Acceptance Criteria

1. THE Contract_Package SHALL export the Rate_Constants in the table below, each with a comment naming its cost reason.
2. THE Room_DO SHALL relay a stroke batch to the other connections at the `STROKE_BATCH_MS` interval at most.
3. THE client SHALL send at most one `guess` message per `GUESS_BROADCAST_MS`, carrying the Holder's top-1 guess as `{label, confidence}` and not a list.
4. THE client SHALL send no stroke message while the Holder is not drawing.
5. WHEN the spike S2 run (Requirement 7) shows a median stroke latency above 150 ms, THE team SHALL lower `STROKE_BATCH_MS` toward its floor of 50 ms and record the cost change in `docs/product/tech-stack.md`.

| Constant                | Default        | Reason                                                                                   |
| ----------------------- | -------------- | ---------------------------------------------------------------------------------------- |
| `STROKE_BATCH_MS`       | 100 (floor 50) | Smooth strokes at 10 incoming messages a second per drawer                               |
| `GUESS_BROADCAST_MS`    | 500            | Two top-1 updates a second are enough for watchers                                       |
| `INFERENCE_INTERVAL_MS` | 250            | CNN runs about 4 times a second, only when strokes changed (see recognition-and-confirm) |
| `LOBBY_UPDATE_MS`       | 2000           | One room-card update per room per 2 seconds                                              |
| `CHAT_MIN_INTERVAL_MS`  | 1000           | One chat message per second per player                                                   |
| `RECONNECT_GRACE_MS`    | 20000          | Long enough for a phone to reconnect                                                     |

### Requirement 5: Client transport

**User Story:** As the Frontend_Owner, I want the room client to sit behind one interface, so that screens do not care about the transport.

#### Acceptance Criteria

1. THE room client SHALL reach the Realtime_Worker only through the `ChannelLike` interface, implemented over WebSocket.
2. WHEN a WebSocket closes unexpectedly, THE room client SHALL reconnect with exponential backoff capped at 5 seconds and resume within the grace window.
3. IF the Realtime_Worker answers 401, THEN THE room client SHALL refresh the Supabase session once and retry once.
4. WHEN the room client receives `hello` with a different protocol version, THE room client SHALL show the "update the page" screen.
5. THE repository SHALL keep a `ChannelLike` double for Storybook and tests (see fe-be-contract).

### Requirement 6: Saving the match result

**User Story:** As a winner, I want my result stored reliably, so that my wins and points are counted.

#### Acceptance Criteria

1. WHEN a match ends with a winner, THE Room_DO SHALL call a server-only app route with the Worker_Secret, carrying the match id, room code and the standings of Linked_Players.
2. THE app route SHALL parse the body with `parseJsonBody`, verify the Worker_Secret in constant time, and be idempotent on the match id.
3. IF the call fails, THEN THE Room_DO SHALL retry from an alarm with exponential backoff and keep the result in storage until a call succeeds or 24 hours pass.
4. THE app route SHALL apply the points caps and Guest exclusion of room-settings-and-rules Requirement 5.

### Requirement 7: One realtime path and verifying the design

**User Story:** As a maintainer, I want one realtime path, so that no code or doc points to a service the product does not use.

#### Acceptance Criteria

1. THE repository SHALL hold no Supabase Realtime channel, policy on `realtime.messages`, or realtime smoke script, and `supabase/config.toml` SHALL set `[realtime]` to disabled.
2. THE S2 spike SHALL run 8 clients for 5 minutes against `wrangler dev` and a preview deployment and SHALL pass at a median stroke latency under 150 ms.
3. THE spike result SHALL be recorded in `docs/product/tech-stack.md`, written around the Cloudflare limits.
4. THE Realtime_Worker SHALL run locally with the Cloudflare dev runtime and no Docker.
5. THE `make verify` gate SHALL typecheck and unit-test the `workers/` folder, including message validation, the Fuse alarm, hearts, host handover and the grace window.
6. THE Cloudflare account SHALL have a Durable Objects spending limit and an email alert set before judging.

## Design rationale: cost model

Prices come from the [Durable Objects pricing page](https://developers.cloudflare.com/durable-objects/platform/pricing/). Content was rephrased for compliance with licensing restrictions.

- Incoming WebSocket messages count as requests at a 20 to 1 ratio. Outgoing messages are free. A fan-out from one drawer to seven watchers therefore costs only the one incoming message.
- Duration is billed in wall-clock time at 128 MB while the object is active and cannot hibernate. A room in the lobby or between matches hibernates and costs nothing for duration.
- Free plan: 100,000 requests and 13,000 GB-s a day. Paid plan: from $5 a month with 1 million requests and 400,000 GB-s included, then $0.15 per million requests and $12.50 per million GB-s. SQLite-backed Durable Objects work on both plans.

Worked estimate for one 10-minute match of 8 players, assuming the drawer is always sending:

| Item                                       | Calculation                                               | Result      |
| ------------------------------------------ | --------------------------------------------------------- | ----------- |
| Incoming messages                          | 600 s × (10 strokes + 2 guesses + about 1 other) a second | about 7,800 |
| Billable requests                          | 7,800 ÷ 20, plus 8 connects and about 20 alarms           | about 420   |
| Duration                                   | 600 s × 0.125 GB, no hibernation during play              | 75 GB-s     |
| Matches a day on Free                      | 13,000 ÷ 75                                               | about 170   |
| Matches a month included on Paid           | 400,000 ÷ 75                                              | about 5,300 |
| Cost of 1,000 matches beyond the allowance | 75,000 GB-s × $12.50 per million                          | about $0.94 |

Duration, not messages, sets the bill, so batching strokes further saves little money; it lowers latency load only. Supabase Realtime counts every delivered message toward a quota of 2 million a month, about 100,000 per match, which allows roughly 20 matches a month on the free tier.

| Option                      | Authority for timer | Cost shape                                     | Verdict                                                              |
| --------------------------- | ------------------- | ---------------------------------------------- | -------------------------------------------------------------------- |
| Cloudflare Room_DO (chosen) | Server, with alarms | Duration of active rooms; messages near free   | Fits: no server to run, one object per room, no race between players |
| Supabase Realtime           | Host browser        | Messages delivered, 200 connection cap on free | Rejected: host can stall or cheat; quota binds quickly               |
| Ably or Pusher              | Host browser        | Per message and per connection                 | Rejected: still no server authority                                  |
| Node server on a VPS        | Server              | Always-on machine                              | Rejected: VPS dropped by the owner                                   |

## Open questions

1. Is the Cloudflare Paid plan ($5 a month) approved for judging week? Recommended default: yes; Free works for development and the demo at about 170 matches a day, but a quota block mid-judging would be costly.
2. Which JWT verification does the Supabase project use, a signing-key JWKS or the shared secret? Recommended default: the JWKS if enabled, otherwise the shared secret as a Worker binding.
