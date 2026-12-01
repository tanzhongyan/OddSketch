# Implementation Plan: Ghost Rooms (backend)

**Goal:** Build the parts of Ghost Rooms that are not React components and not the Worker: the pure match functions in the Contract_Package, the Room_Name contract, the `rooms` router and the server-only result route.

**Architecture:** One Room_DO per room is the only authority for turn order, the fuse alarm, hearts, tombstones and standings. The Room_DO calls pure functions from `packages/shared/contract`. `workers/` imports only from that package, never from `src/`. `rooms.create` passes only the settings to the Room_DO at init. The Room_DO reads themes, Class_Lists and tiers from the committed prompt data module and never reads Postgres. The Lobby_DO holds at most `PUBLIC_ROOMS_MAX` public rooms.

**Tech Stack:** TypeScript strict, zod 4, tRPC 11, Drizzle, Vitest, `fast-check`.

**Spec:** `.kiro/specs/ghost-rooms/requirements.md` and `design.md`. Related: `room-settings-and-rules`, `room-realtime-do`, `power-ups`, `recognition-and-confirm`, `fe-be-contract`. The Worker, the Room_DO, the Lobby_DO with its cap, the Purchase_Proof check and spike S2 are room-realtime-do tasks 1 to 10, which run the match functions built here.

**Split:** this file is the backend plan and `tasks-frontend.md` is the frontend plan. Both belong to Zhong Yan (`@tanzhongyan`), who owns the Worker, the Durable Objects and all room work (decisions A20). The tables and ledger helpers the result route needs are platform tasks (Weishen, `@weishenl`). Kiro's task runner reads the name `tasks.md`.

## Global Constraints

- Gates: `make verify` while working, `make check` before merging. Unit tests are `*.test.ts`, database tests `*.db.test.ts`.
- Pure match modules in `packages/shared/contract/match/` import no React, DOM, Cloudflare or Node API and hold no clock. Time comes in as a parameter.
- Messages: names, shapes and size caps come from `packages/shared/contract/room-messages.ts`. A shape change bumps `PROTOCOL_VERSION`. The Room_DO drops and counts any message that fails its schema.
- Rates and limits come only from the Rate_Constants of room-realtime-do Requirement 4 and `PUBLIC_ROOMS_MAX`. No second copy.
- Numbers: answer 100 points plus `TIER_ROOM_BONUS` of the label's fixed tier (0, 40, 80, 120, 160, 200); pause between turns 3000 ms; grace 20000 ms; ledger credit the final in-match points divided by `ROOM_POINTS_RATE` (10), rounded down; win bonus `ROOM_WIN_BONUS` (25); room credit cap `ROOM_POINTS_DAILY_MAX` (300) per UTC day, applied by `earnPlayPoints`; chat 140 characters; room card update at most every 2 s; snapshot request at most every 2 s; at most 20 public rooms; at most one power-up per turn.
- A `submit` is judged on the Holder, the turn id, the Class_List and the Tombstones. No check reads the confidence (decisions S60).
- Standings order: points descending, answers descending, earliest join time, user id.
- Rate limits come only from `limits.roomCreate`, `limits.read` and `limits.write`. This feature never builds its own limiter.
- Dependency rationale goes in the pull request description and ADR 0003.
- Commits: Conventional Commits, explicit paths, never `git add -A`.

## Review Focus

- A late, forged or off-theme `submit` (turn decided, tombstoned label, wrong holder, old turn id, label outside the Class_List) is rejected by `decideSubmit`, and a valid label with confidence 0 is accepted (task 4).
- A pool with no theme that has `ROOM_CATEGORY_MIN_UNUSED` unused classes reports exhaustion and never throws (task 3).
- `evaluateEnd` ends the match `nobody_left` when everyone is out and names no winner (task 5).
- A full Lobby_DO makes `rooms.create` reject with `public_rooms_full`, store nothing and not retry with a new code (task 9).
- Two result calls for one player at once never pass the 300-point room cap (task 10).
- Payloads that are `null`, arrays, strings or carry extra fields fail the new contract fields (task 1).

## Task Dependency Graph

| Task | Side | Needs                                                                                           | Blocks                      |
| ---- | ---- | ----------------------------------------------------------------------------------------------- | --------------------------- |
| 1    | Both | fe-be-contract tasks 3, 4 and 19                                                                | room-realtime-do tasks 1, 5 |
| 2    | BE   | fe-be-contract task 3                                                                           | room-realtime-do task 1     |
| 3    | BE   | daily-dig task 1                                                                                | room-realtime-do task 1     |
| 4    | BE   | fe-be-contract task 4                                                                           | room-realtime-do task 1     |
| 5    | BE   | fe-be-contract task 3                                                                           | room-realtime-do task 1     |
| 9    | BE   | platform router stubs, fe-be-contract task 26, room-realtime-do task 6                          |                             |
| 10   | BE   | platform `match_results`; sponsor-and-cosmetics S6 (`earnPlayPoints`); fe-be-contract task 19.8 | room-realtime-do task 8     |

The Worker, both Durable Objects and spike S2 are room-realtime-do tasks 3 to 7 and 10.

## Tasks

- [x] 1. (Both) Room_Name and power-up state in the contract
  - Files: create `packages/shared/contract/room-names.ts` and `room-names.test.ts`; modify `packages/shared/contract/room-state.ts`, `room-state.test.ts` and `index.ts`
  - Produces: `ROOM_NAMES` (at least 40 distinct spooky names, each at most 18 characters, no brand names); `name` on `lobbyCardSchema`; a nullable `name` on `roomSnapshotSchema`; `powerUpUsed` on `turnSchema`; `PROTOCOL_VERSION` bumped. `PUBLIC_ROOMS_MAX` and `public_rooms_full` come from fe-be-contract task 19.4, and the `power_up` messages from task 19.2
  - Proof: `bun run test:unit packages/shared/contract`
  - _Requirements: 3.3, 3.10, 11.1, 18.17_

- [x] 2. (BE) Fuse, turn order, room bonus, hearts
  - Files: create `match/fuse.ts`, `match/turn-order.ts`, `match/room-bonus.ts`, `match/hearts.ts` and tests under `packages/shared/contract/`
  - Produces: `fuseMs`, `nextHolder`, `roomBonus(tier)` (reads `TIER_ROOM_BONUS`), `applyTurnResult` (points, hearts, heals up to `maxLives`, outs); property tests P2, P3, P8 and P10
  - Proof: `bun run test:unit packages/shared/contract/match`
  - _Requirements: 5.2, 5.4, 7.3, 7.4, 7.7_

- [x] 3. (BE) Category selection over the prompt data
  - Files: create `packages/shared/contract/match/category.ts` and its test
  - Consumes: the prompt data module and `tierOf` (daily-dig task 1) and `ROOM_CATEGORY_MIN_UNUSED`; implements recognition-and-confirm Requirement 5.4 and 5.10
  - Produces: `unusedClasses(theme, tombstones)`, `pickNextTheme(pool, usedThemeIds, tombstones, random)` and `nextCategory(state, pool, random)`. `nextCategory` keeps the current theme while it has at least `ROOM_CATEGORY_MIN_UNUSED` unused classes, otherwise returns another pool theme with a `category_change` flag. It never offers a tombstoned class and reports exhaustion when no theme qualifies. Property P7
  - Proof: `bun run test:unit packages/shared/contract/match/category.test.ts`
  - _Requirements: 14.1, 14.3, 14.4, 14.5, 14.6_

- [x] 4. (BE) Submit decision and tombstones
  - Files: create `packages/shared/contract/match/answer.ts` and its test
  - Produces: `decideSubmit(state, submit)`: accepts only from the Holder, for the current turn id, undecided, label in the Class_List and not a Tombstone; otherwise a rejection with the reason `off_theme`. It never reads the confidence. There is no final-guess decision and no pick phase. Property P1, plus a test that a confidence of 0 is accepted for a valid label
  - Proof: `bun run test:unit packages/shared/contract/match/answer.test.ts`
  - _Requirements: 6.8, 7.1, 7.2, 7.8, 7.9, 7.11_

- [x] 5. (BE) Standings, end check, host election, profanity filter
  - Files: create `match/standings.ts`, `match/host.ts`, `match/profanity.ts` and tests under `packages/shared/contract/`
  - Produces: `rankStandings`, `evaluateEnd` (last standing, max points, nobody left, pool exhausted), `electHost`, `filterText` with an in-repo word list and no dependency; properties P4 and P5
  - Proof: `bun run test:unit packages/shared/contract/match`
  - _Requirements: 8.1, 8.2, 8.3, 10.2, 12.3_

- [x] 9. (BE) `rooms` router
  - Files: modify `src/features/ghost-rooms/server/router.ts`, `server/code.ts`, `server/router.db.test.ts`
  - Needs: fe-be-contract task 26 (`src/server/worker-client.ts`)
  - Produces: `rooms.create` (validates with `roomSettingsSchema`, picks a code, calls the Worker init endpoint through the shared Worker client with the Worker_Secret and the settings only, retries on a taken code, maps `409 public_rooms_full` to `CONFLICT` with `appCode` `public_rooms_full`) and `rooms.lookup`; `create` uses `limits.roomCreate`
  - Tests: invalid settings create nothing; a taken code retries; a full lobby rejects with `public_rooms_full` and no retry; the 11th call in 10 minutes is rejected with a retry time; the init call carries the settings and no class data
  - Proof: `bun run test src/features/ghost-rooms/server/router.db.test.ts`
  - Open: a full lobby raises `CONFLICT` with the message `public_rooms_full`; it moves to `data.appCode` once the shared `appError` helper from the backend lane is on `main`. `rooms.lookup` keeps its design shape, since the contract shape is still an open review point.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.7, 14.6_

- [x] 10. (BE) Server-only result route
  - Files: create `src/app/api/internal/rooms/match-result/route.ts`, `src/features/ghost-rooms/server/credit.ts` and `match-result.db.test.ts`
  - Produces: the result route (secret check, `parseJsonBody`, idempotent on match id, row locks in id order, credit `floor(points / ROOM_POINTS_RATE)` plus `ROOM_WIN_BONUS` for the winner through `earnPlayPoints`, room cap of 300, Guests and matches under 3 distinct players credit nothing, `match_results` stored regardless, `{ recorded, credited }` with `credited` as a list of `{ playerId, points }`); property P9 and two concurrent matches for one player
  - Proof: `bun run test src/features/ghost-rooms/server/match-result.db.test.ts`
  - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 15.8, 15.10, 15.11, 15.12_
