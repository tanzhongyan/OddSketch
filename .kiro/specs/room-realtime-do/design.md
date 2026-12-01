# Design: room-realtime-do

Read `requirements.md` first; numbers such as R2.6 cite it. Message names and shapes live in the [fe-be-contract design](../fe-be-contract/design.md). Match rules live in the [ghost-rooms design](../ghost-rooms/design.md). This file places the Worker, the two Durable Objects and the shared Room_Machine, and fixes how they talk.

## Approaches

| Approach                                                                                            | Trade-off                                                                                                                                    |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Pure Room_Machine in the contract; the Room_DO and the mock server are thin shells (chosen).** | One copy of the rules. The machine is unit-tested in node with no Cloudflare runtime. The shells only run effects: send, close, timers, I/O. |
| B. Rules inside the Room_DO class; the mock server keeps its own copy.                              | Today's state. Two copies drift, and frontend tests pass against rules the Worker does not run.                                              |
| C. The mock server runs the real Worker through Miniflare.                                          | One copy, but every frontend test needs workerd, and the e2e start-up slows. The mock exists to avoid that.                                  |

## Package layout

`workers/` is a Bun workspace package. The root `package.json` gains `"workspaces": ["workers"]`; `packages/shared` stays a path alias.

| File                                             | Role                                                                                                            |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `workers/package.json`                           | Package `@repo/workers`, scripts `dev`, `deploy`, `test`, `typecheck`                                           |
| `workers/wrangler.jsonc`                         | Name `oddsketch-rooms`, bindings `ROOM` and `LOBBY`, SQLite migration tag `v1`, `env.preview`, `env.production` |
| `workers/tsconfig.json`                          | Strict, `@cloudflare/workers-types`, path `@repo/shared/*` to `../packages/shared/*`                            |
| `workers/vitest.config.ts`                       | `@cloudflare/vitest-pool-workers` with `wrangler.jsonc`                                                         |
| `workers/.dev.vars.example`                      | Every binding name with a local value or a placeholder; `.dev.vars` is git-ignored                              |
| `workers/src/index.ts`                           | Router: upgrades, init, admin endpoints, health                                                                 |
| `workers/src/auth.ts`                            | `verifyAccessToken(token, env)` with `jose`, JWKS cached per isolate                                            |
| `workers/src/secret.ts`                          | `hasWorkerSecret(request, env)`, constant-time compare                                                          |
| `workers/src/proof.ts`                           | `proofKey(env)`: the Web Crypto HMAC key that the contract's `verifyProof` takes                                |
| `workers/src/room-do.ts`                         | `RoomDO`: runs the Room_Machine, maps effects to sockets, alarm and storage                                     |
| `workers/src/room-storage.ts`                    | SQLite schema and reads and writes of the state at turn boundaries                                              |
| `workers/src/lobby-do.ts`                        | `LobbyDO`: cards, reservations, viewers, the cap                                                                |
| `workers/src/result-client.ts`                   | Posts the match result and power-up voids, schedules retries                                                    |
| `workers/scripts/load.ts`                        | Spike S2 load run                                                                                               |
| `packages/shared/contract/match/room-machine.ts` | `initialRoomState`, `stepRoom`, `RoomInput`, `RoomEffect`                                                       |

The Mock_Room_Server (`scripts/mock-room-server.ts`) and `src/features/ghost-rooms/testing/mock-room.ts` keep only the shell: in-memory timers, Bun sockets and the bots. Every rule they held moves to `stepRoom`.

## Room_Machine

```ts
type RoomInput =
  | { kind: "join"; conn: ConnId; user: { id: UserId; handle: string; linked: boolean }; now: number }
  | { kind: "leave"; conn: ConnId; now: number }
  | { kind: "message"; conn: ConnId; message: ClientMessage; now: number }
  | { kind: "proof"; conn: ConnId; proof: VerifiedProof | ProofFailure; now: number }
  | { kind: "deadline"; timer: TimerKind; now: number }
  | { kind: "admin"; action: "close" } | { kind: "admin"; action: "kick"; userId: UserId; now: number };

type RoomEffect =
  | { kind: "send"; conn: ConnId; message: ServerMessage }
  | { kind: "broadcast"; message: ServerMessage; except?: ConnId }
  | { kind: "close"; conn: ConnId; code: CloseCode }
  | { kind: "timer"; timer: TimerKind; at: number | null }
  | { kind: "lobby"; card: LobbyCard | null }
  | { kind: "result"; body: MatchResultBody }
  | { kind: "persist" };

stepRoom(state: RoomState, input: RoomInput, random: () => number): { state: RoomState; effects: RoomEffect[] }
```

- `TimerKind` is `fuse`, `pause`, `grace:<userId>`, `empty` and `lobby`. Result retries live in the shell, since they are I/O.
- `stepRoom` calls the ghost-rooms functions (`fuseMs`, `nextHolder`, `decideSubmit`, `applyTurnResult`, `nextCategory`, `rankStandings`, `evaluateEnd`, `electHost`, `filterText`) and adds no rule of its own beyond sequencing.
- The shell runs `verifyProof`, because WebCrypto is async and the machine stays sync. The machine gets the verified claims and checks player, room, turn, Holder, mode, the one-per-turn limit and the nonce (R8.4 to R8.6).
- `persist` is emitted at every turn boundary (R1.3). The shell writes the state rows; the drawing ops stay in memory.

## Worker routes

| Method and path             | Guard              | Answer                                                                                         |
| --------------------------- | ------------------ | ---------------------------------------------------------------------------------------------- |
| `GET /rooms/<CODE>` upgrade | `?token=` verified | 101 to the Room_DO; 401 bad token; 404 room not initialised                                    |
| `GET /lobby` upgrade        | `?token=` verified | 101 to the Lobby_DO; 401 bad token                                                             |
| `POST /rooms/<CODE>/init`   | Worker_Secret      | 201 `{ code }`; 409 `{ code: "room_exists" }` or `{ code: "public_rooms_full" }`; 400 bad body |
| `POST /rooms/<CODE>/close`  | Worker_Secret      | 204; 404 unknown room                                                                          |
| `POST /rooms/<CODE>/kick`   | Worker_Secret      | 204; 404 unknown room or player                                                                |
| `GET /rooms/<CODE>/view`    | Worker_Secret      | 200 `adminRoomViewSchema`; 404 unknown room                                                    |
| `GET /lobby/cards`          | Worker_Secret      | 200 `{ cards: LobbyCard[] }`                                                                   |
| `GET /health`               | none               | 200 `{ ok: true }`, no state read                                                              |

Init, kick and view shapes are Zod schemas in `packages/shared/contract/api/rooms.ts` (`roomInitBodySchema`, `roomKickBodySchema`, `adminRoomViewSchema`), so the app and the Worker share them. The view holds host, settings, phase, Room_Name and each player's handle, hearts and linked state (R9.4).

## Token verification

- `jose` `createRemoteJWKSet(new URL("/auth/v1/.well-known/jwks.json", SUPABASE_URL))` and `jwtVerify` with `issuer` `<SUPABASE_URL>/auth/v1` and `audience` `authenticated`.
- When the `SUPABASE_JWT_SECRET` binding is set and the token header is HS256, the Worker verifies with that secret instead (R2.2). Production sets only the JWKS path.
- `exp` is checked only at upgrade (fe-be-contract design, "WebSocket token acceptance").

## Purchase_Proof check

power-ups owns the format: `body.mac`, where `body` is base64url JSON of `{ sub, room, turn, pu, iat, exp, nonce }` and `mac` is HMAC-SHA256 under `POWERUP_PROOF_SECRET` (power-ups design, "Purchase_Proof"). The contract exports `verifyProof(token, { key, now })`; the Worker only builds the key. The contract fixture `fixtures/purchase-proof.ts` holds one secret, one claims object and its token. The app signer test and the Worker verifier test both assert that fixture, so the two sides cannot drift.

| Check, in order                              | Who          | Reason on failure | Void call |
| -------------------------------------------- | ------------ | ----------------- | --------- |
| Length at most `POWERUP_PROOF_MAX_CHARS`     | verifyProof  | `malformed`       | no        |
| Two parts, claims parse                      | verifyProof  | `malformed`       | no        |
| Signature with `POWERUP_PROOF_SECRET`        | verifyProof  | `bad_signature`   | no        |
| `iat` not ahead of now by more than the skew | verifyProof  | `malformed`       | no        |
| `exp - iat` is `POWERUP_PROOF_TTL_MS`        | verifyProof  | `malformed`       | no        |
| `exp` after now                              | verifyProof  | `expired`         | yes       |
| `sub` is the sender                          | Room_Machine | `wrong_player`    | yes       |
| `room` is this room                          | Room_Machine | `wrong_room`      | yes       |
| `turn` is the current undecided turn         | Room_Machine | `wrong_turn`      | yes       |
| Sender is the Holder                         | Room_Machine | `not_holder`      | yes       |
| `pu` allowed in rooms                        | Room_Machine | `not_allowed`     | yes       |
| No power-up yet this turn                    | Room_Machine | `power_up_limit`  | yes       |
| Nonce not stored                             | Room_Machine | `replayed`        | no        |

Accepted nonces sit in the `nonces` table with their `exp` and are purged on each turn boundary. A rejection with a void call adds a `pending_void` row; `result-client.ts` posts `{ nonce, reason }` to `${APP_URL}/api/internal/powerups/void` with the Worker_Secret and retries it like a match result (R8.10, R8.11).

## Room_DO storage

SQLite tables, written by `room-storage.ts`: `meta` (code, settings, host id, phase, match id, next seq, visibility), `players` (id, handle, linked, hearts, points, answers, joined at, out, kicked), `tombstones`, `turn` (turn id, holder, theme, lap, fuse deadline, power-up used), `timers` (kind, at), `pending_result` (body, attempts, next try, first try), `pending_void` (nonce, reason, attempts, next try, first try), `nonces` (nonce, exp). The alarm is set to the earliest of `timers.at`, `pending_result.next_try` and `pending_void.next_try` after every input (R1.17).

## Lobby_DO

- State: `cards` (code to card) and `reservations` (code to expiry, 30 s). `reserve(code)` counts both against `PUBLIC_ROOMS_MAX` and returns `false` when full (R3.2, R3.3).
- A Room_DO calls `lobby.upsert(card)` and `lobby.remove(code)` over Durable Object RPC. No HTTP path writes cards (R3.9).
- Viewers get `lobby_cards` on connect, then `lobby_card` and `lobby_remove` (R3.8).
- `reserve(code)` also picks the Room_Name: the first name in a seeded shuffle of `ROOM_NAMES` that no card or reservation holds. The name returns to the pool when the card is removed (R3.10).

## Result delivery

`result-client.ts` posts to `${APP_URL}${MATCH_RESULT_PATH}`. Retry delays double from 2 s to a 10-minute ceiling. A 2xx clears `pending_result`. A 4xx other than 429 drops it and logs the status. After 24 hours from the first try the row is dropped and logged (R6.3, R6.4).

## Bindings

| Binding                | Kind           | Local (`.dev.vars`)                       | Preview and production        |
| ---------------------- | -------------- | ----------------------------------------- | ----------------------------- |
| `ROOM`, `LOBBY`        | Durable Object | from `wrangler.jsonc`                     | from `wrangler.jsonc`         |
| `SUPABASE_URL`         | var            | `http://127.0.0.1:54321`                  | hosted project URL            |
| `SUPABASE_JWT_SECRET`  | secret         | local JWT secret from `supabase status`   | unset                         |
| `APP_URL`              | var            | `http://localhost:3000`                   | preview or production app URL |
| `WORKER_SECRET`        | secret         | any 32-byte random value, same as the app | `wrangler secret put`         |
| `POWERUP_PROOF_SECRET` | secret         | any 32-byte random value, same as the app | `wrangler secret put`         |

The full matrix with the app side is platform design "Environments".

## Dependencies

Each rationale also goes in the pull request description (ADR 0003).

| Package                           | Kind       | Why                                                                                         |
| --------------------------------- | ---------- | ------------------------------------------------------------------------------------------- |
| `wrangler`                        | dev        | Cloudflare's own CLI for `wrangler dev`, secrets and deploy; no alternative                 |
| `@cloudflare/workers-types`       | dev        | Types for Durable Objects, hibernation and alarms                                           |
| `@cloudflare/vitest-pool-workers` | dev        | Runs Worker tests inside workerd with real Durable Object storage and alarms                |
| `jose`                            | dependency | Audited JWT and JWKS verification on WebCrypto; hand-written JWT checks are a security risk |

## Testing

- Room_Machine: node unit tests in the contract, with a fake random source and explicit `now`. Property: for any input sequence, hearts stay in `0..maxLives` and at most one power-up is applied per turn.
- Worker: `bun --cwd workers run test` runs in workerd. Cases: 401 for missing, expired and forged tokens with no socket opened; 401 on a missing secret; 409 at the cap; the full Purchase_Proof table above; a result retry after a 500; close and kick.
- The `make verify` gate runs `make test-workers` and `make typecheck-workers` (R7.6).
- Spike S2: `workers/scripts/load.ts` signs 8 anonymous users into local Supabase, opens 8 sockets, makes one client draw at `STROKE_BATCH_MS` for 5 minutes, and prints the median and p95 relay latency and the incoming message count. All clients share one process clock, so latency is a local subtraction.
