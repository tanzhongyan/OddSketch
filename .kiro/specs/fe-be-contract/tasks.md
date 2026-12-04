# Implementation Plan: fe-be-contract

**Goal:** Build the shared contract package, its fixtures and fakes, the ownership rules and the checkpoints; then swap every fixture port for real routes, build the routers no other spec builds, and run the whole game locally with one command.

**Architecture:** `packages/shared/contract/` holds Zod schemas, pure match logic, fixtures and a fake channel, imported as `@repo/shared/contract`. Routers and the Worker validate with the same schema objects. The frontend runs on fixtures, the fake channel and a mock room server until each port swap; `make dev-all` then runs local Supabase, `wrangler dev` and the app together for C4.

**Tech Stack:** TypeScript strict, zod 4, tRPC 11, Vitest, `fast-check`, Bun (`Bun.serve` for the mock room server), Storybook.

**Spec:** `.kiro/specs/fe-be-contract/requirements.md` and `design.md`. Conflicts K1 to K10 and their answers are listed at the end of `design.md`.

**Split:** this spec keeps one task file. Each task title names its side. Both tasks change the contract folder or files both owners use, so both owners review them. FE and Room are Zhong Yan (`@tanzhongyan`), who also owns the Worker and all room code (decision A20). BE is Weishen (`@weishenl`). `tasks-backend.md` is Weishen's ordered view of the BE tasks. No task here is UI.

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
- A route name or shape changes only in a contract pull request that also updates design "Route table", never in a router.
- Each router task filters user-owned reads and writes by `ctx.ownerId` and adds a database test with a second player (R9.3).
- Commits: Conventional Commits, explicit paths, never `git add -A`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2", "3", "5", "8"] },
    { "id": 2, "tasks": ["4", "6", "12", "15"] },
    { "id": 3, "tasks": ["7", "11"] },
    { "id": 4, "tasks": ["9", "10", "14", "19", "29"] },
    { "id": 5, "tasks": ["20", "24", "26", "27", "28"] },
    { "id": 6, "tasks": ["17", "30"] },
    { "id": 7, "tasks": ["13", "31"] }
  ]
}
```

| Task | Side | Needs                                                               | Blocks                           |
| ---- | ---- | ------------------------------------------------------------------- | -------------------------------- |
| 1    | Both | nothing                                                             |                                  |
| 2    | Both | 1                                                                   |                                  |
| 3    | Both | 1                                                                   |                                  |
| 4    | Both | 2, 3                                                                |                                  |
| 5    | Both | 1, daily-dig task 1                                                 |                                  |
| 6    | Both | 1, 2, K1 to K3 answered (defaults adopted; BE owner confirms at C1) |                                  |
| 7    | Both | 4, 6                                                                |                                  |
| 8    | Both | 1                                                                   |                                  |
| 9    | FE   | 7                                                                   |                                  |
| 10   | FE   | 7                                                                   |                                  |
| 11   | BE   | 6                                                                   |                                  |
| 12   | Room | 8, room-realtime-do task 3 (creates `workers/`)                     |                                  |
| 13   | Both | the tickets of each spec                                            |                                  |
| 14   | Both | 3, 4, 7, 15                                                         | ghost-rooms frontend F1, F3      |
| 15   | BE   | 5, ghost-rooms tasks 2 to 5                                         | 14                               |
| 17   | FE   | the backend task of each port (see each sub-task)                   | 31                               |
| 19   | Both | 4, 6, the contract ticket of each spec named in its sub-task        | 24, 26, room-realtime-do 1 and 7 |
| 20   | Both | recognition-and-confirm task 7                                      |                                  |
| 24   | BE   | 19.3                                                                |                                  |
| 26   | Room | 19.4                                                                | ghost-rooms 9, admin-console B5  |
| 27   | BE   | 8                                                                   | 31                               |
| 28   | Room | room-realtime-do task 3                                             | 31                               |
| 29   | BE   | room-realtime-do task 6 on `main`                                   |                                  |
| 30   | Both | 17                                                                  |                                  |
| 31   | Both | 17, 27, 28                                                          |                                  |

## Tasks

- [x] 1. (Both) Contract skeleton
  - Files: create `packages/shared/contract/index.ts`, `ids.ts`, `rates.ts`, `errors.ts`, `purity.test.ts`, `rates.test.ts`
  - Produces: the barrel, id schemas, rate constants with cost-reason comments, the error code lists of the design (including `link_required`, K8), and the purity test (property P4)
  - Proof: `bun run test:unit packages/shared/contract`
  - _Requirements: 1.1, 1.2, 1.3, 1.7_

- [x] 2. (Both) Move drawing schemas into the contract
  - Files: create `packages/shared/contract/drawing.ts` from `src/features/canvas-engine/schemas/drawing.ts`, and move `drawing.test.ts` and `drawing.property.test.ts` next to it; delete the canvas-engine `schemas/drawing.ts`; rewrite the drawing import in canvas-engine `index.ts`, `recorder.ts`, `live/receiver.ts` and the tests named in the Global Constraints
  - Produces: `strokeSchema`, `drawingSchema`, `canvasOpSchema`, `validateDrawing` and the size helpers at `@repo/shared/contract`; canvas-engine imports them and keeps no copy
  - Proof: `make verify`
  - _Requirements: 1.1, 1.7_
  - Done: `drawing.ts` and its two tests moved into the contract with `CANVAS_WIDTH`, `CANVAS_HEIGHT` and `LIMITS`; canvas-engine re-exports the constants and types from the contract and its callers import the schemas from `@repo/shared/contract`.

- [x] 3. (Both) Room settings and room state
  - Files: create `packages/shared/contract/room-settings.ts` from `src/features/ghost-rooms/schemas/settings.ts` with its test, and create `room-state.ts` with a test; delete the ghost-rooms `schemas/settings.ts` and `schemas/settings.test.ts`
  - Files, settings import rewritten: ghost-rooms `index.ts`; `lib/{card,election,fuse,grace,match-end,match-state,slots,standings,start-rules,themes,throttle,turn-order}.ts`; `realtime/{drawer-controller,host-controller,lobby-channel,player-controller,room-channel,room-session,topics}.ts`; `server/{code,router}.ts`; `testing/{arbitraries,fixtures}.ts`; tests `lib/{card,election,match-end,match-state,slots,standings,start-rules,themes,turn-order}.test.ts`, `realtime/{drawer-controller,host-controller,lobby-channel,player-controller,room-session}.test.ts` and `server/router.db.test.ts`
  - Produces: `roomCodeSchema`, `SETTING_LIMITS`, `roomSettingsSchema`, `defaultSettings`, `playerSchema`, `turnSchema`, `standingSchema`, `roomSnapshotSchema`, `lobbyCardSchema`, `roomPhaseSchema`
  - Proof: `make verify`
  - _Requirements: 1.1, 1.7_
  - Done: `room-settings.test.ts` moved into the contract, the ghost-rooms shim is deleted and its importers read `@repo/shared/contract`. `room-state.ts` also exports `turnIdSchema`, `HEARTS_MAX`, `HANDLE_MAX_CHARS` and `CHAT_MAX_CHARS`, and `turnSchema` carries `powerUpUsed`.

- [x] 4. (Both) WebSocket unions, versioning and ChannelLike
  - Files: create `packages/shared/contract/room-messages.ts`, `room-messages.protocol.json`, `channel.ts`, `room-messages.test.ts`, `room-messages.property.test.ts`. New files only; no ghost-rooms file changes here (task 14 removes the old ones)
  - Produces: `PROTOCOL_VERSION = 1`, the client, server and lobby unions of the design, `MESSAGE_SIZE_CAPS`, `parseMessage`, `ChannelLike<Send, Receive>`, `RoomChannel`, `LobbyChannel`, `ChannelStatus`; the protocol file test; properties P1 and P2; a test that no union holds a pick-phase message
  - Proof: `bun run test:unit packages/shared/contract/room-messages`
  - Done: `readMessage` also returns `too_large` or `invalid` so the Room object can close an oversized connection with `message_too_large`; `parseMessage` wraps it. The protocol file is a Vitest file snapshot (`vitest -u` rewrites it) and is excluded from Biome. The `power_up` messages come with task 19.2.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.8_

- [x] 5. (Both) Prompt data interface and model labels
  - Files: create `packages/shared/contract/index.test.ts`; create `packages/shared/contract/model-labels.ts` from `src/features/daily-dig/fixtures/class-names.ts` and delete that file; rewrite the import in `src/features/daily-dig/themes.test.ts`; add the daily-dig task 1 exports to `index.ts`
  - Produces: `CLASS_NAMES`; the barrel exports the prompt data, the daily rotation functions named by daily-dig, `TIER_METRES`, `TIER_ROOM_BONUS`, `ROOM_CATEGORY_MIN_UNUSED`, `CLASS_MIN_RECOGNISED_RATE`, `tierOf`, `themeById`, `roomEligible`. `unusedClasses` and `pickNextTheme` come with task 15
  - Proof: `bun run test:unit packages/shared/contract/index.test.ts` (task 5 creates this barrel test for `CLASS_NAMES` and the prompt data names; task 15 extends it)
  - _Requirements: 1.4, 1.6_
  - Done: `CLASS_NAMES` and `index.test.ts`, which checks the kind of every public runtime name. The prompt data names join the barrel and that test with daily-dig task 1, which writes `prompt-tiers.ts`. `src/features/doodle-recognition/model-labels.ts` still holds an identical `MODEL_LABELS` copy; doodle-recognition switches to `CLASS_NAMES` and deletes it.

- [x] 6. (Both) Route shapes and routeContract
  - Files: create `packages/shared/contract/api/daily.ts`, `api/rooms.ts`, `api/requests.ts`, `api/points.ts`, `api/cosmetics.ts`, `api/profile.ts`, `api/admin.ts`, `api/feedback.ts`, `api/routes.ts` and a test for each
  - Files, moved shapes: move the route shapes of `src/features/daily-dig/schemas/daily.ts` (without `stratumId` and `labelRarity`) and `src/features/ad-bounties/schemas/ad-bounties.ts` (keeping `parseDescription` and the other server-only helpers there); move `src/features/feedback/schemas/feedback.ts` whole and delete it
  - Files, import rewritten: daily-dig `index.ts`, `pending.ts`, `server/{router,service}.ts` and the tests named in the Global Constraints; ad-bounties `index.ts`, `lib/client-rules.ts`, `server/{ads,campaigns,ads-router,votes-router,admin-router}.ts`; feedback `server/router.ts`
  - Produces: the schemas of the design tables for `daily`, `rooms`, `ads`, `votes`, `points`, `admin` and `feedback`, and `routeContract` with one key per browser-facing procedure (the `example.*` procedures are excluded); cosmetics and profile route names follow the K3 answer
  - Proof: `make verify`
  - _Requirements: 1.1, 1.7, 1.8_
  - Contract half done: `api/{daily,rooms,requests,points,cosmetics,profile,admin,feedback,common,routes}.ts` with `routeContract` (28 routes, each with kind, level and limit class), the error tables, tests in `api/api.test.ts` and `errors.test.ts`. K1 to K3 default answers are applied. The feature `schemas/` moves and the router switch are task 11 (BE) with `tasks-backend.md` B4, B5 and B8; feedback moves with app-shell-and-comfort task 7. The admin level, limit and `whoami` changes are admin-access backend task 1.

- [x] 7. (Both) Fixtures, scripted match and fake channel
  - Files: create `packages/shared/contract/fixtures/routes.ts`, `fixtures/messages.ts`, `fixtures/scripted-match.ts`, `fixtures/fixtures.test.ts`, `testing/fake-channel.ts`, `testing/fake-channel.test.ts`
  - Produces: one fixture per route output (admin and feedback included) and message type, the Request variants of R3.6, `scriptedMatch`, `createFakeChannel(script, clock)`; property P3
  - Proof: `bun run test:unit packages/shared/contract/fixtures packages/shared/contract/testing`
  - _Requirements: 3.1, 3.2, 3.4, 3.6_
  - Done: `fixtures/messages.ts` (one fixture per type of each union plus the cleared guess), `fixtures/ids.ts` (ids shared by route and message fixtures), `scriptedMatch` (lives 1, 500-point cap: a timed-out turn, a category change, a rejected then confirmed submit, `match_end` and `match_credited`) and `createFakeChannel(script, clock)`, whose clock has the ghost-rooms `Clock.setTimeout` shape.

- [x] 8. (Both) Ownership and policy
  - Files: modify `.github/CODEOWNERS` (the block of the design, including the `frontend-design-direction/tasks.md` line of D6 and the Room_Owner lines for `workers/`, `src/features/ghost-rooms/`, `src/app/api/internal/rooms/`, `.kiro/specs/ghost-rooms/` and `.kiro/specs/room-realtime-do/`, and the Backend_Owner line for `src/app/api/internal/powerups/`), `.github/rulesets/main.json` (`require_code_owner_review: true`, `required_approving_review_count: 1`), `scripts/repo-policy.json` (allow `workers`); create `scripts/ownership.test.ts`
  - Produces: the CODEOWNERS block and ruleset of the design; the repository admin applies the ruleset on GitHub. `ownership.test.ts` reads both files and fails unless the last CODEOWNERS match for `packages/shared/contract/index.ts` is `@tanzhongyan @weishenl`, the last match for `.kiro/specs/frontend-design-direction/tasks.md` is `@tanzhongyan`, the last match for `workers/src/index.ts`, `src/features/ghost-rooms/server/router.ts` and `.kiro/specs/ghost-rooms/tasks.md` is `@tanzhongyan`, the last match for `src/app/api/internal/powerups/void/route.ts` is `@weishenl`, and the `pull_request` rule has `require_code_owner_review: true` and `required_approving_review_count: 1`
  - Proof: `bun run test:unit scripts/ownership.test.ts`
  - _Requirements: 1.10, 4.1, 4.2, 4.3, 5.1, 5.2_
  - Done in the repo; the repository admin still applies `.github/rulesets/main.json` on GitHub.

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

- [x] 11. (BE) Routers use the contract schemas
  - Files: modify `src/features/daily-dig/server/router.ts`, `src/features/ad-bounties/server/{ads-router,votes-router,admin-router}.ts`, `src/features/points/server/router.ts` and `src/features/feedback/server/router.ts`; create the planned `src/server/api/contract.test.ts` and `src/server/api/contract-types.test.ts`
  - Produces: every browser-facing procedure of `daily`, `ads`, `votes`, `points`, `admin` and `feedback` uses `.input()` and `.output()` from `routeContract`; the two drift tests of the design, with `contract.test.ts` skipping only the `example.` prefix. The `rooms` router switches in task 26
  - Proof: `make verify`
  - _Requirements: 1.7, 1.8, 1.9_

- [x] 12. (Room) Worker import boundary
  - Files: create the planned `.ast-grep/rules/boundary-workers-contract-only.yml` and its test under `.ast-grep/tests/`; the workers tsconfig maps `@repo/shared/*`
  - Produces: `make anti-slop` fails when a file under `workers/` imports `src/`, `~/server/**` or `~/features/**`
  - Proof: `make anti-slop`
  - _Requirements: 1.10_

- [ ] 13. (Both) Integration checkpoints (open: parent of the owner steps below)
  - Each sub-task runs once per spec. Its owner records the result in `.kiro/log.md` and the status in `.kiro/specs/TRACKER.md`. A failing checkpoint blocks new tickets in that spec until its owner fixes it.
  - _Requirements: 5.3, 5.4, 5.5, 6.1, 6.2_

- [x] 13.1 (Both) C1 contract merged
  - Files: `.kiro/log.md`, `.kiro/specs/TRACKER.md`
  - Produces: the spec's schemas and fixtures on `main`, with the fixture tests green; run by the contract pull request's author
  - Proof: `bun run test:unit packages/shared/contract`
  - _Requirements: 5.4, 6.1, 6.2_

- [x] 13.2 (FE) C2 frontend on fakes
  - Files: `.kiro/log.md`, `.kiro/specs/TRACKER.md`
  - Produces: the spec's screens run on the Fake_Backend in Storybook and e2e, with `make mock-rooms` running in another terminal; run by the Room_Owner
  - Proof: `make stories-build e2e`
  - _Requirements: 5.4, 6.1, 6.2_

- [x] 13.3 (Both) C3 backend on the contract
  - Files: `.kiro/log.md`, `.kiro/specs/TRACKER.md`
  - Produces: routes and `workers/` pass the contract tests; run by the Backend_Owner for routes and the Room_Owner for `workers/`
  - Proof: `make verify`
  - _Requirements: 5.5, 6.1, 6.2_

- [ ] 13.4 (Both) C4 local end to end, owner step (open: owner step; needs a two-browser `make dev-all` run)
  - Files: `.kiro/log.md`, `.kiro/specs/TRACKER.md`
  - Owner step, no Proof: both owners run `make dev-all`, play one room match in two browsers, one daily run and one Request vote, then record the result
  - _Requirements: 5.3, 6.1, 6.2_

- [ ] 13.5 (Both) C5 preview, owner step (open: owner step; needs the preview-checks run)
  - Files: `.kiro/log.md`, `.kiro/specs/TRACKER.md`
  - Owner step, no Proof: both owners read the `preview-checks.yml` run on the pull request against the Vercel and Worker previews, then record the result
  - _Requirements: 6.1, 6.2_

- [x] 14. (Both) Remove the Supabase-shaped ghost-rooms code
  - Files, deleted (transport and host-authority code the Room Durable Object and the ghost-rooms frontend plan replace): `src/features/ghost-rooms/schemas/messages.ts` and `messages.test.ts`; `realtime/{channel,room-channel,lobby-channel,room-session,host-controller,drawer-controller,player-controller,topics}.ts` and their tests; `testing/fake-channel.ts`, `testing/fake-channel.test.ts`, `testing/fixtures.ts`, `testing/arbitraries.ts`
  - Files, deleted (logic that `packages/shared/contract/match/` and the Room Durable Object own): `lib/{fuse,turn-order,rarity-bonus,standings,match-end,match-state,election,profanity,themes,card,slots,start-rules,grace}.ts` and their tests
  - Files, kept and modified: `lib/throttle.ts` keeps `createRateGate`, loses `GATES` and reads its intervals from the contract rates; `lib/throttle.test.ts` follows. `lib/handle.ts`, `lib/sync-strokes.ts`, `realtime/clock.ts` and `testing/fake-clock.ts` stay as they are
  - Files, rewritten: `src/features/ghost-rooms/index.ts` exports only the kept modules; `purity.test.ts` checks those exports
  - Produces: no file in `src/features/ghost-rooms/` imports a deleted module; the ghost-rooms frontend F1 and F3 build the transport and session store on `@repo/shared/contract`
  - Proof: `make verify`
  - _Requirements: 1.7, 2.1_

- [x] 15. (BE) Match logic barrel
  - Files: modify `packages/shared/contract/index.ts` to export `match/`; extend `packages/shared/contract/index.test.ts`
  - Consumes, from ghost-rooms `tasks.md`: task 2 (`fuseMs`, `nextHolder`, `roomBonus`, `applyTurnResult`), task 3 (`unusedClasses`, `pickNextTheme`, `nextCategory`), task 4 (`decideSubmit`), task 5 (`rankStandings`, `evaluateEnd`, `electHost`, `filterText`)
  - Produces: all twelve functions at `@repo/shared/contract`; `index.test.ts` imports the barrel and fails when any public name of the design's layout table is missing or a `match/` name is not a function
  - Proof: `bun run test:unit packages/shared/contract/index.test.ts`
  - _Requirements: 1.6, 1.7_

- [x] 16. (BE) Backend handoff checklist
  - Files: `.kiro/specs/fe-be-contract/tasks-backend.md` (authoritative ordered list for Weishen), `.kiro/specs/sponsor-and-cosmetics/tasks-backend.md`, `.kiro/specs/ad-bounties/tasks-backend.md`, `.kiro/specs/platform/tasks-backend.md`
  - Produces: every server, Worker and database item the frontend now depends on, with files and proof commands
  - Owner step: Weishen reads the file at C1 and confirms or amends K1 to K3 and K11 to K14
  - Done in the contract handoff commit; the owner confirms.

- [x] 17. (FE) Swap every fixture port to tRPC and the Worker
  - Each sub-task follows `port-swap.md`: write `create<Name>TrpcPort(client)` next to the Fixture_Port, test it with `routeFixtures` through a fake client, switch the one factory call, and delete the Fixture_Port when no story or test imports it
  - _Requirements: 3.7, 8.1, 8.2, 8.3, 8.4_

- [x] 17.1 (FE) DailyRunPort
  - Files: create `src/features/daily-dig/run/trpc-port.ts`, `trpc-port.test.ts`; modify `src/features/daily-dig/components/daily-page.tsx`
  - Needs: `tasks-backend.md` B4, task 19.6
  - Proof: `bun run test:unit src/features/daily-dig/run/trpc-port.test.ts`

- [x] 17.2 (FE) RoomDirectory
  - Files: create `src/features/ghost-rooms/realtime/trpc-room-directory.ts`, `trpc-room-directory.test.ts`; modify `src/features/ghost-rooms/hooks/browser-channels.ts`
  - Needs: ghost-rooms task 9
  - Produces: `create` maps `public_rooms_full` to its own error so the screen can offer a private room (ghost-rooms); `createHttpRoomDirectory` stays only for e2e against the mock room server
  - Proof: `bun run test:unit src/features/ghost-rooms/realtime/trpc-room-directory.test.ts`

- [x] 17.3 (FE) RequestsPort
  - Files: create `src/features/ad-bounties/lib/trpc-port.ts`, `trpc-port.test.ts`; modify `src/features/ad-bounties/hooks/use-requests-port.ts`, `src/features/ad-bounties/types.ts`
  - Needs: `tasks-backend.md` B5 and B6, task 19.7
  - Proof: `bun run test:unit src/features/ad-bounties/lib/trpc-port.test.ts`

- [x] 17.4 (FE) ShopPort
  - Files: create `src/features/shop/trpc-ports.ts`, `trpc-ports.test.ts`; modify `src/features/shop/ports-provider.tsx`
  - Needs: sponsor-and-cosmetics S4, power-ups backend B4
  - Proof: `bun run test:unit src/features/shop/trpc-ports.test.ts`

- [x] 17.5 (FE) ProfilePort
  - Files: modify `src/features/shop/trpc-ports.ts`, `trpc-ports.test.ts`
  - Needs: sponsor-and-cosmetics S5
  - Produces: `me` from `profile.me`, `history` from `daily.history`, `streak` from `daily.summary` of the latest played date
  - Proof: `bun run test:unit src/features/shop/trpc-ports.test.ts`

- [x] 18. (FE) Spike S1 benchmark and bundle check
  - Files: `src/features/doodle-recognition/benchmark.ts`, `src/features/doodle-recognition/components/s1-benchmark.tsx`, `src/app/dev/s1/page.tsx`, `DEVELOPMENT.md`
  - Produces: a dev-only `/dev/s1` page (404 in production) that tallies top-3 hits, model size and median and p95 inference time through the public recogniser; the "Spike S1 procedure" in `DEVELOPMENT.md`
  - Proof: `bun run test:unit src/features/doodle-recognition/benchmark.test.ts`, and `make build` with no TF.js in any route's first-load chunks
  - The real-device run against the pass bars is still open (T1b).

- [x] 19. (Both) Contract additions from the other specs
  - Each sub-task is one contract pull request that registers its specs' routes and messages as design "Route table" lists them, with one fixture per new output or message
  - _Requirements: 1.1, 1.3, 2.7, 3.1, 3.4, 7.1, 7.2, 7.3_

- [x] 19.2 (Both) Register power-ups
  - Files: create `packages/shared/contract/fixtures/purchase-proof.ts`; modify `room-messages.ts`, `room-messages.protocol.json`, `errors.ts`, `api/routes.ts`, `fixtures/routes.ts`, `fixtures/messages.ts`
  - Needs: power-ups backend B1 (`power-ups.ts` and `api/power-ups.ts` with the proof functions and route schemas)
  - Produces: `powerups.list`, `powerups.buy`, `powerups.use` in `routeContract`; the `power_up`, `power_up_applied` and `power_up_rejected` messages; the app codes `power_up_not_allowed`, `power_up_limit`, `power_up_daily_limit`, `held_limit` and `round_closed`; `usesLeftToday` on the `powerups.list` output; `turnIdSchema`; one secret, claims object and token in `fixtures/purchase-proof.ts`
  - Proof: `bun run test:unit packages/shared/contract`
  - Done: power-ups backend B1 was built here, since it is contract-only. `turnIdSchema` sits in `room-state.ts`; `PROTOCOL_VERSION` stays 1 because no client has shipped.

- [x] 19.3 (Both) Sponsor and flags
  - Files: create `packages/shared/contract/api/sponsor.ts`, `api/flags.ts`; modify `api/routes.ts`, `errors.ts` (`feature_disabled`), `fixtures/routes.ts`
  - Needs: sponsor-and-cosmetics S1 (the cosmetics shapes and `not_for_sale`), payments-provider-port and feature-flags designs
  - Produces: `sponsor.checkout` input `{ tier, ageConfirmed: z.literal(true) }`, so a call without the age tick fails the schema (S67)
  - Proof: `bun run test:unit packages/shared/contract`
  - Done: `SPONSOR_TIER_IDS`, `sponsorTierViewSchema`, the `sponsor.tiers` and `sponsor.checkout` shapes, `FLAG_REGISTRY` (the feature-flags registry, both safe-off) and `flagsSchema`. `SponsorTierView.cosmetic` uses today's `cosmeticSchema`; sponsor-and-cosmetics S1 (rarities, Obtain, `not_for_sale`) is still open and updates it in place.

- [x] 19.4 (Both) Rooms: cap, admin endpoints, Worker bodies
  - Files: modify `packages/shared/contract/rates.ts` (`PUBLIC_ROOMS_MAX`), `api/rooms.ts` (`roomInitBodySchema`, `roomKickBodySchema`, `lobbyCardsResponseSchema`, `adminRoomViewSchema`), `room-state.ts` (`name` on the lobby card and the snapshot), `errors.ts` (`public_rooms_full`, `room_closed`, close codes `kicked` and `room_closed`), `fixtures/routes.ts`, `fixtures/messages.ts`
  - Needs: ghost-rooms task 1 (`ROOM_NAMES`, room name on the card), room-realtime-do design (the room view)
  - Proof: `bun run test:unit packages/shared/contract`
  - Done: also `roomNameSchema` (18 characters), `roomInitResponseSchema`, `roomInitConflictSchema` (`room_exists` or `public_rooms_full`) and `workerBodyFixtures`. `name` and `powerUpUsed` are in room state from the first protocol file, so ghost-rooms task 1 only adds `ROOM_NAMES` and needs no version bump.

- [x] 19.6 (Both) Daily: run mark and schedule override
  - Files: modify `packages/shared/contract/api/daily.ts`, `api/admin.ts`, `api/routes.ts`, `fixtures/routes.ts`
  - Needs: daily-dig design (summary and history shapes, override rule), power-ups design (`assisted` and `powerUp` per round)
  - Proof: `bun run test:unit packages/shared/contract`
  - Done: `assisted` on the summary and each history row, `powerUp` per summary round; `admin.daily.schedule`, `admin.daily.override` and `admin.daily.clearOverride` with `scheduleDaySchema` (`source` is `rotation` or `override`) and a 121-day read window (admin-console Requirement 2.1). The override schema checks 7 distinct ids; `validDay` in daily-dig checks the shared-class rule on the server. The admin limit class stays `read`/`write` until admin-access backend task 1 adds `admin`.

- [x] 19.7 (Both) Requests: prizes, admin list, vote side
  - Files: modify `packages/shared/contract/api/requests.ts`, `api/admin.ts`, `api/routes.ts`, `fixtures/routes.ts`
  - Needs: ad-bounties design (prizes per A32, OpenSkill pairing, the one-side rule of A7)
  - Proof: `bun run test:unit packages/shared/contract`
  - Done: `requestPrizesSchema` and the ad-bounties constants; `prizes` replaces `rewardCosmeticId` on the Request and the seed input, `place` replaces it on a pinned drawing; `admin.requests.list` (`pageSchema(requestRowSchema)`), `admin.requests.get` (`requestDetailSchema`) and `admin.requests.updateDraft` (the seed rules plus `campaignId`). The vote side needs no wire change: `votes.cast` stays `{ campaignId, winnerId, loserId }` and the server recomputes the side with `duelSides`.

- [x] 19.8 (Both) Economy constants
  - Files: create `packages/shared/contract/economy.ts`, `economy.test.ts`; export them from `packages/shared/contract/index.ts`
  - Needs: none
  - Produces: `DAILY_POINTS_CAP` (1000), `ROOM_POINTS_RATE` (10), `ROOM_WIN_BONUS` (25), `ROOM_POINTS_DAILY_MAX` (300), `VOTE_POINTS` (2), `VOTE_POINTS_DAILY_MAX` (40), `POWERUP_DAILY_USES_MAX` (3), `POWERUP_HELD_MAX` (10), each with a one-line reason comment (A21, A33 to A35); the test pins each value and checks that `ROOM_POINTS_DAILY_MAX` and `VOTE_POINTS_DAILY_MAX` are each below `DAILY_POINTS_CAP`
  - Proof: `bun run test:unit packages/shared/contract`

- [x] 19.9 (Both) Account: guest merge
  - Files: create `packages/shared/contract/api/account.ts`; modify `api/routes.ts`, `errors.ts` (`guest_token_invalid`), `fixtures/routes.ts`
  - Needs: app-shell-and-comfort design "Guest merge"
  - Produces: `account.mergeGuest` in `routeContract` (linked, `write`): input `{ guestToken: string, 1 to 4096 characters }`, output `{ merged: boolean, points: int >= 0, items: int >= 0 }`; app code `guest_token_invalid` (`BAD_REQUEST`); one output fixture
  - Proof: `bun run test:unit packages/shared/contract`

- [x] 20. (Both) Check that `CONFIRM_CONFIDENCE_MIN` is gone
  - Needs: recognition-and-confirm task 7, which deletes the constant from `rates.ts` and from every importer, including `mock-room.ts`
  - Files: none; this ticket is the contract owners' review of that pull request
  - Proof: `! git grep -n CONFIRM_CONFIDENCE_MIN -- src packages scripts workers`
  - _Requirements: 1.5_

- [x] 24. (BE) `flags` route
  - Files: create `src/features/shop/server/flags-router.ts`, `flags-router.test.ts`; modify `src/features/shop/server/flag.ts`, `src/server/api/root.ts`
  - Needs: task 19.3, feature-flags Requirement 1
  - Produces: public `flags.get` with `{ cosmetics_shop, sponsor_page }` from the feature-flags reader
  - Proof: `bun run test:unit src/features/shop/server/flags-router.test.ts`
  - _Requirements: 7.2, 9.1, 9.4_
  - Done: `readFlags` in `flag.ts` reads every `FLAG_REGISTRY` name from `FEATURE_FLAGS_OVERRIDE` with the existing fallback (off in production, on elsewhere); feature-flags F8 swaps it for `isFeatureEnabled` behind the same call.

- [x] 26. (Room) Worker client
  - Files: create `src/server/worker-client.ts`, `src/server/worker-client.test.ts`; modify `src/shared/config/env.js` (`WORKER_URL`, `WORKER_SECRET`)
  - Produces: the one Worker client, `workerClient.initRoom` and `lobbyCards` with `WORKER_SECRET_HEADER` and contract bodies, mapping a 409 `public_rooms_full` to a typed result. ghost-rooms task 9 builds `rooms.create` and `rooms.lookup` on it; admin-console B5 adds `roomView`, `closeRoom` and `kickPlayer`
  - Proof: `bun run test:unit src/server/worker-client.test.ts`
  - _Requirements: 7.4, 9.4_

- [x] 27. (BE) Local Supabase auth
  - Files: modify `supabase/config.toml`, `.env.example` (`SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`, `_SECRET`, and the Discord pair); create `scripts/supabase-config.test.ts`
  - Produces: the settings of design "Local development": anonymous sign-in, manual linking, Google and Discord through `env()`, TOTP enrol and verify, `[realtime] enabled = false`
  - Proof: `bun run test:unit scripts/supabase-config.test.ts`
  - _Requirements: 10.1, 10.2_

- [x] 28. (Room) `make dev-all`
  - Files: create `scripts/dev-all.ts`, `scripts/dev-all.test.ts`; modify `Makefile` (`dev-all` in `.PHONY`)
  - Produces: starts local Supabase, waits for its health check, runs `make db-migrate` against it, then runs `make workers-dev` and `make dev` with prefixed output; one Ctrl-C stops all; a missing `workers/.dev.vars` prints the one-line fix and exits 1
  - Proof: `bun run test:unit scripts/dev-all.test.ts` (the process plan and the missing-file exit, with the spawner faked)
  - _Requirements: 10.3, 10.5_

- [x] 29. (BE) Remove Supabase Realtime
  - Files: delete `supabase/migrations/20261126094711_ghost_room_realtime_channels.sql` and `supabase/smoke/realtime-smoke.mjs`; modify `Makefile` (drop `smoke-realtime`), the knip globs in `package.json`
  - Before deleting: run `supabase migration list --linked`. If the hosted project applied the migration, drop its two policies on `realtime.messages` there and run `supabase migration repair --status reverted 20261126094711`
  - Proof: `! git grep -n -e "realtime.messages" -e "smoke-realtime" -e "realtime-smoke" -- supabase Makefile package.json scripts src`
  - _Requirements: 10.7_

- [x] 30. (Both) Delete unused fixtures
  - Files: delete each Fixture_Port and fixture file that no story or test imports after task 17, including `src/features/daily-dig/run/fixtures.ts` parts the stories no longer use
  - Proof: `make knip`
  - _Requirements: 3.7, 8.4_
  - Done 2026-12-02: `make knip` reports no unused file or export; every fixture is still used by stories, tests or the `NEXT_PUBLIC_FIXTURE_PORTS` e2e-on-fakes mode, so nothing was deleted.

- [x] 31. (Both) Document the local game
  - Files: modify `DEVELOPMENT.md` (a "Local game" section: `make dev-all`, provider secrets, `workers/.dev.vars`, local admin TOTP enrolment, which database the tests use), `.env.example`
  - Proof: `make policy`
  - _Requirements: 10.4, 10.6_
