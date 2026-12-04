# Implementation Plan: room-realtime-do

**Goal:** Run Ghost Rooms on one Cloudflare Worker with a Room Durable Object per room and one Lobby Durable Object, on a single shared Room_Machine that the mock room server also runs.

**Architecture:** `packages/shared/contract/match/room-machine.ts` holds every match rule as a pure `stepRoom`. `workers/` wraps it in `RoomDO` (sockets, SQLite, one alarm) and `LobbyDO` (cards and the 20-room cap). The app talks to the Worker with `WORKER_SECRET`; the Worker verifies Supabase tokens with `jose` and power-up proofs with the contract's `verifyProof` on Web Crypto.

**Tech Stack:** TypeScript strict, zod 4, Cloudflare Workers and Durable Objects (SQLite, hibernating WebSockets, alarms), `wrangler`, `@cloudflare/vitest-pool-workers`, `jose`, Vitest, `fast-check`, Bun.

**Spec:** `requirements.md` and `design.md` in this folder.

**Owner:** Zhong Yan (`@tanzhongyan`), decision A20. No ticket here is UI.

## Global Constraints

- Gates: `make verify` while working, `make check` before merging. `make verify` runs `make typecheck-workers` and `make test-workers` once task 3 lands.
- Files under `workers/` import only `@repo/shared/contract`, `jose` and Cloudflare types (R1.12). The fe-be-contract ast-grep rule enforces it.
- Message shapes, close codes and rate constants come from the contract. A shape change goes through a contract pull request first and bumps `PROTOCOL_VERSION` when old clients cannot parse it.
- No secret, token or full URL in any log line.
- New dependencies (`wrangler`, `@cloudflare/workers-types`, `@cloudflare/vitest-pool-workers`, `jose`) carry their rationale from design "Dependencies" in the pull request description.
- Commits: Conventional Commits, explicit paths, never `git add -A`.

## Task Dependency Graph

| Task | Needs                                                                     |
| ---- | ------------------------------------------------------------------------- |
| 1    | ghost-rooms tasks 1 to 5 (match functions), fe-be-contract tasks 4 and 19 |
| 2    | 1                                                                         |
| 3    | fe-be-contract task 8 (`workers` allowed in `scripts/repo-policy.json`)   |
| 4    | 3                                                                         |
| 5    | 3                                                                         |
| 6    | 1, 4, 5                                                                   |
| 7    | 6, power-ups backend B1 and B8, fe-be-contract task 19.2                  |
| 8    | 6, ghost-rooms task 10 (the app result route)                             |
| 9    | 6                                                                         |
| 10   | 6 to 9                                                                    |

## Tasks

- [x] 1. Room_Machine in the contract
  - Files: create `packages/shared/contract/match/room-machine.ts`, `room-machine.test.ts`, `room-machine.property.test.ts`; modify `packages/shared/contract/index.ts`, `index.test.ts`
  - Produces: `initialRoomState(code, settings, hostId)`, `stepRoom(state, input, random)`, the `RoomInput`, `RoomEffect` and `TimerKind` types of design "Room_Machine"; joins, ready, settings, start, turns, `submit` and `submit_rejected`, fuse and pause deadlines, grace, host handover, `category_change`, chat filter, `match_end`, lobby card effects, the private-to-public cap error, the Room_Name from the Lobby reservation and `name: null` for a private room, proof acceptance rules with the reject reasons of design "Purchase_Proof check"; on an accepted proof, the fuse reset to the Lap's full length with the turn id, canvas, Hearts, points, Tombstones, Lap and order kept; a property that at most one power-up per turn is accepted and the fuse never exceeds the turn's full length; close and kick; no confidence check on `submit`
  - Proof: `bun run test:unit packages/shared/contract/match`
  - _Requirements: 1.4 to 1.9, 1.11, 1.13 to 1.17, 3.5, 3.6, 3.7, 3.11, 8.4 to 8.9, 9.2, 9.3; room-settings-and-rules 8.1 to 8.7, 8.9_

- [x] 2. Mock room server runs the Room_Machine
  - Files: modify `src/features/ghost-rooms/testing/mock-room.ts`, `mock-room.test.ts`, `scripts/mock-room-server.ts`, `scripts/mock-room-server.test.ts`; delete every rule body in `mock-room.ts` that `stepRoom` now owns, keeping timers, sockets and bots
  - Order: runs after recognition-and-confirm task 7, which removes the confidence check from `mock-room.ts`; rebase on it rather than redo it
  - Produces: the mock answers the same messages, errors and close codes as the Worker (R5.5); `mock-room.ts` imports no rule constant such as `TURN_PAUSE_MS` directly
  - Proof: `bun run test:unit src/features/ghost-rooms/testing scripts/mock-room-server.test.ts`
  - _Requirements: 1.11, 5.5_

- [x] 3. Workers package and local run
  - Files: create `workers/package.json`, `workers/wrangler.jsonc`, `workers/tsconfig.json`, `workers/vitest.config.ts`, `workers/.dev.vars.example`, `workers/src/index.ts` (health route only), `workers/src/index.test.ts`; modify root `package.json` (`workspaces`), `bun.lock`, `.gitignore` (`workers/.dev.vars`, `workers/.wrangler/`), `Makefile` (`workers-dev`, `typecheck-workers`, `test-workers`, both added to `verify` and `check`), `knip` config in `package.json`
  - Produces: `make workers-dev` runs `wrangler dev` on port 8787 with `ROOM` and `LOBBY` bound; `GET /health` answers `{ ok: true }`
  - Proof: `make test-workers`
  - _Requirements: 7.2, 7.3, 7.6_

- [x] 4. Token verification and upgrade routing
  - Files: create `workers/src/auth.ts`, `workers/src/auth.test.ts`, `workers/src/secret.ts`, `workers/src/secret.test.ts`; modify `workers/src/index.ts`, `workers/src/index.test.ts`
  - Produces: `verifyAccessToken` (JWKS first, shared secret only when bound), `hasWorkerSecret` (constant time); upgrades at `/rooms/<CODE>` and `/lobby` with 401 and 404 answers; logs without the query string
  - Proof: `make test-workers` (missing, malformed, expired, wrong-issuer and forged tokens get 401 and open no socket; an unknown code gets 404)
  - _Requirements: 1.1, 2.1 to 2.5, 2.7_

- [x] 5. Lobby_DO and the 20-room cap
  - Files: create `workers/src/lobby-do.ts`, `workers/src/lobby-do.test.ts`; modify `workers/src/index.ts`, `workers/wrangler.jsonc`
  - Produces: `LobbyDO` with `reserve` (returns the Room_Name or `false`), `upsert`, `remove` over Durable Object RPC, viewer fan-out, `PUBLIC_ROOMS_MAX` counted over cards and reservations, names unique among cards and reservations, `GET /lobby/cards` behind the Worker_Secret
  - Proof: `make test-workers` (the 21st reservation is refused; 20 reservations hold 20 distinct names; a removed card frees a slot and its name; a viewer gets the cards, then each change)
  - _Requirements: 3.1, 3.2, 3.8 to 3.10, 9.1_

- [x] 6. Room_DO on the Room_Machine
  - Files: create `workers/src/room-do.ts`, `workers/src/room-storage.ts`, `workers/src/room-do.test.ts`; modify `workers/src/index.ts`, `workers/wrangler.jsonc` (SQLite migration `v1`)
  - Produces: `RoomDO` that parses every frame with `parseMessage` and the size caps, closes at 30 messages a second, runs `stepRoom`, applies effects, keeps attachments across hibernation, writes state at turn boundaries, keeps one alarm at the earliest deadline, restarts a turn after an eviction, replaces an older socket of the same user; `POST /rooms/<CODE>/init` with the cap reservation and 409 answers
  - Proof: `make test-workers` (a 3-player match with the host leaving, a rejected then accepted submit, a fuse burn, a grace expiry, an eviction mid-turn, a 31st message in one second, a frame one byte over its cap)
  - _Requirements: 1.2 to 1.9, 1.13 to 1.17, 2.6, 2.8 to 2.12, 3.3, 3.5 to 3.7_

- [x] 7. Purchase_Proof verification in the Room_DO
  - Files: create `workers/src/proof.ts`, `workers/src/proof.test.ts`; modify `workers/src/room-do.ts`, `workers/src/room-do.test.ts`
  - Consumes: `verifyProof`, `POWERUP_PROOF_MAX_CHARS` and the `fixtures/purchase-proof.ts` vector from the contract (power-ups backend B1)
  - Produces: `proofKey(env)` on Web Crypto; the `power_up` message path, `power_up_applied` to all and `power_up_rejected` to the sender only; a `pending_void` row and the retried `POST /api/internal/powerups/void` with `{ nonce, reason }` for each reject reason marked "yes" in the design table
  - Proof: `make test-workers` (the fixture vector verifies; each row of the design check table gives its reason and its void call or none; the second use of one nonce is `replayed` with no void call; a void that gets a 500 then a 200 is sent twice; the fuse deadline and alarm reset to the full turn length; the fuse keeps running while no proof has arrived; a proof after the fuse burns is `wrong_turn` with a void call)
  - _Requirements: 8.1 to 8.12; room-settings-and-rules 8.1 to 8.4, 8.7_

- [x] 8. Match result delivery and no browser recordMatch
  - Files: create `workers/src/result-client.ts`, `workers/src/result-client.test.ts`; modify `workers/src/room-do.ts`; modify `src/features/ghost-rooms/server/router.ts` and `router.db.test.ts` to delete `rooms.recordMatch`
  - Produces: the post to `MATCH_RESULT_PATH` with `WORKER_SECRET_HEADER`, retries from 2 s doubling to 10 minutes, drop after 24 hours or on a 4xx other than 429; `appRouter` has no `rooms.recordMatch`
  - Proof: `make test-workers` (a 500 then a 200 sends twice and clears the row; a 400 sends once and drops it)
  - _Requirements: 6.1, 6.3, 6.4, 6.6_

- [x] 9. Admin room endpoints
  - Files: modify `workers/src/index.ts`, `workers/src/room-do.ts`, `workers/src/index.test.ts`, `workers/src/room-do.test.ts`
  - Consumes: `roomKickBodySchema` and `adminRoomViewSchema` from the contract
  - Produces: `GET /rooms/<CODE>/view`, `POST /rooms/<CODE>/close` and `POST /rooms/<CODE>/kick` behind the Worker_Secret, with close codes `room_closed` (4010) and `kicked` (4003); a kicked user id is refused on rejoin
  - Proof: `make test-workers` (a view of a live room parses with `adminRoomViewSchema`; an unknown code gets 404 on all three; a missing secret gets 401)
  - _Requirements: 9.1 to 9.4_

- [ ] 10. Spike S2 load run (open: the local run passed; the preview Worker run is an owner step)
  - Files: create `workers/scripts/load.ts`; modify `ARCHITECTURE.md` (spike result next to the cost table)
  - Produces: an 8-client, 5-minute run against `make workers-dev` and the preview Worker, printing median and p95 relay latency and incoming message count
  - Proof: `bun workers/scripts/load.ts --url ws://127.0.0.1:8787 --minutes 5` exits 0 only when the median is under 150 ms
  - Local half done: the `wrangler dev` run passed (median 1.3 ms, numbers in `ARCHITECTURE.md`). The preview Worker run waits for the wave 4 deploy.
  - _Requirements: 4.5, 7.4, 7.5_
