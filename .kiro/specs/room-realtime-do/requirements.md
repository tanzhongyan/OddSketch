# Requirements Document

## Introduction

This spec defines Ghost Room traffic on Cloudflare Workers and Durable Objects. One Durable Object runs each room and is the authority for turn order, the fuse timer, hearts and standings. A Lobby Durable Object holds the public room list and its cap. Supabase stays for Auth and Postgres only. The reference project is [doodleflare](https://github.com/fayazara/doodleflare), which uses the same shape: one Durable Object per room, hibernating WebSockets, alarms for phase timers and a second Durable Object for the public directory.

Owner: Zhong Yan (decision A20) builds the Worker, both Durable Objects and the room routes.

Related specs, one line each:

- [room-settings-and-rules](../room-settings-and-rules/requirements.md): what a room contains, hearts, the fuse and the balloon.
- [ghost-rooms](../ghost-rooms/requirements.md): the pure match functions, the room list rules and the screens.
- [fe-be-contract](../fe-be-contract/requirements.md): the message unions, `routeContract` and the fake backend.
- [recognition-and-confirm](../recognition-and-confirm/requirements.md): inference rates and the top-1 guess.
- [daily-dig](../daily-dig/prompt-themes.md): the fixed prompt data module the Room_DO imports.
- [power-ups](../power-ups/requirements.md): the Purchase_Proof format, the `powerups.use` route that returns it, the reject reasons and the void route that refunds a rejected proof.
- [admin-console](../admin-console/requirements.md): the room screens that call the admin endpoints of Requirement 9.

## Glossary

- **Realtime_Worker**: The Cloudflare Worker in `workers/` that accepts WebSocket upgrades and forwards them to a Room_DO or the Lobby_DO.
- **Room_DO**: One Durable Object per room, with SQLite storage and hibernating WebSockets.
- **Lobby_DO**: The single Durable Object that holds the public room list.
- **Room_Machine**: The pure room state machine in `packages/shared/contract/match/`. It takes a state and an input and returns a new state and a list of effects.
- **Hibernation**: The state where a Durable Object holds open WebSockets while idle and is not billed for duration.
- **Billable_Request**: A Durable Object billing unit. Twenty incoming WebSocket messages count as one.
- **Rate_Constants**: The named constants in the Contract_Package listed in Requirement 4.
- **Fuse**: The turn countdown defined in room-settings-and-rules.
- **Prompt_Data**: The committed module of themes, classes and tiers in the Contract_Package. The Room_DO imports it and never reads Postgres.
- **Contract_Package**: The folder `packages/shared/contract/` (see fe-be-contract).
- **Worker_Secret**: The shared secret `WORKER_SECRET` that authenticates calls between the app and the Realtime_Worker.
- **Purchase_Proof**: The short-lived signed token that the app returns after a room power-up purchase. power-ups defines its fields.
- **Room_Name**: The display name of a public room, picked by the Lobby_DO from `ROOM_NAMES` in the Contract_Package (ghost-rooms Requirement 3).
- **Proof_Secret**: The secret `POWERUP_PROOF_SECRET` that signs and verifies a Purchase_Proof. It differs from the Worker_Secret.
- **Mock_Room_Server**: The Bun server in `scripts/mock-room-server.ts` that stands in for the Realtime_Worker in frontend work and end-to-end tests.

## Requirements

### Requirement 1: Worker and Durable Objects

**User Story:** As a player, I want rooms that stay fast and fair, so that a slow browser cannot stall or cheat a match.

#### Acceptance Criteria

1. THE Realtime_Worker SHALL accept a WebSocket upgrade at `/rooms/<CODE>` and `/lobby` and forward it to the Room_DO named by the code or to the Lobby_DO.
2. THE Room_DO and the Lobby_DO SHALL accept connections with the WebSocket Hibernation API and keep each connection's user id, handle and linked state in its serialised attachment.
3. THE Room_DO SHALL write its match state to SQLite storage at every turn boundary and keep the current drawing only in memory.
4. IF the Room_DO restarts during a turn, THEN THE Room_DO SHALL restart that turn with a full Fuse and a blank canvas.
5. THE Room_DO SHALL own turn order, the Fuse, hearts, tombstones, standings and the host role.
6. WHEN a turn starts, THE Room_DO SHALL set the Fuse deadline and send the Fuse duration in milliseconds with a server sequence number.
7. WHEN the Fuse deadline passes with no accepted `submit`, THE Room_DO SHALL lock the canvas, decide the turn with Outcome `timed_out`, apply the heart rules of room-settings-and-rules and start the next turn after `TURN_PAUSE_MS`.
8. WHEN the host leaves, THE Room_DO SHALL give the host role to the earliest-joined remaining player; the host role SHALL carry settings and start rights only.
9. WHEN a connection closes mid-match, THE Room_DO SHALL keep the player for `RECONNECT_GRACE_MS` and let the player resume with the same user id.
10. THE client SHALL track the Fuse with `performance.now` from the received duration and SHALL treat the server result as final.
11. THE Room_Machine SHALL hold every match rule, built on the ghost-rooms match functions, and both the Room_DO and the Mock_Room_Server SHALL run it, so the rules exist once.
12. THE files under `workers/` SHALL import only from the Contract_Package, `jose` and Cloudflare types, and never from `src/`.
13. WHEN a category has fewer than `ROOM_CATEGORY_MIN_UNUSED` unused classes left, THE Room_DO SHALL pick a new category from the room's pool and send `category_change` to every connection.
14. WHEN the Room_DO receives a `submit` whose label is outside the turn's Class_List or is a Tombstone, THE Room_DO SHALL send the sender `{ type: "submit_rejected", turnId, reason: "off_theme" }`, keep the Fuse and the turn unchanged, and accept further `submit` messages until one is accepted or the Fuse ends.
15. THE Room_DO SHALL never read the `confidence` of a `submit` to decide it; it SHALL pass the value on in `turn_result` for stats only.
16. WHEN the Room_DO accepts a `submit`, THE Room_DO SHALL clear the Fuse deadline and send `turn_result` with Outcome `confirmed`; WHEN the Fuse ends first, THE Room_DO SHALL send Outcome `timed_out` and ignore a later `submit` for that turn.
17. THE Room_DO SHALL keep one Durable Object alarm set to the earliest of its pending deadlines (Fuse, turn pause, grace expiries, result retry, empty-room cleanup).

### Requirement 2: Authentication and trust

**User Story:** As the owner, I want every connection tied to a verified user, so that nobody can play as someone else.

#### Acceptance Criteria

1. WHEN a WebSocket upgrade arrives, THE Realtime_Worker SHALL verify the Supabase access token from the `token` query parameter and answer 401 with no body detail when the token is missing, malformed, expired or badly signed.
2. THE Realtime_Worker SHALL verify the token against the project's JWKS at `<SUPABASE_URL>/auth/v1/.well-known/jwks.json` and SHALL accept a shared-secret binding instead only when the JWKS binding is absent.
3. THE Realtime_Worker SHALL read the user id from `sub` and the linked state from `is_anonymous` of the verified token, and SHALL ignore any identity in query strings or message bodies.
4. THE Realtime_Worker SHALL read every secret only from bindings, SHALL never log a token, and SHALL log request paths without the query string.
5. WHEN an upgrade names a room code with no initialised Room_DO, THE Realtime_Worker SHALL answer 404.
6. WHEN the app creates a room, THE `rooms.create` procedure SHALL call `POST /rooms/<CODE>/init` with the Worker_Secret, the host id and the validated Room_Settings, and no class data.
7. IF a call to a Worker endpoint other than the two upgrades lacks a valid Worker_Secret, THEN THE Realtime_Worker SHALL answer 401 and change nothing, comparing the secret in constant time.
8. WHEN a user opens a second socket to the same room, THE Room_DO SHALL close the older socket with close code `replaced` (4009).
9. THE Room_DO SHALL select every prompt theme and class from the Prompt_Data and SHALL never read Postgres.
10. IF a message fails schema validation, THEN THE Room_DO SHALL drop it and increment a per-room counter.
11. IF a message exceeds `MESSAGE_SIZE_CAPS` for its type, THEN THE Room_DO SHALL close that connection with `message_too_large` (4008) and keep the room running.
12. IF a connection sends more than 30 messages in one second, THEN THE Room_DO SHALL close that connection with `too_many_messages` (4029).

### Requirement 3: Lobby, public room list and the room cap

**User Story:** As a player, I want a live list of public rooms that never grows past what the home hill can show, so that I can join one in a tap.

#### Acceptance Criteria

1. THE Lobby_DO SHALL hold one card per public room with the fields of `lobbyCardSchema` in the Contract_Package.
2. THE Lobby_DO SHALL hold at most `PUBLIC_ROOMS_MAX` (20, decision A30) cards and reservations together.
3. WHEN `POST /rooms/<CODE>/init` asks for a public room and the Lobby_DO is full, THE Realtime_Worker SHALL answer 409 with `{ code: "public_rooms_full" }` and create no room state.
4. WHEN `rooms.create` receives that 409, THE procedure SHALL answer `CONFLICT` with `appCode: "public_rooms_full"` and store no `rooms` row.
5. WHEN a host switches a private room to public while the Lobby_DO is full, THE Room_DO SHALL keep the room private and send the host `{ type: "error", code: "public_rooms_full" }`.
6. WHEN a public room's player count or phase changes, THE Room_DO SHALL update its card at most once per `LOBBY_UPDATE_MS`.
7. WHEN a room becomes private, is closed, or stays empty for 5 minutes, THE Room_DO SHALL remove its card and free its slot.
8. WHEN a viewer opens `/lobby`, THE Lobby_DO SHALL send all current cards and then each change.
9. THE Lobby_DO SHALL accept viewers from Guests and Linked_Players and SHALL accept card writes only through Durable Object calls from a Room_DO.
10. WHEN a public room's card is first listed, THE Lobby_DO SHALL give it a Room_Name from `ROOM_NAMES` that no other listed card uses, keep that name until the card is removed, and return it to the Room_DO for its snapshot.
11. THE Room_DO of a private room SHALL hold no Room_Name, and its snapshot SHALL carry `name: null`.

### Requirement 4: Rates and billing constants

**User Story:** As a developer, I want every rate named in one place with its cost reason, so that nobody raises one without seeing the bill.

#### Acceptance Criteria

1. THE Contract_Package SHALL export the Rate_Constants in the table below, each with a comment naming its cost reason.
2. THE Room_DO SHALL relay a stroke batch to the other connections at the `STROKE_BATCH_MS` interval at most.
3. THE client SHALL send at most one `guess` message per `GUESS_BROADCAST_MS`, carrying the Holder's top-1 guess as `{ label, confidence }` and not a list.
4. THE client SHALL send no stroke message while the Holder is not drawing.
5. WHEN the spike S2 run (Requirement 7) shows a median stroke latency above 150 ms, THE team SHALL lower `STROKE_BATCH_MS` toward its floor of 50 ms and record the cost change in `docs/product/tech-stack.md`.

| Constant                | Default        | Reason                                                     |
| ----------------------- | -------------- | ---------------------------------------------------------- |
| `STROKE_BATCH_MS`       | 100 (floor 50) | Smooth strokes at 10 incoming messages a second per drawer |
| `GUESS_BROADCAST_MS`    | 500            | Two top-1 updates a second are enough for watchers         |
| `INFERENCE_INTERVAL_MS` | 250            | CNN runs about 4 times a second, only when strokes changed |
| `LOBBY_UPDATE_MS`       | 2000           | One room-card update per room per 2 seconds                |
| `CHAT_MIN_INTERVAL_MS`  | 1000           | One chat message per second per player                     |
| `RECONNECT_GRACE_MS`    | 20000          | Long enough for a phone to reconnect                       |
| `TURN_PAUSE_MS`         | 3000           | Everyone sees the result before the next turn              |

### Requirement 5: Client transport

**User Story:** As the frontend builder, I want the room client to sit behind one interface, so that screens do not care about the transport.

#### Acceptance Criteria

1. THE room client SHALL reach the Realtime_Worker only through the `ChannelLike` interface, implemented over WebSocket.
2. WHEN a WebSocket closes unexpectedly, THE room client SHALL reconnect with exponential backoff capped at 5 seconds and resume within the grace window.
3. IF the upgrade is refused or the socket closes with `unauthorized` (4401), THEN THE room client SHALL refresh the Supabase session once and retry once.
4. WHEN the room client receives `hello` with a different protocol version, THE room client SHALL show the "update the page" screen.
5. THE Mock_Room_Server SHALL serve the same paths, messages and close codes as the Realtime_Worker, so the room client runs against either with only `NEXT_PUBLIC_ROOMS_URL` changed.

### Requirement 6: Saving the match result

**User Story:** As a winner, I want my result stored reliably, so that my wins and points are counted.

#### Acceptance Criteria

1. WHEN a match ends with a winner, THE Room_DO SHALL post `matchResultBodySchema` to `MATCH_RESULT_PATH` on the app with the Worker_Secret in `WORKER_SECRET_HEADER`.
2. THE app route SHALL parse the body with `parseJsonBody`, verify the Worker_Secret in constant time, and be idempotent on the match id.
3. IF the call fails or answers 5xx, THEN THE Room_DO SHALL keep the result in storage and retry with exponential backoff from 2 s up to 10 minutes, until a call answers 2xx or 24 hours pass.
4. IF the app answers 4xx other than 429, THEN THE Room_DO SHALL drop the stored result and log the status, because a retry cannot succeed.
5. THE app route SHALL apply the points caps and Guest exclusion of room-settings-and-rules.
6. THE `appRouter` SHALL hold no `rooms.recordMatch` procedure, so no browser can record a match (decision A23).

### Requirement 7: One realtime path, local run and verifying the design

**User Story:** As a maintainer, I want one realtime path that runs on my machine, so that no code or doc points to a service the product does not use.

#### Acceptance Criteria

1. THE repository SHALL hold no Supabase Realtime channel, no policy on `realtime.messages`, no `make smoke-realtime` target and no realtime smoke script, and `supabase/config.toml` SHALL set `[realtime] enabled = false`.
2. THE `workers/` folder SHALL be a Bun workspace package with its own `package.json`, `tsconfig.json` and `wrangler.jsonc`, and SHALL run locally with `wrangler dev` and no Docker.
3. THE local Realtime_Worker SHALL verify tokens from local Supabase and post results to the local app, with its bindings read from `workers/.dev.vars`, which git ignores.
4. THE S2 spike SHALL run 8 clients for 5 minutes against `wrangler dev` and a preview deployment and SHALL pass at a median stroke latency under 150 ms.
5. THE spike result SHALL be recorded in `docs/product/tech-stack.md`, with request and duration numbers compared with its cost table.
6. THE `make verify` gate SHALL typecheck and unit-test `workers/`, including token checks, message validation, the Fuse, hearts, host handover, the grace window, the Lobby cap and Purchase_Proof checks.
7. THE Cloudflare account SHALL have Durable Objects and Workers spending limits with email alerts at 50% and 80% before judging (platform Requirement 14).

### Requirement 8: Power-up purchase proof in a turn

**User Story:** As a Holder, I want a power-up I bought to reset my fuse at once, so that the extra time is fair and nobody can fake it.

#### Acceptance Criteria

1. THE client-to-server union SHALL hold `{ type: "power_up", turnId, proof }`, where `proof` is the Purchase_Proof string returned by `powerups.use` with a room context.
2. WHEN a `power_up` message arrives, THE Room_DO SHALL run the contract's `verifyProof` with the Proof_Secret binding before it reads any claim.
3. THE Room_DO SHALL reject a proof longer than `POWERUP_PROOF_MAX_CHARS` before any other check.
4. THE Room_DO SHALL accept a verified proof only when `sub` is the sender's verified user id and the current Holder, `room` is its own code, `turn` is the current undecided turn, and `pu` is allowed in rooms.
5. THE Room_DO SHALL store each accepted nonce until the proof expires and SHALL reject a proof whose nonce it has stored.
6. THE Room_DO SHALL accept at most one power-up per turn (decision A29).
7. WHEN a Purchase_Proof is accepted, THE Room_DO SHALL reset the Fuse deadline to the full fuse length of that turn and send every connection `{ type: "power_up_applied", turnId, playerId, powerUpId, fuseMs, seq }`.
8. WHILE the Holder's purchase dialog is open, THE Room_DO SHALL keep the Fuse running (decision S64).
9. IF a Purchase_Proof is rejected, THEN THE Room_DO SHALL change nothing and send only the sender `{ type: "power_up_rejected", turnId, reason }`, with `reason` from the reject table of the power-ups design.
10. WHEN the Room_DO rejects a proof for any reason except `malformed`, `bad_signature` or `replayed`, THE Room_DO SHALL call `POST /api/internal/powerups/void` with `{ nonce, reason }` and the Worker_Secret. It SHALL make no void call for those three reasons (power-ups Requirement 6.5).
11. IF the void call fails or answers 5xx, THEN THE Room_DO SHALL retry it with the backoff of Requirement 6.3 and drop it on any other 4xx.
12. THE Room_DO SHALL never read Postgres to check a power-up; the void call is its only power-up call to the app.

### Requirement 9: Admin controls for live rooms

**User Story:** As staff, I want to see live rooms, close one and remove a player, so that I can stop abuse during judging.

#### Acceptance Criteria

1. THE Realtime_Worker SHALL serve `GET /lobby/cards`, `GET /rooms/<CODE>/view`, `POST /rooms/<CODE>/close` and `POST /rooms/<CODE>/kick` with `{ userId }`, each guarded by the Worker_Secret.
2. WHEN a room is closed, THE Room_DO SHALL send every connection `{ type: "error", code: "room_closed" }`, close every socket with `room_closed` (4010), remove its card, record no match result and clear its storage.
3. WHEN a player is kicked, THE Room_DO SHALL close that player's sockets with `kicked` (4003), mark the player out, and refuse that user id for the rest of the room's life.
4. WHEN `GET /rooms/<CODE>/view` names a live room, THE Room_DO SHALL answer `adminRoomViewSchema`: host, settings, phase, Room_Name and each player's handle, hearts and linked state; an unknown code SHALL answer 404.
5. THE app SHALL call these endpoints only from `admin.*` procedures and SHALL write an audit row for each close and kick (admin-access).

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

Duration, not messages, sets the bill, so batching strokes further saves little money; it lowers latency load only. At 20 public rooms (A30) all playing at once, a 10-minute window costs 1,500 GB-s.

| Option                      | Authority for timer | Cost shape                                     | Verdict                                                              |
| --------------------------- | ------------------- | ---------------------------------------------- | -------------------------------------------------------------------- |
| Cloudflare Room_DO (chosen) | Server, with alarms | Duration of active rooms; messages near free   | Fits: no server to run, one object per room, no race between players |
| Supabase Realtime           | Host browser        | Messages delivered, 200 connection cap on free | Rejected: host can stall or cheat; quota binds quickly               |
| Ably or Pusher              | Host browser        | Per message and per connection                 | Rejected: still no server authority                                  |
| Node server on a VPS        | Server              | Always-on machine                              | Rejected: VPS dropped by the owner                                   |

## Open questions

1. Is the Cloudflare Paid plan ($5 a month) approved for judging week? Recommended default: yes. Free covers development and the demo at about 170 matches a day, but a quota block mid-judging would be costly.
2. Does the hosted Supabase project sign tokens with asymmetric keys (JWKS) or the shared JWT secret? Recommended default: JWKS, which projects created after May 2025 use; local Supabase falls back to the shared secret.
3. Should a kicked user be refused only for the current match or for the room's whole life? Recommended default: the room's whole life (Requirement 9.3).
