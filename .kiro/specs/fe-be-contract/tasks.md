# Implementation Plan: fe-be-contract

**Goal:** Build the shared contract package, its fixtures and fakes, the ownership rules and the checkpoints, so that the frontend and backend owners can build in parallel and meet on one set of shapes.

**Architecture:** `packages/shared/contract/` holds Zod schemas, pure match logic, fixtures and a fake channel, imported as `@repo/shared/contract`. Routers and the Worker validate with the same schema objects. The frontend runs on fixtures, the fake channel and a mock room server until checkpoint C4.

**Tech Stack:** TypeScript strict, zod 4, tRPC 11, Vitest, `fast-check`, Bun (`Bun.serve` for the mock room server), Storybook.

**Spec:** `.kiro/specs/fe-be-contract/requirements.md` and `design.md`. Conflicts K1 to K10 and their answers are listed at the end of `design.md`.

**Split:** this spec keeps one task file. Each task title names its side. Both tasks change the contract folder or files both owners use, so both owners review them. FE is Zhong Yan (`@tanzhongyan`), BE is Weishen (`@weishenl`).

## Global Constraints

- Gates: `make verify` while working, `make check` before merging.
- Files in the contract import only `zod` and relative paths inside `packages/shared/`; tests may also import Vitest and `fast-check`. No DOM, Node or Cloudflare API.
- Every contract change merges as its own pull request before the ticket that uses it (R4.4). Branches are `fe/<topic>` and `be/<topic>`.
- Only `@tanzhongyan` or `@weishenl` opens a pull request that touches `packages/shared/contract/`. One from any other author needs an approval from each owner, and the second reviewer checks both before merging.
- Moved code keeps its exported names. Callers switch to `@repo/shared/contract` in the same pull request; no re-export shim is left behind.
- Existing tests change only for the contract changes named here:
  - Task 2 moves `src/features/canvas-engine/schemas/drawing.test.ts` and `drawing.property.test.ts` into the contract. It rewrites the drawing import in canvas-engine `live/batcher.test.ts`, `live/receiver.test.ts`, `purity.test.ts`, `recorder.test.ts`, `recorder.property.test.ts`, `round-trip.test.ts` and `testing/fake-drawing.test.ts`.
  - Task 3 moves `src/features/ghost-rooms/schemas/settings.test.ts` into the contract and rewrites the settings import in the ghost-rooms tests it lists.
  - Task 5 rewrites the label import in `src/features/daily-dig/themes.test.ts`.
  - Task 6 rewrites the schema import in daily-dig `pending.test.ts`, `purity.test.ts`, `server/router.db.test.ts` and `server/service.db.test.ts`.
  - Task 14 deletes the ghost-rooms tests it lists and rewrites `src/features/ghost-rooms/purity.test.ts`.
- Commits: Conventional Commits, explicit paths, never `git add -A`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2", "3", "5", "8"] },
    { "id": 2, "tasks": ["4", "6", "12", "15"] },
    { "id": 3, "tasks": ["7", "11"] },
    { "id": 4, "tasks": ["9", "10", "14"] },
    { "id": 5, "tasks": ["13"] }
  ]
}
```

| Task | Side | Needs                                                               | Blocks                      |
| ---- | ---- | ------------------------------------------------------------------- | --------------------------- |
| 1    | Both | nothing                                                             |                             |
| 2    | Both | 1                                                                   |                             |
| 3    | Both | 1                                                                   |                             |
| 4    | Both | 2, 3                                                                |                             |
| 5    | Both | 1, daily-dig task 1                                                 |                             |
| 6    | Both | 1, 2, K1 to K3 answered (defaults adopted; BE owner confirms at C1) |                             |
| 7    | Both | 4, 6                                                                |                             |
| 8    | Both | 1                                                                   |                             |
| 9    | FE   | 7                                                                   |                             |
| 10   | FE   | 7                                                                   |                             |
| 11   | BE   | 6                                                                   |                             |
| 12   | BE   | 8, ghost-rooms task 6 (creates `workers/`)                          |                             |
| 13   | Both | the tickets of each spec                                            |                             |
| 14   | Both | 3, 4, 7, 15                                                         | ghost-rooms frontend F1, F3 |
| 15   | BE   | 5, ghost-rooms tasks 2 to 5                                         | 14                          |

## Tasks

- [x] 1. (Both) Contract skeleton
  - Files: create `packages/shared/contract/index.ts`, `ids.ts`, `rates.ts`, `errors.ts`, `purity.test.ts`, `rates.test.ts`
  - Produces: the barrel, id schemas, rate constants with cost-reason comments, the error code lists of the design (including `link_required`, K8), and the purity test (property P4)
  - Proof: `bun run test:unit packages/shared/contract`
  - _Requirements: 1.1, 1.2, 1.3, 1.6_

- [x] 2. (Both) Move drawing schemas into the contract
  - Files: create `packages/shared/contract/drawing.ts` from `src/features/canvas-engine/schemas/drawing.ts`, and move `drawing.test.ts` and `drawing.property.test.ts` next to it; delete the canvas-engine `schemas/drawing.ts`; rewrite the drawing import in canvas-engine `index.ts`, `recorder.ts`, `live/receiver.ts` and the tests named in the Global Constraints
  - Produces: `strokeSchema`, `drawingSchema`, `canvasOpSchema`, `validateDrawing` and the size helpers at `@repo/shared/contract`; canvas-engine imports them and keeps no copy
  - Proof: `make verify`
  - _Requirements: 1.1, 1.6_
  - Done: `drawing.ts` and its two tests moved into the contract with `CANVAS_WIDTH`, `CANVAS_HEIGHT` and `LIMITS`; canvas-engine re-exports the constants and types from the contract and its callers import the schemas from `@repo/shared/contract`.

- [ ] 3. (Both) Room settings and room state
  - Files: create `packages/shared/contract/room-settings.ts` from `src/features/ghost-rooms/schemas/settings.ts` with its test, and create `room-state.ts` with a test; delete the ghost-rooms `schemas/settings.ts` and `schemas/settings.test.ts`
  - Files, settings import rewritten: ghost-rooms `index.ts`; `lib/{card,election,fuse,grace,match-end,match-state,slots,standings,start-rules,themes,throttle,turn-order}.ts`; `realtime/{drawer-controller,host-controller,lobby-channel,player-controller,room-channel,room-session,topics}.ts`; `server/{code,router}.ts`; `testing/{arbitraries,fixtures}.ts`; tests `lib/{card,election,match-end,match-state,slots,standings,start-rules,themes,turn-order}.test.ts`, `realtime/{drawer-controller,host-controller,lobby-channel,player-controller,room-session}.test.ts` and `server/router.db.test.ts`
  - Produces: `roomCodeSchema`, `SETTING_LIMITS`, `roomSettingsSchema`, `defaultSettings`, `playerSchema`, `turnSchema`, `standingSchema`, `roomSnapshotSchema`, `lobbyCardSchema`, `roomPhaseSchema`
  - Proof: `make verify`
  - _Requirements: 1.1, 1.6_
  - Partly done: `room-settings.ts` is in the contract and `src/features/ghost-rooms/schemas/settings.ts` is now a one-file re-export of it, so the 40 existing imports stay untouched until task 14. `room-state.ts` is not written.

- [ ] 4. (Both) WebSocket unions, versioning and ChannelLike
  - Files: create `packages/shared/contract/room-messages.ts`, `room-messages.protocol.json`, `channel.ts`, `room-messages.test.ts`, `room-messages.property.test.ts`. New files only; no ghost-rooms file changes here (task 14 removes the old ones)
  - Produces: `PROTOCOL_VERSION = 1`, the client, server and lobby unions of the design, `MESSAGE_SIZE_CAPS`, `parseMessage`, `ChannelLike<Send, Receive>`, `RoomChannel`, `LobbyChannel`, `ChannelStatus`; the protocol file test; properties P1 and P2; a test that no union holds a pick-phase message
  - Proof: `bun run test:unit packages/shared/contract/room-messages`
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_

- [ ] 5. (Both) Prompt data interface and model labels
  - Files: create `packages/shared/contract/index.test.ts`; create `packages/shared/contract/model-labels.ts` from `src/features/daily-dig/fixtures/class-names.ts` and delete that file; rewrite the import in `src/features/daily-dig/themes.test.ts`; add the daily-dig task 1 exports to `index.ts`
  - Produces: `CLASS_NAMES`; the barrel exports the prompt data, `DAILY_THEME_ORDER`, `SPOOKY_THEME_ORDER`, `WILDCARD_THEME_IDS`, `TIER_METRES`, `TIER_ROOM_BONUS`, `ROOM_CATEGORY_MIN_UNUSED`, `CLASS_MIN_RECOGNISED_RATE`, `tierOf`, `themeById`, `roomEligible`. `unusedClasses` and `pickNextTheme` come with task 15
  - Proof: `bun run test:unit packages/shared/contract/index.test.ts` (task 5 creates this barrel test for `CLASS_NAMES` and the prompt data names; task 15 extends it)
  - _Requirements: 1.4, 1.5_

- [ ] 6. (Both) Route shapes and routeContract
  - Files: create `packages/shared/contract/api/daily.ts`, `api/rooms.ts`, `api/requests.ts`, `api/points.ts`, `api/cosmetics.ts`, `api/profile.ts`, `api/admin.ts`, `api/feedback.ts`, `api/routes.ts` and a test for each
  - Files, moved shapes: move the route shapes of `src/features/daily-dig/schemas/daily.ts` (without `stratumId` and `labelRarity`) and `src/features/ad-bounties/schemas/ad-bounties.ts` (keeping `parseDescription` and the other server-only helpers there); move `src/features/feedback/schemas/feedback.ts` whole and delete it
  - Files, import rewritten: daily-dig `index.ts`, `pending.ts`, `server/{router,service}.ts` and the tests named in the Global Constraints; ad-bounties `index.ts`, `lib/client-rules.ts`, `server/{ads,campaigns,ads-router,votes-router,admin-router}.ts`; feedback `server/router.ts`
  - Produces: the schemas of the design tables for `daily`, `rooms`, `ads`, `votes`, `points`, `admin` and `feedback`, and `routeContract` with one key per browser-facing procedure (the `example.*` procedures are excluded); cosmetics and profile route names follow the K3 answer
  - Proof: `make verify`
  - _Requirements: 1.1, 1.6, 1.7_
  - Contract half done: `api/{daily,rooms,requests,points,cosmetics,profile,admin,feedback,common,routes}.ts` with `routeContract` (28 routes, each with kind, level and limit class), the error tables, tests in `api/api.test.ts` and `errors.test.ts`. K1 to K3 default answers are applied. Not done: moving the feature `schemas/` files and switching the routers; that is task 11 (BE), listed in `tasks-backend.md`.

- [ ] 7. (Both) Fixtures, scripted match and fake channel
  - Files: create `packages/shared/contract/fixtures/routes.ts`, `fixtures/messages.ts`, `fixtures/scripted-match.ts`, `fixtures/fixtures.test.ts`, `testing/fake-channel.ts`, `testing/fake-channel.test.ts`
  - Produces: one fixture per route output (admin and feedback included) and message type, the Request variants of R3.6, `scriptedMatch`, `createFakeChannel(script, clock)`; property P3
  - Proof: `bun run test:unit packages/shared/contract/fixtures packages/shared/contract/testing`
  - _Requirements: 3.1, 3.2, 3.4, 3.6_
  - Partly done: `fixtures/routes.ts` (one output fixture per route, the Request variants, the match-result body) and `fixtures/fixtures.test.ts`. Message fixtures, `scriptedMatch` and the fake channel wait for task 4.

- [ ] 8. (Both) Ownership and policy
  - Files: modify `.github/CODEOWNERS` (the block of the design, including the `frontend-design-direction/tasks.md` line of D6), `.github/rulesets/main.json` (`require_code_owner_review: true`, `required_approving_review_count: 1`), `scripts/repo-policy.json` (allow `workers`); create `scripts/ownership.test.ts`
  - Produces: the CODEOWNERS block and ruleset of the design; the repository admin applies the ruleset on GitHub. `ownership.test.ts` reads both files and fails unless the last CODEOWNERS match for `packages/shared/contract/index.ts` is `@tanzhongyan @weishenl`, the last match for `.kiro/specs/frontend-design-direction/tasks.md` is `@tanzhongyan`, and the `pull_request` rule has `require_code_owner_review: true` and `required_approving_review_count: 1`
  - Proof: `bun run test:unit scripts/ownership.test.ts`
  - _Requirements: 1.9, 4.1, 4.2, 4.3, 5.1, 5.2_

- [x] 9. (FE) Fake recogniser and Storybook on fixtures
  - Files: create the doodle-recognition testing folder with the fake recogniser; modify `.storybook/mock-providers.tsx` so tRPC calls resolve from the route fixtures by path
  - Produces: `createFakeRecognizer(script)` with `recognizeDoodle` and `preloadRecognizer`; stories that need data run on fixtures only
  - Proof: `make stories-build`
  - Deviation: `.storybook/route-fixtures.ts` holds the few fixtures stories need today. Routes that wait on contract task 6 get fixtures when that task lands.
  - _Requirements: 3.3, 3.5_

- [x] 10. (FE) Mock room server
  - Files: create the planned `scripts/mock-room-server.ts` and its test; modify `Makefile` (target `mock-rooms`); append a "Mock room server" section to `DEVELOPMENT.md` (depends on repo-cleanup Requirement 3, which creates the file)
  - Produces: a `Bun.serve` WebSocket server on port 8787 for `/rooms/<CODE>` and `/lobby` that sends `hello`, replays `scriptedMatch` and the lobby fixtures, and parses every client message with `parseMessage`
  - Proof: `bun run test:unit scripts/mock-room-server.test.ts` (connects, reads `hello` and the first `snapshot`)
  - _Requirements: 3.2, 6.1_

- [ ] 11. (BE) Routers use the contract schemas
  - Files: modify `src/features/daily-dig/server/router.ts`, `src/features/ghost-rooms/server/router.ts`, `src/features/ad-bounties/server/{ads-router,votes-router,admin-router}.ts`, `src/features/points/server/router.ts` and `src/features/feedback/server/router.ts`; create the planned `src/server/api/contract.test.ts` and `src/server/api/contract-types.test.ts`
  - Produces: every browser-facing procedure (`daily`, `rooms`, `ads`, `votes`, `points`, `admin`, `feedback`) uses `.input()` and `.output()` from `routeContract`; the two drift tests of the design, with `contract.test.ts` skipping only the `example.` prefix; `rooms.recordMatch` handled per K1
  - Proof: `make verify`
  - _Requirements: 1.6, 1.7, 1.8_

- [ ] 12. (BE) Worker import boundary
  - Files: create the planned `.ast-grep/rules/boundary-workers-contract-only.yml` and its test under `.ast-grep/tests/`; the workers tsconfig maps `@repo/shared/*`
  - Produces: `make anti-slop` fails when a file under `workers/` imports `src/`, `~/server/**` or `~/features/**`
  - Proof: `make anti-slop`
  - _Requirements: 1.9_

- [ ] 13. (Both) Integration checkpoints
  - Files: modify `.kiro/specs/TRACKER.md` (checkpoint status per spec) and `.kiro/log.md` (one line per checkpoint run)
  - Produces: C1 to C5 run per spec; a failing checkpoint blocks new tickets in that spec until its owner fixes it
  - Proof, one per checkpoint: C1 `bun run test:unit packages/shared/contract`; C2 `make stories-build e2e` with `make mock-rooms` running; C3 `make verify`; C4 manual (one scripted match against `wrangler dev` and one daily submission on local Supabase, both owners watching); C5 the `preview-checks.yml` workflow run on the pull request, read by both owners
  - _Requirements: 5.3, 5.4, 5.5, 6.1, 6.2_

- [ ] 14. (Both) Remove the Supabase-shaped ghost-rooms code
  - Files, deleted (transport and host-authority code the Room Durable Object and the ghost-rooms frontend plan replace): `src/features/ghost-rooms/schemas/messages.ts` and `messages.test.ts`; `realtime/{channel,room-channel,lobby-channel,room-session,host-controller,drawer-controller,player-controller,topics}.ts` and their tests; `testing/fake-channel.ts`, `testing/fake-channel.test.ts`, `testing/fixtures.ts`, `testing/arbitraries.ts`
  - Files, deleted (logic that `packages/shared/contract/match/` and the Room Durable Object own): `lib/{fuse,turn-order,rarity-bonus,standings,match-end,match-state,election,profanity,themes,card,slots,start-rules,grace}.ts` and their tests
  - Files, kept and modified: `lib/throttle.ts` keeps `createRateGate`, loses `GATES` and reads its intervals from the contract rates; `lib/throttle.test.ts` follows. `lib/handle.ts`, `lib/sync-strokes.ts`, `realtime/clock.ts` and `testing/fake-clock.ts` stay as they are
  - Files, rewritten: `src/features/ghost-rooms/index.ts` exports only the kept modules; `purity.test.ts` checks those exports
  - Produces: no file in `src/features/ghost-rooms/` imports a deleted module; the ghost-rooms frontend F1 and F3 build the transport and session store on `@repo/shared/contract`
  - Proof: `make verify`
  - _Requirements: 1.6, 2.1_

- [ ] 15. (BE) Match logic barrel
  - Files: modify `packages/shared/contract/index.ts` to export `match/`; extend `packages/shared/contract/index.test.ts`
  - Consumes, from ghost-rooms `tasks.md`: task 2 (`fuseMs`, `nextHolder`, `roomBonus`, `applyTurnResult`), task 3 (`unusedClasses`, `pickNextTheme`, `nextCategory`), task 4 (`decideSubmit`), task 5 (`rankStandings`, `evaluateEnd`, `electHost`, `filterText`)
  - Produces: all twelve functions at `@repo/shared/contract`; `index.test.ts` imports the barrel and fails when any public name of the design's layout table is missing or a `match/` name is not a function
  - Proof: `bun run test:unit packages/shared/contract/index.test.ts`
  - _Requirements: 1.5, 1.6_

- [x] 16. (BE) Backend handoff checklist
  - Files: `.kiro/specs/fe-be-contract/tasks-backend.md` (authoritative ordered list for Weishen), `.kiro/specs/sponsor-and-cosmetics/tasks-backend.md`, `.kiro/specs/ad-bounties/tasks-backend.md`, `.kiro/specs/platform/tasks-backend.md`
  - Produces: every server, Worker and database item the frontend now depends on, with files and proof commands
  - Proof: Weishen reads the file at C1 and confirms or amends K1 to K3 and K11 to K14
  - Done in the contract handoff commit; the owner confirms.

- [ ] 17. (FE) Swap the three ports to tRPC and the Worker
  - Files: see `port-swap.md`: `src/features/daily-dig/run/`, `src/features/ad-bounties/hooks/use-requests-port.ts`, `src/features/ghost-rooms/realtime/room-directory.ts`
  - Produces: a tRPC-backed `DailyRunPort`, `RequestsPort` and `RoomDirectory`, behind the same interfaces
  - Needs: the matching BE tasks of `tasks-backend.md` (B4, B5, B6) merged
  - Proof: `make verify`, then C4

- [x] 18. (FE) Spike S1 benchmark and bundle check
  - Files: `src/features/doodle-recognition/benchmark.ts`, `src/features/doodle-recognition/components/s1-benchmark.tsx`, `src/app/dev/s1/page.tsx`, `DEVELOPMENT.md`
  - Produces: a dev-only `/dev/s1` page (404 in production) that tallies top-3 hits, model size and median and p95 inference time through the public recogniser; the "Spike S1 procedure" in `DEVELOPMENT.md`
  - Proof: `bun run test:unit src/features/doodle-recognition/benchmark.test.ts`, and `make build` with no TF.js in any route's first-load chunks
  - The real-device run against the pass bars is still open (T1b).

