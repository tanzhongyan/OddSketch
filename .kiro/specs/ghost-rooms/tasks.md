# Implementation Plan: Ghost Rooms (backend)

**Goal:** Build everything in Ghost Rooms that is not a React component: the pure match logic in the Contract_Package, the Cloudflare Worker and the Room and Lobby Durable Objects, the `rooms` router and the server-only result route.

**Architecture:** One Room_DO per room is the only authority for turn order, the fuse alarm, hearts, tombstones and standings. The Room_DO calls pure functions from `packages/shared/contract`. `workers/` imports only from that package, never from `src/`. `rooms.create` sends a class-pool snapshot (statuses and weights) to the Room_DO at init, and the Room_DO selects classes from it and never reads Postgres.

**Tech Stack:** TypeScript strict, zod 4, tRPC 11, Drizzle, Cloudflare Workers and Durable Objects (SQLite storage, hibernating WebSockets), Vitest, `fast-check`.

**Spec:** `.kiro/specs/ghost-rooms/requirements.md` and `design.md`. Related: `room-realtime-do`, `room-settings-and-rules`, `recognition-and-confirm`, `fe-be-contract`.

**Split:** this file is the backend plan (Weishen, `@weishenl`). The frontend plan is `tasks-frontend.md` (Zhong Yan, `@tanzhongyan`). Kiro's task runner reads the name `tasks.md`.

## Global Constraints

- Gates: `make verify` while working, `make check` before merging. Unit tests are `*.test.ts`, database tests `*.db.test.ts`. `make verify` also typechecks and tests `workers/`.
- Pure match modules in `packages/shared/contract/match/` import no React, DOM, Cloudflare or Node API and hold no clock. Time comes in as a parameter.
- Messages: names, shapes and size caps come from `packages/shared/contract/room-messages.ts`. A shape change bumps `PROTOCOL_VERSION`. The Room_DO drops and counts any message that fails its schema.
- Rates come only from the Rate_Constants of room-realtime-do Requirement 4. No second copy.
- Numbers: answer 100 points plus rarity bonus `round(200 * (1 - share))`, null share gives 0; an answer counts at confidence at least `CONFIRM_CONFIDENCE_MIN` (0.10); pause between turns 3000 ms; grace 20000 ms; win bonus 250; daily room-points cap 3000 per UTC day; chat 140 characters; room card update at most every 2 s; snapshot request at most every 2 s.
- Standings order: points descending, answers descending, earliest join time, user id.
- Rate limits come only from `limits.roomCreate`, `limits.read` and `limits.write`. This feature never builds its own limiter.
- The Worker reads the Supabase verification key and the Worker_Secret only from bindings and never logs tokens.
- Dependency rationale goes in the pull request description and ADR 0003.
- Commits: Conventional Commits, explicit paths, never `git add -A`.

## Review Focus

- A late, forged or repeated `answer` (turn decided, tombstoned label, wrong holder, old turn id, label outside the Class_List) changes nothing (tasks 4, 8).
- An empty or unreadable class-pool snapshot falls back to `FALLBACK_CLASSES` and never throws (task 3).
- Everyone leaves or the last grace expires: the match ends `nobody_left`, the result route is not called, and no alarm keeps running (task 8).
- The host leaves mid-turn or during the pause: the turn, fuse and canvas are untouched (task 8).
- Payloads that are `null`, arrays, strings, carry extra fields, or sit exactly at the size cap and one byte over (task 1).

## Tasks

- [ ] 1. Settings and message schemas
  - Files: create `packages/shared/contract/room-settings.ts`, `room-messages.ts`, `rates.ts` and tests next to them
  - Produces: `roomSettingsSchema` (fields of room-settings-and-rules Requirement 1, defaults on every field), `SETTING_LIMITS`, the client and server message unions of design.md, `PROTOCOL_VERSION`, per-type size caps, `parseMessage` (never throws), the Rate_Constants with cost-reason comments
  - Step 1: write failing tests for range edges, `parse({})`, JSON round-trip, `guess` as one `{label, confidence}` and not a list, cap boundary bytes
  - Step 2: implement; run `make verify`
  - Step 3: commit `feat(contract): add room settings and message schemas`
  - _Requirements: 1.2, 13.1, 13.2, 16.1_

- [ ] 2. Fuse, turn order, rarity bonus, hearts
  - Files: create `match/fuse.ts`, `match/turn-order.ts`, `match/rarity-bonus.ts`, `match/hearts.ts` and tests under `packages/shared/contract/`
  - Produces: `fuseMs`, `nextHolder`, `rarityBonus`, `applyTurnResult` (points, hearts, heals up to `maxLives`, outs)
  - Step 1: write failing tests and the property tests P2, P3, P8, P10
  - Step 2: implement; run `make verify`
  - Step 3: commit `feat(contract): add fuse, turn order, bonus and hearts logic`
  - _Requirements: 5.2, 5.4, 7.3, 7.4, 7.7_

- [ ] 3. Class selector over a pool snapshot
  - Files: create `match/class-selector.ts` and test
  - Consumes: `class-pool` constants and `FALLBACK_CLASSES` from recognition-and-confirm Requirement 4
  - Produces: `selectClass(snapshot, state, random)` and `selectCategory(snapshot, state, random)`: weights from status, never a class already used in the match, a new category when fewer than `ROOM_CATEGORY_MIN_UNUSED` unused classes remain, fallback pool when a category has fewer than 8 selectable classes or the snapshot is empty
  - Step 1: write failing tests and property P7
  - Step 2: implement; run `make verify`
  - Step 3: commit `feat(contract): add room class selector`
  - _Requirements: 14.1, 14.3, 14.4, 14.5, 14.6_

- [ ] 4. Answer decision and tombstones
  - Files: create `match/answer.ts` and test
  - Produces: `decideAnswer(state, answer)`: accepts only from the Holder, for the current turn id, undecided, label in the Class_List, confidence at least `CONFIRM_CONFIDENCE_MIN`, not a Tombstone; `decideFinalGuess` for the pick-phase alarm
  - Step 1: write failing tests and property P1
  - Step 2: implement; run `make verify`
  - Step 3: commit `feat(contract): add answer decision`
  - _Requirements: 6.11, 7.1, 7.2, 7.8, 7.9_

- [ ] 5. Standings, end check, host election, profanity filter
  - Files: create `match/standings.ts`, `match/host.ts`, `match/profanity.ts` and tests
  - Produces: `rankStandings`, `evaluateEnd` (last standing, max points, nobody left, pool exhausted), `electHost`, `filterText` with an in-repo word list and no dependency
  - Step 1: write failing tests and properties P4, P5
  - Step 2: implement; run `make verify`
  - Step 3: commit `feat(contract): add standings, election and profanity filter`
  - _Requirements: 8.1, 8.2, 8.3, 10.2, 12.3_

- [ ] 6. Worker and token check
  - Files: create `workers/src/index.ts`, `workers/wrangler.jsonc`, tests
  - Produces: Worker routes `/rooms/<CODE>` (WebSocket upgrade, token verified, 401 otherwise), `/rooms/<CODE>/init` and `/lobby` (Worker_Secret required); runs locally with the Cloudflare dev runtime and no Docker
  - Step 1: write failing tests for 401 on a missing, expired or bad token and for a missing secret
  - Step 2: implement; run `make verify`
  - Step 3: commit `feat(workers): add realtime worker`
  - _Requirements: 1.1, 2.2_

- [ ] 7. Lobby Durable Object
  - Files: create `workers/src/lobby-do.ts` and test
  - Produces: one card per public room, sent to a viewer on connect and then on each change, writes accepted only from a Room_DO, removal on private, ended or empty for 5 minutes
  - Step 1: write failing tests with a fake clock
  - Step 2: implement; run `make verify`
  - Step 3: commit `feat(workers): add lobby durable object`
  - _Requirements: 3.1, 3.3_

- [ ] 8. Room Durable Object
  - Files: create `workers/src/room-do.ts`, `workers/src/storage.ts`, `workers/src/result-client.ts` and tests
  - Consumes: tasks 1 to 5; init payload with settings and class-pool snapshot
  - Produces: join and refusal (`room_full`), hello and snapshot, ready, settings and start rules, turn loop with the fuse alarm and the pick-phase alarm, `category_change`, answers and the pick auto-confirm, chat with rate gate and filter, grace and rejoin, host handover, rarity read with a 1-second timeout, `match_end`, return to lobby, result call with alarm retry, SQLite persistence at turn boundaries, restart of a turn after a DO restart, 24-hour deletion of an unused room, Lobby_DO card updates at most every 2 s
  - Step 1: write failing tests with a fake clock and fake sockets: a full 3-player match with the host leaving, the pick-phase auto-confirm, a "none of these" burn, a forged answer, a grace expiry, a result-route retry
  - Step 2: implement; run `make verify`
  - Step 3: commit `feat(workers): add room durable object`
  - _Requirements: 1.5, 1.6, 2.3, 2.4, 2.5, 4.4, 4.5, 5.1, 5.2, 5.4, 5.6, 6.1, 6.4, 6.8, 6.11, 7.1, 7.2, 7.5, 7.6, 7.7, 7.10, 7.11, 8.2, 8.4, 8.5, 9.1, 9.2, 9.3, 9.4, 9.5, 10.1, 10.2, 10.4, 10.5, 10.6, 10.7, 11.1, 11.4, 12.1, 12.2, 12.3, 16.1, 16.2, 16.3, 16.4_

- [ ] 9. `rooms` router
  - Files: create `src/features/ghost-rooms/server/router.ts`, `server/code.ts`, `server/router.db.test.ts`
  - Produces: `rooms.create` (validates with `roomSettingsSchema`, picks a code, reads `class_pool`, calls the Worker init endpoint with the Worker_Secret and the snapshot, retries on a taken code) and `rooms.lookup`; `create` uses `limits.roomCreate`
  - Step 1: write failing db tests: invalid settings create nothing, a taken code retries, the 11th call in 10 minutes is rejected with a retry time, the init call carries the snapshot
  - Step 2: implement; run `make verify`
  - Step 3: commit `feat(ghost-rooms): add rooms router`
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 14.6_

- [ ] 10. Server-only result and rarity routes
  - Files: create `src/app/api/internal/rooms/match-result/route.ts`, `.../rarity/route.ts`, `src/features/ghost-rooms/server/credit.ts` and `*.db.test.ts`
  - Produces: result route (secret check, `parseJsonBody`, idempotent on match id, row locks in id order, daily cap of 3000, Guests and matches under 3 distinct players credit nothing, `match_results` stored regardless, outcome counters upserted, `{ recorded, credited }`), rarity route reading `daily.labelRarity`
  - Step 1: write failing db tests including property P9 and two concurrent matches for one player
  - Step 2: implement; run `make verify`
  - Step 3: commit `feat(ghost-rooms): add match result route`
  - _Requirements: 7.4, 7.5, 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 15.8, 15.10, 15.11_

- [ ] 11. Spike S2 and final gates
  - Files: `workers/scripts/load.ts`, notes in `docs/product/tech-stack.md`
  - Produces: an 8-client, 5-minute run against `wrangler dev` and a preview deployment with median stroke latency under 150 ms, and request and duration numbers compared with `docs/product/tech-stack.md`
  - Step 1: run the load script; record the numbers
  - Step 2: run `make check`; fix backend files only
  - Step 3: commit `test(workers): add room load run`
  - _Requirements: 13.4_
