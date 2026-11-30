# Requirements Document

## Introduction

This spec defines the contract that lets the Frontend_Owner and the Backend_Owner build in parallel with agents and then converge. The contract is one shared package of Zod schemas and types, the WebSocket message protocol with a version, fixtures with a fake backend, directory ownership in CODEOWNERS, a ticket index split by side, and integration checkpoints.

Written as docs only. Every other new spec links here instead of repeating these rules.

Related specs: [room-realtime-do](../room-realtime-do/requirements.md) (the protocol), [room-settings-and-rules](../room-settings-and-rules/requirements.md) (the settings schema), [platform](../platform/requirements.md) (tRPC route list).

## Glossary

- **Contract_Package**: The folder `packages/shared/contract/`.
- **Protocol_Version**: The integer constant `PROTOCOL_VERSION` in the Contract_Package.
- **Fake_Backend**: The set of fixtures, `callerAs` test callers and a `ChannelLike` double that let the frontend run with no server.
- **Backend_Owner**: Weishen, GitHub handle `@weishenl`.
- **Frontend_Owner**: Zhong Yan, GitHub handle `@tanzhongyan`.
- **Checkpoint**: A named integration point in the table of Requirement 6.

## Requirements

### Requirement 1: One contract package

**User Story:** As either owner, I want one place for shared shapes, so that the two sides cannot drift apart.

#### Acceptance Criteria

1. THE Contract_Package SHALL hold the Zod schemas for room settings, strokes, room WebSocket messages, tRPC input and output shapes that cross the browser boundary, and the error code list.
2. THE Contract_Package SHALL import only `zod` and other files inside `packages/shared/`.
3. THE Contract_Package SHALL export every named rate constant that both sides read (stroke batch interval, guess broadcast interval, inference interval).
4. THE Contract_Package SHALL export the fixed prompt data module (themes, classes, tiers, `DAILY_THEME_ORDER`, `SPOOKY_THEME_ORDER` and `WILDCARD_THEME_IDS`), `TIER_METRES`, `TIER_ROOM_BONUS`, `ROOM_CATEGORY_MIN_UNUSED`, `CLASS_MIN_RECOGNISED_RATE`, `CONFIRM_CONFIDENCE_MIN` and the model label list (see [recognition-and-confirm](../recognition-and-confirm/requirements.md) Requirement 4 and [daily-dig](../daily-dig/requirements.md) Requirement 2).
5. THE Contract_Package SHALL export the pure theme selector (`tierOf`, `unusedClasses`, `pickNextTheme`), hearts, turn-order and rules functions that the Room Durable Object and the app both call, with no I/O, and the Room Durable Object SHALL import the prompt data from the Contract_Package and read no database for it.
6. WHEN a browser or Worker module needs a shared shape, THE module SHALL import it from the Contract_Package and define no copy.
7. THE `src/server/api/root.ts` SHALL export the `AppRouter` type, and the frontend SHALL import tRPC types from `~/trpc/react` only.
8. THE `make verify` gate SHALL fail IF a route's runtime Zod schema and the Contract_Package type disagree.
9. THE Worker folder `workers/` SHALL be registered in `scripts/repo-policy.json` and SHALL import only from the Contract_Package, never from `src/`, `~/server/**` or `~/features/**`.

### Requirement 2: WebSocket protocol and versioning

**User Story:** As a developer, I want a typed, versioned message set, so that an old browser tab cannot corrupt a room.

#### Acceptance Criteria

1. THE Contract_Package SHALL define client-to-server and server-to-client messages as two Zod discriminated unions keyed on `type`.
2. THE Contract_Package SHALL define `PROTOCOL_VERSION` as an integer, starting at 1.
3. WHEN a client connects, THE Worker SHALL send a `hello` message containing `PROTOCOL_VERSION`, and the client SHALL show an "update the page" screen WHEN the versions differ.
4. WHEN a message shape changes in a way old clients cannot parse, THE author SHALL bump `PROTOCOL_VERSION` in the same pull request.
5. FOR ALL valid messages, serialising to JSON then parsing with the Contract_Package schema SHALL produce an equal message (round-trip property).
6. IF a message fails schema validation, THEN THE receiver SHALL drop the message and count it, and not throw.
7. THE client-to-server union SHALL include `submit` (`{ turnId, label, confidence }`) and THE server-to-client union SHALL include `submit_rejected` (`{ turnId, reason: "off_theme" }`) and `turn_result` with an Outcome of `confirmed` or `timed_out`, and neither union SHALL hold a pick-phase, pick or "none of these" message (room-realtime-do Requirement 1.13).

### Requirement 3: Fake backend and fixtures

**User Story:** As the Frontend_Owner, I want to build screens without the backend running, so that I am never blocked on the Worker or a migration.

#### Acceptance Criteria

1. THE Contract_Package SHALL include one fixture per tRPC route output and one per WebSocket message type, each parsed by its schema in a test.
2. THE repository SHALL provide a `ChannelLike` double that replays a scripted room match from fixtures.
3. THE repository SHALL provide a fake recogniser that implements `recognizeDoodle` and `preloadRecognizer`.
4. WHEN a pillar's backend ticket merges, THE matching fixtures SHALL already exist in the Contract_Package.
5. THE Storybook stories SHALL use the Fake_Backend only.
6. THE fixtures for the `ads.list` and `votes.duel` route outputs (Doodle Requests) SHALL include a Request with a description and a reference picture (`referenceImage` as `{ url, alt }`), a Request with a description only (`referenceImage` null), a Request with a requester name and one without, and a description of exactly 140 characters.

### Requirement 4: Ownership by directory

**User Story:** As either owner, I want to know who reviews what, so that pull requests are not stuck and files are not owned twice.

#### Acceptance Criteria

1. THE `.github/CODEOWNERS` SHALL assign directories to owners as in the ownership table below, using `@weishenl` for the Backend_Owner and `@tanzhongyan` for the Frontend_Owner.
2. WHEN a pull request touches the Contract_Package, THE `.github/CODEOWNERS` SHALL require review from both owners.
3. THE branches SHALL be named `fe/<topic>` and `be/<topic>` and SHALL merge to `main` through pull requests.
4. WHEN a ticket needs a contract change, THE contract change SHALL merge first as its own pull request.

| Path                                                                                                                                                            | Owner          |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `packages/shared/contract/`                                                                                                                                     | Both           |
| `src/server/**`, `src/features/*/server`, `src/server/db/schema.ts`, `drizzle/`, `supabase/`, `workers/`                                                        | Backend_Owner  |
| `src/app/**`, `src/features/*/components`, `src/features/doodle-recognition/`, `src/features/canvas-engine/`, `src/shared/components/**`, `e2e/`, `.storybook/` | Frontend_Owner |
| `.kiro/specs/<spec>/tasks.md`                                                                                                                                   | Backend_Owner  |
| `.kiro/specs/<spec>/tasks-frontend.md`                                                                                                                          | Frontend_Owner |

### Requirement 5: Ticket index and merge order

**User Story:** As an agent, I want a ticket index that says what to do first, so that I do not start a ticket whose inputs are missing.

#### Acceptance Criteria

1. THE `.kiro/specs/TRACKER.md` SHALL hold one build-order list naming each spec's backend tickets (`tasks.md`) and frontend tickets (`tasks-frontend.md`) with their dependencies.
2. THE build order SHALL be: repo-cleanup and fe-be-contract; schema and auth changes; room-realtime-do and recognition-and-confirm; payments-provider-port and feature-flags; sponsor-and-cosmetics and adblock-monetisation; admin-access then admin-console.
3. WHEN a ticket reads or writes contract items, THE ticket SHALL name them.
4. THE frontend ticket of a spec SHALL start after the contract pull request and fixtures for that spec merge, and SHALL not wait for the backend ticket.
5. THE backend ticket SHALL not edit files owned by the Frontend_Owner, and the reverse.

### Requirement 6: Integration checkpoints

**User Story:** As the team, I want fixed points where the two sides meet, so that integration problems appear early.

#### Acceptance Criteria

1. WHEN both sides finish a checkpoint, THE team SHALL run the check listed for it in the table below and record the result in `.kiro/log.md`.
2. IF a checkpoint check fails, THEN THE owner of the failing side SHALL fix it before new tickets start in that spec.

| Checkpoint             | Meaning                                           | Check                                         |
| ---------------------- | ------------------------------------------------- | --------------------------------------------- |
| C1 Contract merged     | Schemas and fixtures for a spec are on `main`     | Fixture tests pass                            |
| C2 Frontend on fakes   | Screens run on the Fake_Backend                   | Storybook and `make e2e` on fakes             |
| C3 Backend on contract | Worker and routes pass contract tests             | `make verify` in `workers/` and `src/server/` |
| C4 Local end to end    | Real Worker, local Supabase and the app together  | One scripted match and one daily submission   |
| C5 Preview             | Preview deployment on Vercel and a Worker preview | Preview checks workflow                       |

## Open questions

1. Who owns the admin console UI? Recommended default: Zhong Yan builds screens and Weishen builds the admin routes.
