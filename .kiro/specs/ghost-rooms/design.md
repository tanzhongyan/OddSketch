# Design: ghost-rooms

Read `requirements.md` first. Requirement numbers (R1.2) refer to it. Rate constants, the Worker and the Durable Objects are specified in [room-realtime-do](../room-realtime-do/requirements.md). Settings and hearts are in [room-settings-and-rules](../room-settings-and-rules/requirements.md). Recognition and the fixed prompt data are in [recognition-and-confirm](../recognition-and-confirm/requirements.md). Power-up prices, the purchase route and the Purchase_Proof format are in [power-ups](../power-ups/requirements.md). The message schemas live in `packages/shared/contract` ([fe-be-contract](../fe-be-contract/requirements.md)).

## Approaches

| Approach                                                                                                                                                     | Trades off                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Cloudflare Worker and one Room Durable Object per room (chosen).** The Room_DO owns turn order, the fuse alarm, hearts, tombstones, standings and host. | One server clock, hibernating WebSockets, cost follows active rooms (`ARCHITECTURE.md`). Adds a `workers/` deploy. The DO cannot read Postgres, so it receives its inputs at init. |
| B. Host browser as authority over a pub/sub service.                                                                                                         | No server clock, a modified host can cheat, and a host leaving needs a hand-off. Rejected.                                                                                         |
| C. Database rows per turn with clients subscribed.                                                                                                           | Too slow and chatty for strokes and a 15-second fuse. Rejected.                                                                                                                    |

## Module layout

| Path                                               | Owner    | Responsibility                                                                                                                                                              |
| -------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared/contract/room-settings.ts`        | Both     | `roomSettingsSchema`, ranges, defaults, `SETTING_LIMITS`.                                                                                                                   |
| `packages/shared/contract/room-messages.ts`        | Both     | Client and server message unions, size caps, `PROTOCOL_VERSION`, `parseMessage`.                                                                                            |
| `packages/shared/contract/rates.ts`                | Both     | `STROKE_BATCH_MS`, `GUESS_BROADCAST_MS`, `INFERENCE_INTERVAL_MS`, `CHAT_MIN_INTERVAL_MS`, `RECONNECT_GRACE_MS`, `TURN_PAUSE_MS`, `PUBLIC_ROOMS_MAX`.                        |
| `packages/shared/contract/room-names.ts`           | Both     | `ROOM_NAMES`: at least 40 fixed spooky names of at most 18 characters.                                                                                                      |
| `packages/shared/contract/match/fuse.ts`           | Backend  | `fuseMs(settings, lap)`.                                                                                                                                                    |
| `packages/shared/contract/match/turn-order.ts`     | Backend  | `nextHolder(order, living, currentId)` with lap wrap.                                                                                                                       |
| `packages/shared/contract/match/category.ts`       | Backend  | `nextCategory(state, pool, random)`: the turn's theme and Class_List from `unusedClasses` and `pickNextTheme` over the prompt data (recognition-and-confirm Requirement 4). |
| `packages/shared/contract/match/answer.ts`         | Backend  | `decideSubmit(state, submit)`: class list, tombstone and turn checks; returns `accepted` or a rejection with the reason `off_theme`. The confidence is never read.          |
| `packages/shared/contract/match/hearts.ts`         | Backend  | `applyTurnResult(state, result)`: points, hearts, heals, outs.                                                                                                              |
| `packages/shared/contract/match/standings.ts`      | Backend  | `rankStandings`, `evaluateEnd`.                                                                                                                                             |
| `packages/shared/contract/match/host.ts`           | Backend  | `electHost(players)`.                                                                                                                                                       |
| `packages/shared/contract/match/room-bonus.ts`     | Backend  | `roomBonus(tier)`: `TIER_ROOM_BONUS` of a fixed tier.                                                                                                                       |
| `packages/shared/contract/match/profanity.ts`      | Backend  | `filterText(text)`.                                                                                                                                                         |
| `workers/src/room-do.ts`                           | Backend  | Room_DO: sockets, alarms, SQLite persistence, calls the pure match functions.                                                                                               |
| `workers/src/lobby-do.ts`                          | Backend  | Lobby_DO: public room cards.                                                                                                                                                |
| `workers/src/index.ts`                             | Backend  | Realtime_Worker: token check, routing, init endpoint.                                                                                                                       |
| `src/features/ghost-rooms/server/router.ts`        | Backend  | `rooms.create` and `rooms.lookup`.                                                                                                                                          |
| `src/app/api/internal/rooms/match-result/route.ts` | Backend  | Server-only result route (room-realtime-do Requirement 6).                                                                                                                  |
| `src/features/ghost-rooms/realtime/`               | Frontend | `ChannelLike` over WebSocket, reconnect, session store.                                                                                                                     |
| `src/features/ghost-rooms/lib/room-list.ts`        | Frontend | `roomCardState(card)` and `sortRoomCards(cards)`, used by `/rooms` and the home village.                                                                                    |
| `src/features/ghost-rooms/hooks/`, `components/`   | Frontend | Hooks and screens, including the power-up button of a turn and its `RedeemDialog`.                                                                                          |

`workers/` imports only from `packages/shared/contract`, never from `src/`. The match modules import no React, DOM, Cloudflare or Node API, so the Room_DO and Vitest run the same code. Imported, not defined here: canvas-engine for the stroke payload, receiver and `strokesToImageData`; the contract prompt data module (themes, Class_Lists, tiers, `tierOf`, `unusedClasses`, `pickNextTheme`); `~/features/points` for `earnPlayPoints`; the power-ups feature for the power-up button, the effect views and the purchase procedure; `~/shared/components/crayon/redeem-dialog` for the `RedeemDialog`. The Room_DO side (Room_Machine, Lobby_DO cap, Purchase_Proof check) is room-realtime-do's.

## Room lifecycle and init

1. The browser calls `rooms.create`. The router validates the settings and picks a code.
2. The router calls the Worker init endpoint with the Worker_Secret and `{ code, hostId, settings }`. No class data travels. A code already in use returns `409` and the router retries.
3. The Room_DO stores the init data. It never reads Postgres. It imports the prompt data module from the Contract_Package and reads themes, Class_Lists and tiers from it.
4. For a public room, the init call reserves a Lobby_DO slot first (room-realtime-do Requirement 3). A full Lobby_DO makes the init call answer `409 { code: "public_rooms_full" }` with no room state. The router turns it into the app error `public_rooms_full`; a taken code answers `409 { code: "room_exists" }` and retries.
5. The browser opens `wss://<worker>/rooms/<CODE>?token=<access token>`. The Worker verifies the token and forwards the socket to the Room_DO.

## Protocol

The Contract_Package defines two Zod unions keyed on `type`. Every message passes `parseMessage` on the receiving side. The sender identity comes from the verified token, never from the body.

| Client to server | Sender | Rate                       | Notes                                                                                                                     |
| ---------------- | ------ | -------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `ready`          | player | on change                  | Lobby only.                                                                                                               |
| `settings`       | host   | on change                  | Lobby only.                                                                                                               |
| `start`          | host   | once                       | Needs 2 players and all non-hosts ready.                                                                                  |
| `stroke`         | Holder | every `STROKE_BATCH_MS`    | canvas-engine payload untouched.                                                                                          |
| `guess`          | Holder | every `GUESS_BROADCAST_MS` | `{ turnId, label, confidence }` or `{ turnId, cleared: true }`. Top-1 only.                                               |
| `submit`         | Holder | on tap, until accepted     | `{ turnId, label, confidence }`. The label is never null. A rejected submit may be followed by another.                   |
| `power_up`       | Holder | at most once per turn      | `{ turnId, proof }`. The Purchase_Proof that `powerups.use` returns for a room context.                                   |
| `chat`           | anyone | `CHAT_MIN_INTERVAL_MS`     | Not stored.                                                                                                               |
| `sync_request`   | anyone | on gap, once per 2 s       |                                                                                                                           |
| `rename`         | player | `RENAME_MIN_INTERVAL_MS`   | `{ handle }`. Lobby only, per player. Refusals answer `invalid_name`, `name_taken`, `rename_too_soon` or `rename_locked`. |

| Server to client          | Notes                                                                                          |
| ------------------------- | ---------------------------------------------------------------------------------------------- |
| `hello`                   | `PROTOCOL_VERSION`, player id, host id.                                                        |
| `snapshot`                | Settings, phase, players, tombstones, turn, remaining fuse ms, strokes, next stroke sequence.  |
| `presence`                | Players, hearts, ready flags, host id.                                                         |
| `settings`                | Validated settings broadcast.                                                                  |
| `turn_start`              | Turn id, Holder, category prompt, Class_List, lap, fuse ms, server sequence number.            |
| `stroke`, `guess`, `chat` | Relayed unchanged to the other connections.                                                    |
| `submit_rejected`         | To the Holder only: `{ turnId, reason: "off_theme" }`. The fuse keeps running.                 |
| `power_up_applied`        | `{ turnId, playerId, powerUpId, fuseMs, seq }` to every connection after an accepted proof.    |
| `power_up_rejected`       | To the sender only: `{ turnId, reason }`; reasons in the power-ups design reject table.        |
| `turn_result`             | Outcome `confirmed` or `timed_out`, new tombstone, points, hearts, players out, standings.     |
| `category_change`         | New category prompt and Class_List, sent when the selector moves on (recognition-and-confirm). |
| `match_end`               | Final standings, winner, reason, then `credited` after the result route returns.               |
| `error`                   | Code such as `room_full`, `not_host`, `settings_locked`, `public_rooms_full`.                  |

The `guess` relayed to watchers is one `{ label, confidence }`, not a list. Watchers mark it as in the Class_List, a Tombstone or off prompt on the client.

## Turn flow in the Room_DO

1. `turn_start`: pick the next living Holder with `nextHolder`, take the theme and Class_List from `nextCategory`, set the alarm at `fuseMs(settings, lap)`. When the category has fewer than `ROOM_CATEGORY_MIN_UNUSED` unused classes, `nextCategory` picks another theme from the pool with `pickNextTheme` and the Room_DO sends `category_change` first. When no theme in the pool qualifies, the match ends.
2. While undecided, judge each `submit` with `decideSubmit`. An accepted submit cancels the alarm, decides the turn with Outcome `confirmed`, adds the tombstone, computes points and passes the turn after `TURN_PAUSE_MS`. A rejected submit sends `submit_rejected` to the Holder and changes nothing else, so the Holder can keep drawing and submit again.
3. Fuse alarm with no accepted submit: lock the canvas at once and burn the turn with Outcome `timed_out`. There is no pick phase, no extra alarm and no auto-accept of the latest `guess`. A `submit` that arrives after the alarm is ignored.
4. A burnt turn removes one heart. `evaluateEnd` runs after every `turn_result` and every out. On the end, the Room_DO sends `match_end`, calls the result route and returns to the lobby phase.

Bonus: on an accepted submit the Room_DO reads the label's fixed tier with `tierOf(themeId, label)` and adds `TIER_ROOM_BONUS` of that tier to the 100 base points. It calls no route and no database.

Fuse display: the client draws the Fuse_Balloon from the `turn_start` fuse milliseconds and server sequence number, so a late joiner sees the right size from the snapshot. The balloon never decides a turn; the Room_DO alarm does (room-settings-and-rules Requirement 3).

## Public room list

The Lobby_DO holds at most `PUBLIC_ROOMS_MAX` cards and reservations (room-realtime-do Requirement 3). Each card is `{ code, name, hostHandle, playerCount, maxPlayers, poolSize, phase }`.

- When the Lobby_DO first lists a room, it gives the first name in `ROOM_NAMES` that no listed card uses. `ROOM_NAMES` holds at least 40 names and the cap is 20, so a free name always exists. The name stays until the card is removed, then returns to the pool.
- A host who switches a private room to public at the cap keeps a private room and gets `error` with `public_rooms_full` (room-settings-and-rules Requirement 2.8).

The client derives the Room_State and order, so the Lobby_DO stays a plain list:

```ts
type RoomState = "open" | "mid_match" | "full";
roomCardState(card): RoomState  // full if playerCount >= maxPlayers, else mid_match if phase is "playing", else open
sortRoomCards(cards): LobbyCard[]  // open, mid_match, full; then playerCount desc, name, code
```

`/rooms` and the home village both call `useRoomList()`, then `sortRoomCards`. Neither slices the list. A `full` card renders as a plain list item; `open` and `mid_match` cards are links to `/rooms/<CODE>`.

### `/rooms` layout

- Order on the page: the mode header, then "Create a room" and "Join by code", then "N of 20 public rooms in use" (20 is `PUBLIC_ROOMS_MAX`), then the list.
- Below 700 px the list is one column. Wider screens use a grid whose columns the builder picks, as long as every Room_Name shows in full.
- A Room_Name is at most 18 characters, so a card at 375 px shows it with no ellipsis. The card also shows the code, which friends can type into Join by code.
- States: loading (two placeholder cards in a `role="status"` region named "Loading rooms"), empty, error with "Try again", unavailable (no Worker URL) and listed.

## Power-up in a turn

```text
Holder picks power-up ──> RedeemDialog (name, cost, balance), sheet placement   fuse keeps running
   Redeem ──> powerups.use { powerUpId, context: { mode: "room", roomCode, turnId }, idempotencyKey }
           <── { proof }
   power_up { turnId, proof } ──> Room_DO (room-realtime-do Requirement 8)
         accepted ──> Fuse reset to fuseMs(settings, lap); power_up_applied to every connection
         rejected ──> power_up_rejected to the Holder; turn unchanged; the Room_DO calls the void route and power-ups refunds
```

- The reset keeps the turn id, lap, strokes and stroke sequence. Watchers keep the canvas. `power_up_applied.seq` lets a client drop a stale message.
- The snapshot carries `powerUpUsed` and the reset fuse, so a late joiner sees the refilled balloon and a reconnecting Holder sees "Used this turn".
- The Holder sees the effect view from the power-ups feature next to the canvas. Watchers see only the notice.
- On phones the dialog opens as a bottom sheet below the Fuse_Balloon, so the balloon stays in view.
- When `turn_result` arrives while the dialog is open, the client closes it and sends nothing.

## Persistence, disconnects, host

- SQLite storage holds settings, the Room_Name, players, hearts, points, tombstones, standings, the turn's `powerUpUsed` flag and the pending result. It is written at turn boundaries and when a power-up is accepted, so a restart never allows a second power-up in that turn (room-realtime-do). The drawing stays in memory.
- A closed socket starts a `RECONNECT_GRACE_MS` timer per player. A return inside it restores the player. After it the player is out. A second socket for one user id closes the older one.
- The host role is settings and start rights only. When the host leaves, `electHost` picks the earliest-joined remaining player and the Room_DO broadcasts the new host id and updates the Lobby_DO card. The running turn is untouched.
- After a DO restart mid-turn, the turn restarts with a full fuse and a blank canvas.
- The pending result is retried from an alarm with backoff for up to 24 hours (room-realtime-do Requirement 6).

## `rooms` router

```ts
rooms.create: input RoomSettings -> { code: RoomCode; settings: RoomSettings }
rooms.lookup: input { code: RoomCode } -> { code; hostId; visibility; settings }  // NOT_FOUND when absent
```

- `create` uses `.use(limits.roomCreate)`, `lookup` uses `limits.read`. No browser procedure records a match.
- `create` maps the init endpoint's `409 { code: "public_rooms_full" }` to tRPC `CONFLICT` with `data.appCode = "public_rooms_full"` and stores nothing. A `409 { code: "room_exists" }` retries with a new code.
- Result route: body `{ matchId, code, standings (Linked_Players only) }`, parsed with `parseJsonBody`, secret checked in constant time. In one transaction it locks the standing players' rows in id order, writes `match_results`, and for each Linked_Player calls `earnPlayPoints` with `room_answer` and `floor(points / ROOM_POINTS_RATE)`, then for the winner with `room_win` and `ROOM_WIN_BONUS`. `earnPlayPoints` applies `ROOM_POINTS_DAILY_MAX` (300) and `DAILY_POINTS_CAP`. `credited` is the sum it reports per player. It returns `matchResultResponseSchema`: `{ recorded, credited: { playerId, points }[] }`; a repeat match id returns `recorded: false` and `credited: []`.
- Standing handles come from the player's row on the server, `Player` when missing.

## Failure handling

| Failure                          | Behaviour                                                                |
| -------------------------------- | ------------------------------------------------------------------------ |
| Token missing or expired         | Worker answers 401; client refreshes the session once and retries once.  |
| Message fails schema or size cap | Dropped and counted; an oversize message closes that connection.         |
| Stroke gap on a client           | `sync_request`, at most one per 2 s, answered with a `snapshot`.         |
| Holder disconnects               | Fuse runs out under the normal rules; after the grace the Holder is out. |
| Result route fails               | Alarm retry with backoff, result kept in storage up to 24 hours.         |
| Protocol version differs         | Client shows the "update the page" screen.                               |
| No theme has enough unused class | `nextCategory` reports exhaustion and the match ends.                    |
| Public rooms at the cap          | `rooms.create` rejects with `public_rooms_full`; client offers private.  |
| Purchase_Proof rejected          | `power_up_rejected` to the Holder; turn and fuse unchanged.              |
| Purchase call fails              | Dialog shows the error and stays open; the fuse keeps running.           |

## What is left to the builder

- The look of every screen and toast wording.
- The profanity word list and the id generator for match and turn ids (`crypto.randomUUID()` is fine).
- Whether the client session is a class or closures, as long as the transport is injected.

## Correctness properties

Property-based tests in `packages/shared/contract` (Vitest and `fast-check`).

- **P1. No repeat answer.** For any sequence of answers applied through `decideSubmit` and `applyTurnResult`, Tombstones are pairwise distinct, every accepted label was in its turn's Class_List, and a Tombstone is never accepted. Validates: 7.1, 7.2, 14.6.
- **P2. Fuse schedule.** For any settings in range and lap at least 0, the fuse never exceeds `fuseSeconds`, is at least 6 s, and never rises with the lap. Validates: 5.2.
- **P3. Turn order.** `nextHolder` always returns a living player, visits every living player once per lap, and the lap rises exactly on the wrap. Validates: 5.4.
- **P4. Host election agrees.** Any permutation of the player list elects the member with the minimum `(joinedAt, userId)`. Validates: 10.2.
- **P5. End condition.** `evaluateEnd` reports an end exactly when at most one player holds hearts, `maxPoints` is reached or the pool is exhausted, with the winner of room-settings-and-rules Requirement 5. Validates: 8.1, 8.3.
- **P6. Grace.** A player is restored if the return is under `RECONNECT_GRACE_MS` after the leave and out otherwise, with hearts and points unchanged. Validates: 9.2, 9.3.
- **P7. Category selection.** `nextCategory` returns a theme from the pool with at least `ROOM_CATEGORY_MIN_UNUSED` unused classes and never a tombstoned class, or reports exhaustion when none qualifies. Validates: 14.6.
- **P8. Points.** An accepted answer awards 100 plus a bonus from `TIER_ROOM_BONUS` (0, 40, 80, 120, 160 or 200) that never falls as the tier rises. Validates: 7.3, 7.4.
- **P9. Room credit.** For any final standings, a Linked_Player's wanted credit is `floor(points / ROOM_POINTS_RATE)`, plus `ROOM_WIN_BONUS` for the winner. For any sequence of result calls for one player in one UTC day, credited room points total at most `ROOM_POINTS_DAILY_MAX`, and each call still stores its `match_results` row. Validates: 15.3, 15.5, 15.6.
- **P10. Hearts bounds.** Under any event sequence a player's hearts stay between 0 and `maxLives` (room-settings-and-rules Requirement 4).
- **P11. Unique names.** For any sequence of listings and removals at the Lobby_DO, the list holds at most `PUBLIC_ROOMS_MAX` cards and no two cards share a Room_Name. Validates: 3.1, 3.10.
- **P12. List order.** For any list of cards, `sortRoomCards` returns a permutation in which no card has a later state than the card after it, and the result does not depend on input order. Validates: 3.4, 3.8.

## Tests that are not property tests

Unit tests per module. Worker tests run the Room_DO with a fake clock and fake sockets: a 3-player match with a host leaving, a rejected submit followed by an accepted one, a fuse burn with no submit, and a result-route retry. Router tests in `server/router.db.test.ts` and the result route in `match-result.db.test.ts`. Spike S2 runs 8 clients for 5 minutes against `wrangler dev` (room-realtime-do Requirement 7). Playwright covers the room list layout at 0, 1, 6, 7, 12 and 20 rooms against the mock room server, the create-at-cap flow, and a Holder power-up with the fuse reset.
