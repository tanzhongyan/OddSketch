# Design: ghost-rooms

Read `requirements.md` first. Requirement numbers (R1.2) refer to it. Rate constants, the Worker and the Durable Objects are specified in [room-realtime-do](../room-realtime-do/requirements.md). Settings and hearts are in [room-settings-and-rules](../room-settings-and-rules/requirements.md). Recognition and the fixed prompt data are in [recognition-and-confirm](../recognition-and-confirm/requirements.md). The message schemas live in `packages/shared/contract` ([fe-be-contract](../fe-be-contract/requirements.md)).

## Approaches

| Approach                                                                                                                                                     | Trades off                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Cloudflare Worker and one Room Durable Object per room (chosen).** The Room_DO owns turn order, the fuse alarm, hearts, tombstones, standings and host. | One server clock, hibernating WebSockets, cost follows active rooms (`docs/product/tech-stack.md`). Adds a `workers/` deploy. The DO cannot read Postgres, so it receives its inputs at init. |
| B. Host browser as authority over a pub/sub service.                                                                                                         | No server clock, a modified host can cheat, and a host leaving needs a hand-off. Rejected.                                                                                                    |
| C. Database rows per turn with clients subscribed.                                                                                                           | Too slow and chatty for strokes and a 15-second fuse. Rejected.                                                                                                                               |

## Module layout

| Path                                               | Owner    | Responsibility                                                                                                                                                              |
| -------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared/contract/room-settings.ts`        | Both     | `roomSettingsSchema`, ranges, defaults, `SETTING_LIMITS`.                                                                                                                   |
| `packages/shared/contract/room-messages.ts`        | Both     | Client and server message unions, size caps, `PROTOCOL_VERSION`, `parseMessage`.                                                                                            |
| `packages/shared/contract/rates.ts`                | Both     | `STROKE_BATCH_MS`, `GUESS_BROADCAST_MS`, `INFERENCE_INTERVAL_MS`, `CONFIRM_CONFIDENCE_MIN`, `CHAT_MIN_INTERVAL_MS`, `RECONNECT_GRACE_MS`, `TURN_PAUSE_MS`.                  |
| `packages/shared/contract/match/fuse.ts`           | Backend  | `fuseMs(settings, lap)`.                                                                                                                                                    |
| `packages/shared/contract/match/turn-order.ts`     | Backend  | `nextHolder(order, living, currentId)` with lap wrap.                                                                                                                       |
| `packages/shared/contract/match/category.ts`       | Backend  | `nextCategory(state, pool, random)`: the turn's theme and Class_List from `unusedClasses` and `pickNextTheme` over the prompt data (recognition-and-confirm Requirement 4). |
| `packages/shared/contract/match/answer.ts`         | Backend  | `decideSubmit(state, submit)`: class list, tombstone, confidence and turn checks; returns `accepted` or a rejection with the reason `off_theme`.                            |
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
| `src/features/ghost-rooms/hooks/`, `components/`   | Frontend | Hooks and screens.                                                                                                                                                          |

`workers/` imports only from `packages/shared/contract`, never from `src/`. The match modules import no React, DOM, Cloudflare or Node API, so the Room_DO and Vitest run the same code. Imported, not defined here: canvas-engine for the stroke payload, receiver and `strokesToImageData`; the contract prompt data module (themes, Class_Lists, tiers, `tierOf`, `unusedClasses`, `pickNextTheme`); `~/features/points` for `earnPoints` and `pointsEarnedOn`.

## Room lifecycle and init

1. The browser calls `rooms.create`. The router validates the settings and picks a code.
2. The router calls the Worker init endpoint with the Worker_Secret and `{ code, hostId, settings }`. No class data travels. A code already in use returns `409` and the router retries.
3. The Room_DO stores the init data. It never reads Postgres. It imports the prompt data module from the Contract_Package and reads themes, Class_Lists and tiers from it.
4. The browser opens `wss://<worker>/rooms/<CODE>?token=<access token>`. The Worker verifies the token and forwards the socket to the Room_DO.

## Protocol

The Contract_Package defines two Zod unions keyed on `type`. Every message passes `parseMessage` on the receiving side. The sender identity comes from the verified token, never from the body.

| Client to server | Sender | Rate                       | Notes                                                                                                   |
| ---------------- | ------ | -------------------------- | ------------------------------------------------------------------------------------------------------- |
| `ready`          | player | on change                  | Lobby only.                                                                                             |
| `settings`       | host   | on change                  | Lobby only.                                                                                             |
| `start`          | host   | once                       | Needs 2 players and all non-hosts ready.                                                                |
| `stroke`         | Holder | every `STROKE_BATCH_MS`    | canvas-engine payload untouched.                                                                        |
| `guess`          | Holder | every `GUESS_BROADCAST_MS` | `{ turnId, label, confidence }` or `{ turnId, cleared: true }`. Top-1 only.                             |
| `submit`         | Holder | on tap, until accepted     | `{ turnId, label, confidence }`. The label is never null. A rejected submit may be followed by another. |
| `chat`           | anyone | `CHAT_MIN_INTERVAL_MS`     | Not stored.                                                                                             |
| `sync_request`   | anyone | on gap, once per 2 s       |                                                                                                         |

| Server to client          | Notes                                                                                          |
| ------------------------- | ---------------------------------------------------------------------------------------------- |
| `hello`                   | `PROTOCOL_VERSION`, player id, host id.                                                        |
| `snapshot`                | Settings, phase, players, tombstones, turn, remaining fuse ms, strokes, next stroke sequence.  |
| `presence`                | Players, hearts, ready flags, host id.                                                         |
| `settings`                | Validated settings broadcast.                                                                  |
| `turn_start`              | Turn id, Holder, category prompt, Class_List, lap, fuse ms, server sequence number.            |
| `stroke`, `guess`, `chat` | Relayed unchanged to the other connections.                                                    |
| `submit_rejected`         | To the Holder only: `{ turnId, reason: "off_theme" }`. The fuse keeps running.                 |
| `turn_result`             | Outcome `confirmed` or `timed_out`, new tombstone, points, hearts, players out, standings.     |
| `category_change`         | New category prompt and Class_List, sent when the selector moves on (recognition-and-confirm). |
| `match_end`               | Final standings, winner, reason, then `credited` after the result route returns.               |
| `error`                   | Code such as `room_full`, `not_host`, `settings_locked`.                                       |

The `guess` relayed to watchers is one `{ label, confidence }`, not a list. Watchers mark it as in the Class_List, a Tombstone or off prompt on the client.

## Turn flow in the Room_DO

1. `turn_start`: pick the next living Holder with `nextHolder`, take the theme and Class_List from `nextCategory`, set the alarm at `fuseMs(settings, lap)`. When the category has fewer than `ROOM_CATEGORY_MIN_UNUSED` unused classes, `nextCategory` picks another theme from the pool with `pickNextTheme` and the Room_DO sends `category_change` first. When no theme in the pool qualifies, the match ends.
2. While undecided, judge each `submit` with `decideSubmit`. An accepted submit cancels the alarm, decides the turn with Outcome `confirmed`, adds the tombstone, computes points and passes the turn after `TURN_PAUSE_MS`. A rejected submit sends `submit_rejected` to the Holder and changes nothing else, so the Holder can keep drawing and submit again.
3. Fuse alarm with no accepted submit: lock the canvas at once and burn the turn with Outcome `timed_out`. There is no pick phase, no extra alarm and no auto-accept of the latest `guess`. A `submit` that arrives after the alarm is ignored.
4. A burnt turn removes one heart. `evaluateEnd` runs after every `turn_result` and every out. On the end, the Room_DO sends `match_end`, calls the result route and returns to the lobby phase.

Bonus: on an accepted submit the Room_DO reads the label's fixed tier with `tierOf(themeId, label)` and adds `TIER_ROOM_BONUS` of that tier to the 100 base points. It calls no route and no database.

Fuse display: the client draws the Fuse_Balloon from the `turn_start` fuse milliseconds and server sequence number, so a late joiner sees the right size from the snapshot. The balloon never decides a turn; the Room_DO alarm does (room-settings-and-rules Requirement 3).

## Persistence, disconnects, host

- SQLite storage holds settings, players, hearts, points, tombstones, standings and the pending result. It is written at turn boundaries. The drawing stays in memory.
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
- Result route: body `{ matchId, code, standings (Linked_Players only) }`, parsed with `parseJsonBody`, secret checked in constant time. In one transaction it locks the standing players' rows in id order, reads `pointsEarnedOn(tx, playerId, ["room_answer", "room_win"], utcDate)`, credits `min(wanted, 3000 - earned)` with `earnPoints`, writes `match_results`. It returns `{ recorded, credited }`; a repeat match id returns `recorded: false` and `credited: {}`.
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
- **P9. Daily cap.** For any sequence of result calls for one player in one UTC day, credited room points total at most 3000 and each call still stores its `match_results` row. Validates: 15.5, 15.6.
- **P10. Hearts bounds.** Under any event sequence a player's hearts stay between 0 and `maxLives` (room-settings-and-rules Requirement 4).

## Tests that are not property tests

Unit tests per module. Worker tests run the Room_DO with a fake clock and fake sockets: a 3-player match with a host leaving, a rejected submit followed by an accepted one, a fuse burn with no submit, and a result-route retry. Router tests in `server/router.db.test.ts` and the result route in `match-result.db.test.ts`. Spike S2 runs 8 clients for 5 minutes against `wrangler dev` (room-realtime-do Requirement 7). Playwright for two browsers is postponed.
