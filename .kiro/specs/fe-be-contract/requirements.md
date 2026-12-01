# Requirements Document

## Introduction

This spec defines the contract that lets the two builders work in parallel with agents and then converge. The contract is one shared package of Zod schemas and types, the WebSocket message protocol with a version, fixtures with a fake backend, directory ownership in CODEOWNERS, a ticket index split by side, and integration checkpoints. It also covers the switch from fixtures to real routes, the routers no other spec builds, and the local stack that runs a full game on one machine.

Every other spec links here instead of repeating these rules.

Related specs: [room-realtime-do](../room-realtime-do/requirements.md) (the Worker and the room protocol), [room-settings-and-rules](../room-settings-and-rules/requirements.md) (the settings schema), [platform](../platform/requirements.md) (procedure levels, limits, schema and deploy).

## Glossary

- **Contract_Package**: The folder `packages/shared/contract/`.
- **Protocol_Version**: The integer constant `PROTOCOL_VERSION` in the Contract_Package.
- **Fake_Backend**: The fixtures, `callerAs` test callers, the `ChannelLike` double and the mock room server that let the frontend run with no server.
- **Backend_Owner**: Weishen, GitHub handle `@weishenl`. Owns the schema, payments, the admin routers and the non-room routers (decision A20).
- **Room_Owner**: Zhong Yan, GitHub handle `@tanzhongyan`. Owns the Worker, the Durable Objects, the `rooms` router, the match result route and all room code, plus the frontend (decision A20).
- **Fixture_Port**: A port implementation that answers from fixtures: `createFixtureRunPort`, `createFixturePorts`, `createFixtureRequestsPort` and `createHttpRoomDirectory` against the mock room server.
- **Route_Table**: The `routeContract` map in `packages/shared/contract/api/routes.ts` and its reading copy in design "Route table".
- **Checkpoint**: A named integration point in the table of Requirement 6.

## Requirements

### Requirement 1: One contract package

**User Story:** As either owner, I want one place for shared shapes, so that the two sides cannot drift apart.

#### Acceptance Criteria

1. THE Contract_Package SHALL hold the Zod schemas for room settings, strokes, room WebSocket messages, tRPC input and output shapes that cross the browser boundary, Worker endpoint bodies, the purchase proof payload, and the error code lists.
2. THE Contract_Package SHALL import only `zod` and other files inside `packages/shared/`.
3. THE Contract_Package SHALL export every named rate constant that both sides read, including `PUBLIC_ROOMS_MAX` (decision A30).
4. THE Contract_Package SHALL export the fixed prompt data module of [daily-dig](../daily-dig/requirements.md), `TIER_METRES`, `TIER_ROOM_BONUS`, `ROOM_CATEGORY_MIN_UNUSED`, `CLASS_MIN_RECOGNISED_RATE`, `ROOM_NAMES`, `seededRandom` and the model label list. The daily rotation stays server code in daily-dig.
5. THE Contract_Package SHALL hold no confidence threshold; `CONFIRM_CONFIDENCE_MIN` SHALL not exist anywhere in the repository (decision S60).
6. THE Contract_Package SHALL export the pure match functions of ghost-rooms and the Room_Machine of room-realtime-do, with no I/O, so the Room Durable Object and the mock room server run one implementation.
7. WHEN a browser or Worker module needs a shared shape, THE module SHALL import it from the Contract_Package and define no copy.
8. THE `src/server/api/root.ts` SHALL export the `AppRouter` type, and the frontend SHALL import tRPC types from `~/trpc/react` only.
9. THE `make verify` gate SHALL fail IF a route's runtime Zod schema and the Contract_Package type disagree.
10. THE Worker folder `workers/` SHALL be registered in `scripts/repo-policy.json` and SHALL import only the Contract_Package, `jose` and Cloudflare types, never `src/`, `~/server/**` or `~/features/**`.

### Requirement 2: WebSocket protocol and versioning

**User Story:** As a developer, I want a typed, versioned message set, so that an old browser tab cannot corrupt a room.

#### Acceptance Criteria

1. THE Contract_Package SHALL define client-to-server, server-to-client and lobby messages as Zod discriminated unions keyed on `type`.
2. THE Contract_Package SHALL define `PROTOCOL_VERSION` as an integer, starting at 1.
3. WHEN a client connects, THE Worker SHALL send a `hello` message containing `PROTOCOL_VERSION`, and the client SHALL show an "update the page" screen WHEN the versions differ.
4. WHEN a message shape changes in a way old clients cannot parse, THE author SHALL bump `PROTOCOL_VERSION` in the same pull request.
5. FOR ALL valid messages, serialising to JSON then parsing with the Contract_Package schema SHALL produce an equal message (round-trip property).
6. IF a message fails schema validation, THEN THE receiver SHALL drop the message and count it, and not throw.
7. THE client-to-server union SHALL include `submit` (`{ turnId, label, confidence }`) and `power_up` (`{ turnId, proof }`); THE server-to-client union SHALL include `submit_rejected`, `turn_result` with Outcome `confirmed` or `timed_out`, `power_up_applied` and `power_up_rejected`, with the names and reject reasons of the [power-ups](../power-ups/requirements.md) design.
8. Neither union SHALL hold a pick-phase, pick or "none of these" message.

### Requirement 3: Fake backend and fixtures

**User Story:** As the frontend builder, I want to build screens without the backend running, so that I am never blocked on the Worker or a migration.

#### Acceptance Criteria

1. THE Contract_Package SHALL include one fixture per Route_Table output and one per WebSocket message type, each parsed by its schema in a test.
2. THE repository SHALL provide a `ChannelLike` double that replays a scripted room match from fixtures.
3. THE repository SHALL provide a fake recogniser that implements `recognizeDoodle` and `preloadRecognizer`.
4. WHEN a pillar's backend ticket merges, THE matching fixtures SHALL already exist in the Contract_Package.
5. THE Storybook stories SHALL use the Fake_Backend only.
6. THE fixtures for `ads.list` and `votes.duel` SHALL include a Request with a reference picture (`referenceImage` as `{ url, alt }`), a Request with a description only, a Request with a requester name and one without, and a description of exactly 140 characters.
7. WHEN no test or story imports a fixture file or Fixture_Port any more, THE file SHALL be deleted.

### Requirement 4: Ownership by directory

**User Story:** As either owner, I want to know who reviews what, so that pull requests are not stuck and files are not owned twice.

#### Acceptance Criteria

1. THE `.github/CODEOWNERS` SHALL assign directories to owners as in the ownership table below, using `@weishenl` for the Backend_Owner and `@tanzhongyan` for the Room_Owner.
2. WHEN a pull request touches the Contract_Package, THE `.github/CODEOWNERS` SHALL require review from both owners.
3. THE branches SHALL be named `fe/<topic>` and `be/<topic>` and SHALL merge to `main` through pull requests.
4. WHEN a ticket needs a contract change, THE contract change SHALL merge first as its own pull request.

| Path                                                                                                                                                                                                                      | Owner         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `packages/shared/contract/`                                                                                                                                                                                               | Both          |
| `src/server/**`, `src/features/*/server` (except ghost-rooms), `src/server/db/schema.ts`, `drizzle/`, `supabase/`, `src/app/api/internal/powerups/`                                                                       | Backend_Owner |
| `workers/`, `src/features/ghost-rooms/`, `src/app/api/internal/rooms/`, `scripts/mock-room-server.ts`                                                                                                                     | Room_Owner    |
| `src/app/**` (except `api/internal/rooms` and `api/internal/powerups`), `src/features/*/components`, `src/features/doodle-recognition/`, `src/features/canvas-engine/`, `src/shared/components/**`, `e2e/`, `.storybook/` | Room_Owner    |
| `.kiro/specs/<spec>/tasks.md`, `tasks-backend.md`                                                                                                                                                                         | Backend_Owner |
| `.kiro/specs/<spec>/tasks-frontend.md`, `.kiro/specs/ghost-rooms/`, `.kiro/specs/room-realtime-do/`                                                                                                                       | Room_Owner    |

### Requirement 5: Ticket index and merge order

**User Story:** As an agent, I want a ticket index that says what to do first, so that I do not start a ticket whose inputs are missing.

#### Acceptance Criteria

1. THE `.kiro/specs/TRACKER.md` SHALL hold one build-order list naming each spec's backend and frontend tickets with their dependencies.
2. THE build order SHALL be: repo-cleanup and fe-be-contract; schema and auth changes; room-realtime-do and recognition-and-confirm; payments-provider-port and feature-flags; power-ups, sponsor-and-cosmetics and adblock-monetisation; admin-access then admin-console.
3. WHEN a ticket reads or writes contract items, THE ticket SHALL name them.
4. THE frontend ticket of a spec SHALL start after the contract pull request and fixtures for that spec merge, and SHALL not wait for the backend ticket.
5. A ticket SHALL not edit files its owner does not own in Requirement 4, except contract files reviewed by both.

### Requirement 6: Integration checkpoints

**User Story:** As the team, I want fixed points where the two sides meet, so that integration problems appear early.

#### Acceptance Criteria

1. WHEN both sides finish a checkpoint, THE owner named for it in the table below SHALL run its check and record the result in `.kiro/log.md`.
2. IF a checkpoint check fails, THEN THE owner of the failing side SHALL fix it before new tickets start in that spec.

| Checkpoint             | Meaning                                           | Check                                                   | Owner                                               |
| ---------------------- | ------------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------- |
| C1 Contract merged     | Schemas and fixtures for a spec are on `main`     | Fixture tests pass                                      | Author of the contract pull request                 |
| C2 Frontend on fakes   | Screens run on the Fake_Backend                   | Storybook and `make e2e` on fakes                       | Room_Owner                                          |
| C3 Backend on contract | Worker and routes pass contract tests             | `make verify`, including `workers/`                     | Backend_Owner for routes, Room_Owner for `workers/` |
| C4 Local end to end    | Real Worker, local Supabase and the app together  | `make dev-all`, then one match, one daily run, one vote | Both                                                |
| C5 Preview             | Preview deployment on Vercel and a Worker preview | Preview checks workflow                                 | Both                                                |

### Requirement 7: Route coverage

**User Story:** As a spec writer, I want every route my spec needs to exist in one table, so that the frontend and backend build the same procedure.

#### Acceptance Criteria

1. THE Route_Table SHALL hold every browser-facing procedure that any spec names, with its kind, level, limit class, input and output.
2. THE Route_Table SHALL hold the `cosmetics.*`, `profile.*`, `powerups.*`, `sponsor.*`, `account.mergeGuest`, `flags.get` and admin console procedures listed in design "Route table".
3. WHEN a spec's design changes a procedure name or shape, THE contract pull request for that spec SHALL update design "Route table" and "Error codes" in the same pull request.
4. THE `appRouter` SHALL register every Route_Table key and no browser-facing procedure outside it, and `contract.test.ts` SHALL fail otherwise.
5. THE Route_Table SHALL hold no `rooms.recordMatch` and no `points.spend` (decisions A23, A24).

### Requirement 8: Real routes behind every port

**User Story:** As a player, I want every screen to use the real server, so that my progress is saved.

#### Acceptance Criteria

1. THE app SHALL build `DailyRunPort`, `RoomDirectory`, `RequestsPort`, `ShopPort` and `ProfilePort` from tRPC adapters in every page outside Storybook and tests.
2. EACH tRPC adapter SHALL keep its port interface unchanged and map contract outputs exactly as `port-swap.md` says.
3. EACH tRPC adapter SHALL raise errors that carry the contract `appCode`.
4. WHEN the swap of a port merges, THE Fixture_Port it replaces SHALL be deleted unless a story or test still imports it (Requirement 3.7).

### Requirement 9: Routers no other spec builds

**User Story:** As the frontend builder, I want every screen backed by a real route, so that no screen stays on fixtures.

#### Acceptance Criteria

1. THE app SHALL register a public `flags.get` procedure that returns the feature-flags reader's values; this spec builds it.
2. THE `cosmetics`, `sponsor`, `profile`, `powerups` and `admin` routers SHALL come from the tickets of sponsor-and-cosmetics, power-ups, admin-access and admin-console, and this spec SHALL only list them in the Route_Table.
3. EACH router SHALL filter every user-owned read and write by `ctx.ownerId`, and a database test SHALL prove that a second player cannot read or change the first player's rows.
4. EACH router SHALL call `.input()` and `.output()` with the Route_Table schema objects.

### Requirement 10: Local game on one machine

**User Story:** As a builder, I want one command that starts a playable game locally, so that C4 needs no cloud account.

#### Acceptance Criteria

1. THE `supabase/config.toml` SHALL enable anonymous sign-in, manual identity linking, the Google and Discord providers with secrets read through `env()`, and TOTP multi-factor enrolment and verification.
2. THE `supabase/config.toml` SHALL set `[realtime] enabled = false`.
3. THE `make dev-all` target SHALL start local Supabase, apply the Drizzle migrations to it, start `wrangler dev` for `workers/` and start the Next.js dev server, and SHALL stop all three on Ctrl-C.
4. WHEN `make dev-all` runs with a filled `.env` and `workers/.dev.vars`, THE developer SHALL be able to play a daily round, a room match with two browsers and a Request vote with no cloud service.
5. THE tests SHALL keep using compose Postgres (`compose.yaml`) for `*.db.test.ts`, never local Supabase.
6. THE `DEVELOPMENT.md` SHALL document `make dev-all`, the provider secrets, `workers/.dev.vars`, and the TOTP enrolment for a local admin.
7. THE repository SHALL hold no Supabase Realtime migration and no `supabase/smoke/realtime-smoke.mjs` (room-realtime-do Requirement 7.1).

## Open questions

1. Who owns the admin console UI? Recommended default: Zhong Yan builds the screens and Weishen builds the admin routes.
2. Should admin console procedures be nested (`admin.users.lookup`) or flat (`admin.lookupUser`)? Recommended default: nested by screen for every new route, as admin-console design picks; the existing flat Request routes (`admin.seedCampaign`, `admin.advanceCampaign`, `admin.approveAd`, `admin.rejectAd`, `admin.hideAd`, `admin.reviewReports`, `admin.themeFailRates`) keep their names.
