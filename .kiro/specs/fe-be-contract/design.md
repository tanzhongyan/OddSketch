# Design: fe-be-contract

## Overview

Read `requirements.md` first. Requirement numbers (R1.2) refer to it. This design fixes where the shared shapes live, what they are called and in which order the two sides merge. Message semantics come from [room-realtime-do](../room-realtime-do/requirements.md), settings from [room-settings-and-rules](../room-settings-and-rules/requirements.md), submit rules and prompt data from [recognition-and-confirm](../recognition-and-confirm/requirements.md) and [daily-dig](../daily-dig/requirements.md), and the room protocol table from [ghost-rooms design](../ghost-rooms/design.md). This file names and places those shapes; it does not change their rules.

### Approaches

| Approach                                                                                                       | Trades off                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. One folder `packages/shared/contract/` with Zod schemas, pure match logic, fixtures and fakes (chosen).** | One import path for the app, the Worker and Storybook. Every contract change is one reviewed pull request. The folder must stay free of DOM, Node and Cloudflare APIs. |
| B. Schemas stay in each feature's `schemas/` folder and the Worker copies them.                                | Fast to start, but the Worker cannot import `src/` (R1.9), so copies drift. Rejected.                                                                                  |
| C. Generate types from the tRPC router and an OpenAPI or JSON Schema file.                                     | Adds a build step and a generator dependency, and does not cover WebSocket messages. Rejected.                                                                         |

## Architecture

### Where shared shapes live

Every shape that crosses the browser or Worker boundary lives in the contract package, and each feature imports it from there. Pre-production rules apply: no legacy fallback and no second copy. `packages/shared/tokens.ts` and `packages/shared/analytics.ts` set the house style: flat files, a JSDoc header, `zod` only, imported as `@repo/shared/<file>`.

| Feature                  | Keeps                                                                                                      | Imports from the contract                                                              |
| ------------------------ | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| canvas-engine            | Rendering, the recorder and content ownership of the drawing rules (TRACKER T17)                           | `strokeSchema`, `drawingSchema`, `canvasOpSchema`, `validateDrawing`, the size helpers |
| ghost-rooms              | The WebSocket transport, the session store and the screens (ghost-rooms frontend plan)                     | Settings, room state, the message unions, `ChannelLike`, the match logic               |
| daily-dig                | Server services                                                                                            | The daily route shapes of the daily-dig design table, `CLASS_NAMES`                    |
| ad-bounties              | Server-only helpers such as `parseDescription`                                                             | The Requests, votes and admin route shapes                                             |
| feedback                 | The dialog and the router                                                                                  | The feedback route shapes                                                              |
| `src/server`, `src/trpc` | `AppRouter` in `src/server/api/root.ts`; `RouterInputs` and `RouterOutputs` in `src/trpc/react.tsx` (R1.7) | Nothing; routers read schemas from `routeContract`                                     |

The template `example` router is not part of the contract. `contract.test.ts` skips the `example.` prefix by name, and `make clean-examples` removes the router and that skip together, outside this plan.

### Package layout

Import path: `@repo/shared/contract` (the barrel `index.ts`). The alias `@repo/shared/*` already exists in `tsconfig.json` and the Vitest config; `workers/` maps the same alias in its own tsconfig. Every file below is planned. Owner is Both for the whole folder (R4.2); the Author column says who writes it first.

| File                    | Author   | Exports                                                                                                                                                                                                                                                                                                          | Req           |
| ----------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| index.ts                | Both     | Re-exports every public name below. Nothing else imports a deep path except tests.                                                                                                                                                                                                                               | 1.6           |
| ids.ts                  | Both     | `roomCodeSchema`, `userIdSchema`, `themeIdSchema`, `labelSchema`, `dateSchema` (`YYYY-MM-DD`), `cosmeticIdSchema`, and their types `RoomCode`, `UserId`, `ThemeId`, `Label`                                                                                                                                      | 1.1           |
| rates.ts                | Both     | `STROKE_BATCH_MS`, `GUESS_BROADCAST_MS`, `INFERENCE_INTERVAL_MS`, `LOBBY_UPDATE_MS`, `CHAT_MIN_INTERVAL_MS`, `RECONNECT_GRACE_MS`, `TURN_PAUSE_MS`, `CONFIRM_CONFIDENCE_MIN`, each with a cost-reason comment                                                                                                    | 1.3           |
| errors.ts               | Both     | `APP_ERROR_CODES`, `ROOM_ERROR_CODES`, `SUBMIT_REJECT_REASONS`, `CLOSE_CODES`                                                                                                                                                                                                                                    | 1.1           |
| drawing.ts              | Frontend | Drawing schemas and limits (2000 points a stroke, 200 strokes, 128 KB)                                                                                                                                                                                                                                           | 1.1           |
| room-settings.ts        | Backend  | Settings schema, `SETTING_LIMITS`, `defaultSettings`                                                                                                                                                                                                                                                             | 1.1           |
| room-state.ts           | Backend  | `playerSchema`, `turnSchema`, `standingSchema`, `roomSnapshotSchema`, `lobbyCardSchema`, `roomPhaseSchema`                                                                                                                                                                                                       | 1.1           |
| room-messages.ts        | Both     | `PROTOCOL_VERSION`, `clientMessageSchema`, `serverMessageSchema`, `lobbyMessageSchema`, `MESSAGE_SIZE_CAPS`, `parseMessage`                                                                                                                                                                                      | 2.1 to 2.7    |
| channel.ts              | Both     | `ChannelLike<Send, Receive>`, `ChannelStatus`                                                                                                                                                                                                                                                                    | 3.2           |
| prompt-tiers.ts         | Backend  | Built by daily-dig task 1: `Theme`, `ThemeClass`, `Tier`, `TIER_METRES`, `TIER_ROOM_BONUS`, `tierForRank`, `tierOf`, `themeById`, `roomEligible`, `ROOM_CATEGORY_MIN_UNUSED`, `CLASS_MIN_RECOGNISED_RATE`                                                                                                        | 1.4           |
| prompt-data.ts          | Backend  | Generated and committed by daily-dig task 1.1: themes, `DAILY_THEME_ORDER`, `SPOOKY_THEME_ORDER`, `WILDCARD_THEME_IDS`                                                                                                                                                                                           | 1.4           |
| model-labels.ts         | Frontend | `CLASS_NAMES` (the 345 model labels, in model output order)                                                                                                                                                                                                                                                      | 1.4           |
| match/                  | Backend  | Pure room logic from the ghost-rooms design: `fuseMs`, `nextHolder`, `nextCategory`, `unusedClasses`, `pickNextTheme`, `decideSubmit`, `applyTurnResult`, `rankStandings`, `evaluateEnd`, `electHost`, `roomBonus`, `filterText`. Written by ghost-rooms tasks 2 to 5; task 15 here exports them from the barrel | 1.5           |
| api/daily.ts            | Backend  | Inputs and outputs of the `daily` router                                                                                                                                                                                                                                                                         | 1.1           |
| api/rooms.ts            | Backend  | Inputs and outputs of `rooms.create`, `rooms.lookup`; the match-result route body                                                                                                                                                                                                                                | 1.1           |
| api/requests.ts         | Backend  | Inputs and outputs of the `ads` and `votes` routers (Doodle Requests)                                                                                                                                                                                                                                            | 1.1           |
| api/points.ts           | Backend  | `points.balance` output                                                                                                                                                                                                                                                                                          | 1.1           |
| api/cosmetics.ts        | Backend  | Catalogue, inventory and equip shapes                                                                                                                                                                                                                                                                            | 1.1           |
| api/admin.ts            | Backend  | Inputs and outputs of the `admin` router: `adminAdInput`, `seedCampaignInput`, `advanceCampaignInput` and the outputs of `hideAd`, `reviewReports`, `seedCampaign`, `advanceCampaign`, `approveAd`, `rejectAd`. admin-console adds its routes through its own contract pull request                              | 1.1           |
| api/feedback.ts         | Backend  | `submitFeedbackSchema` and the outputs of `feedback.submit`, `feedback.listMine`, `feedback.listAll`                                                                                                                                                                                                             | 1.1           |
| api/profile.ts          | Backend  | Profile shape                                                                                                                                                                                                                                                                                                    | 1.1           |
| api/routes.ts           | Both     | `routeContract`: a map from procedure path (`"daily.today"`) to `{ input, output }` schemas                                                                                                                                                                                                                      | 1.8           |
| fixtures/               | Both     | One fixture per route output and per message type, `scriptedMatch`                                                                                                                                                                                                                                               | 3.1, 3.4, 3.6 |
| testing/fake-channel.ts | Frontend | `createFakeChannel(script, clock)`                                                                                                                                                                                                                                                                               | 3.2           |
| index.test.ts           | Both     | Imports the barrel and fails when a public name of this table, including every `match/` function, is missing or has the wrong kind                                                                                                                                                                               | 1.5, 1.6      |
| purity.test.ts          | Both     | Fails when a non-test file imports anything but `zod` and relative paths inside `packages/shared/`                                                                                                                                                                                                               | 1.2           |

Outside the folder: the fake recogniser lives in `src/features/doodle-recognition/testing/` (planned) because its input is the DOM type `ImageData`, which the Worker build does not have (R3.3). The mock room server is `scripts/mock-room-server.ts` (planned, Frontend).

### Merge order and checkpoints

1. Contract pull request C0: package skeleton, ids, rates, errors, purity test, CODEOWNERS, `workers` in `scripts/repo-policy.json`.
2. Per spec, one contract pull request with schemas and fixtures, then checkpoint C1 for that spec. Order follows R5.2: rooms (settings, state, messages, channel, scripted match, match logic) and prompt data (daily-dig task 1) first; then daily, Requests, points, admin and feedback; then cosmetics and profile.
3. After C1, the frontend ticket runs on the fake backend (C2) and the backend ticket builds against the same schemas (C3), in parallel.
4. Once the room contract and match logic are on `main`, task 14 deletes the Supabase-shaped ghost-rooms code. The ghost-rooms frontend plan then builds the new transport (F1) and session store (F3) on the contract.
5. C4 joins them locally; C5 runs on preview. Results go to `.kiro/log.md` (R6.1).

| Checkpoint | Proof command                                                                                 | Run by                  |
| ---------- | --------------------------------------------------------------------------------------------- | ----------------------- |
| C1         | `bun run test:unit packages/shared/contract`                                                  | Command                 |
| C2         | `make stories-build e2e`, with `make mock-rooms` running                                      | Command                 |
| C3         | `make verify` (typechecks and tests `workers/` and `src/server/`)                             | Command                 |
| C4         | One scripted match against `wrangler dev` and one daily submission on local Supabase          | Manual, by both owners  |
| C5         | The `preview-checks.yml` workflow on the pull request, against the Vercel and Worker previews | CI, read by both owners |

## Data Models

All objects use `z.strictObject` so an unknown key fails. Integers use `z.int()`. Money never appears; points are integers. Names below are the exported schema names; the type is the same name without `Schema`, in PascalCase (`playerSchema` gives `Player`).

### Room

```ts
roomSettingsSchema   // fields and ranges of room-settings-and-rules Requirement 1, defaults on every field
roomPhaseSchema      = z.enum(["lobby", "playing", "ended"])
playerSchema         = { id: UserId, handle, character: CosmeticId, pen: CosmeticId, hearts: int 0..5,
                         points: int >= 0, answers: int >= 0, ready: boolean, connected: boolean,
                         out: boolean, joinedAt: int (ms epoch), linked: boolean }
turnSchema           = { turnId, holderId: UserId, themeId, prompt, classes: Label[], lap: int >= 0,
                         fuseMs: int, seq: int }
standingSchema       = { playerId: UserId, handle, place: int >= 1, points, answers, linked: boolean }
roomSnapshotSchema   = { code: RoomCode, phase, hostId, settings, players: Player[], tombstones: Label[],
                         turn: Turn | null, fuseRemainingMs: int | null, strokes: Drawing, nextSeq: int }
lobbyCardSchema      = { code, hostHandle, playerCount: int, maxPlayers: int, poolSize: int, phase }
```

The `snapshot` message carries a `RoomSnapshot`. The `presence` message carries `{ players, hostId }`.

### WebSocket unions (R2)

Both unions are `z.discriminatedUnion("type", [...])`. The names and payloads follow the ghost-rooms design protocol table; this table adds only the exact field names.

| Client to server | Payload                                                               |
| ---------------- | --------------------------------------------------------------------- |
| `ready`          | `{ ready: boolean }`                                                  |
| `settings`       | `{ settings: RoomSettings }`                                          |
| `start`          | `{}`                                                                  |
| `stroke`         | `{ turnId, seq, ops: CanvasOp[] }`                                    |
| `guess`          | `{ turnId, label, confidence }` or `{ turnId, cleared: true }`        |
| `submit`         | `{ turnId, label, confidence }` (label never null, confidence 0 to 1) |
| `chat`           | `{ text }` (140 characters at most)                                   |
| `sync_request`   | `{ fromSeq }`                                                         |

| Server to client  | Payload                                                                                                                           |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `hello`           | `{ protocolVersion, playerId, hostId }`                                                                                           |
| `snapshot`        | `RoomSnapshot`                                                                                                                    |
| `presence`        | `{ players, hostId }`                                                                                                             |
| `settings`        | `{ settings }`                                                                                                                    |
| `turn_start`      | `Turn`                                                                                                                            |
| `stroke`          | `{ turnId, seq, ops }` relayed                                                                                                    |
| `guess`           | `{ turnId, label, confidence }` or `{ turnId, cleared: true }` relayed                                                            |
| `chat`            | `{ from: UserId, handle, text, at }`                                                                                              |
| `submit_rejected` | `{ turnId, reason: "off_theme" }`                                                                                                 |
| `turn_result`     | `{ turnId, outcome: "confirmed" \| "timed_out", tombstone: Label \| null, points, hearts, out: UserId[], standings }`             |
| `category_change` | `{ themeId, prompt, classes }`                                                                                                    |
| `match_end`       | `{ matchId, reason, winnerId: UserId \| null, standings }`, then `{ matchId, credited: Record<UserId, int> }` as `match_credited` |
| `error`           | `{ code: RoomErrorCode }`                                                                                                         |

| Lobby server to client | Payload                  |
| ---------------------- | ------------------------ |
| `hello`                | `{ protocolVersion }`    |
| `lobby_cards`          | `{ cards: LobbyCard[] }` |
| `lobby_card`           | `{ card: LobbyCard }`    |
| `lobby_remove`         | `{ code }`               |

Rules:

- No message for a pick phase, a pick or "none of these" exists in any union (R2.7).
- `parseMessage(union, raw)` returns the parsed message or `null` and never throws. The caller counts `null` results (R2.6).
- `MESSAGE_SIZE_CAPS` gives a byte cap per `type`; the receiver checks it before parsing.
- `PROTOCOL_VERSION = 1`. A committed file `room-messages.protocol.json` holds `z.toJSONSchema` output for the three unions. A test fails when the unions and the file differ, so a shape change always touches the file in review; both owners decide there whether the change breaks old clients and needs a version bump (R2.4).
- Round-trip property: for any message from a `fast-check` arbitrary, `parse(JSON.parse(JSON.stringify(m)))` equals `m` (R2.5, TRACKER T10).

### Route shapes: daily, Requests, points, cosmetics, profile, admin, feedback

| Schema                                                      | Shape (summary)                                                                                                                                                    | Route                                                                                              |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `dailyTodaySchema`                                          | `{ date, dayNumber, themes: { round, themeId, prompt, classes }[], challenge, nextPromptAt, rounds: DailyResult[] }`                                               | `daily.today`                                                                                      |
| `dailySubmitInputSchema`                                    | `{ date, round: 1..7, drawing, label: Label \| null, confidence }`                                                                                                 | `daily.submit`                                                                                     |
| `dailyResultSchema`                                         | daily-dig design `Result`: `{ date, dayNumber, round, valid, label, tier, metres, totalMetres, layer, streak, points }`                                            | `daily.submit` output, inside `today`                                                              |
| `dailyDistributionSchema`                                   | `{ date, round, themeId, total, top: { label, count, percent }[], other }`                                                                                         | `daily.distribution`                                                                               |
| `dailySummarySchema`                                        | `{ date, dayNumber, rounds, totalMetres, layer, streak, beatPercent }`                                                                                             | `daily.summary`                                                                                    |
| `dailyHistorySchema`                                        | `{ date, totalMetres, layer, roundsPlayed }[]`                                                                                                                     | `daily.history`                                                                                    |
| `requestSchema`                                             | `{ id, description, referenceImage: { url, alt } \| null, requesterName: string \| null, requesterLink, rewardCosmeticId, status, drawEndsAt, voteEndsAt, slots }` | `ads.list` (ad-bounties 2.2)                                                                       |
| `pinnedDrawingSchema`                                       | `{ id, campaignId, rank, strokes: Drawing, requesterName, requesterLink, rewardCosmeticId, artistHandle, artistCharacter }`                                        | `ads.list` (ad-bounties 2.4)                                                                       |
| `duelSchema`                                                | `{ campaignId, left, right }` with drawings only, or `{ done: true }`                                                                                              | `votes.duel`                                                                                       |
| `pointsBalanceSchema`                                       | `{ balance: int }`                                                                                                                                                 | `points.balance`                                                                                   |
| `cosmeticSchema`                                            | `{ id, kind: "tool" \| "character" \| "pen" \| "frame", name, image, rarity, pricePoints: int \| null, sponsorTier: string \| null, stock: int \| null }`          | catalogue (name open, see below)                                                                   |
| `inventoryItemSchema`                                       | `{ cosmeticId, source: "starter" \| "shop" \| "sponsor" \| "campaign", equipped, revoked }`                                                                        | inventory (name open)                                                                              |
| `profileSchema`                                             | `{ id, handle, linked, provider: "google" \| "discord" \| null, equipped: Record<CosmeticKind, CosmeticId>, wins, matches }`                                       | profile (name open)                                                                                |
| `adminAdInput`, `seedCampaignInput`, `advanceCampaignInput` | the existing ad-bounties admin inputs, names kept                                                                                                                  | `admin.hideAd`, `admin.approveAd`, `admin.rejectAd`, `admin.seedCampaign`, `admin.advanceCampaign` |
| `adminActionResultSchema`                                   | the output of each admin mutation, one schema per procedure where they differ                                                                                      | `admin.*` mutations                                                                                |
| `reportQueueSchema`                                         | the reported drawings list of `admin.reviewReports`                                                                                                                | `admin.reviewReports`                                                                              |
| `submitFeedbackSchema`                                      | `{ kind, score, body, page }`, name kept                                                                                                                           | `feedback.submit` input                                                                            |
| `feedbackSubmitResultSchema`                                | `{ success: true, id: int }`                                                                                                                                       | `feedback.submit` output                                                                           |
| `feedbackItemSchema`                                        | one stored feedback row as the router returns it                                                                                                                   | `feedback.listMine`, `feedback.listAll` (array)                                                    |

`rarity` is `"common" | "rare" | "epic" | "legendary"` from `docs/design/cosmetics.md`. The wire keeps the existing `campaignId` field name; only player copy says Request (S58).

## Components and Interfaces

### ChannelLike

```ts
export type ChannelStatus = "connecting" | "open" | "reconnecting" | "closed" | "outdated";
export interface ChannelLike<Send, Receive> {
  send(message: Send): void;
  onMessage(listener: (message: Receive) => void): () => void;
  onStatus(listener: (status: ChannelStatus) => void): () => void;
  close(): void;
}
export type RoomChannel = ChannelLike<ClientMessage, ServerMessage>;
export type LobbyChannel = ChannelLike<never, LobbyMessage>;
```

`outdated` is set when `hello.protocolVersion` differs from `PROTOCOL_VERSION`; the screen shows "update the page" (R2.3).

### tRPC types

- A browser-facing procedure is every procedure in `appRouter` except the template's `example.*`: `daily`, `rooms`, `ads`, `votes`, `points`, `admin` and `feedback`.
- Browser-facing procedures call `.input(routeContract[path].input)` and `.output(routeContract[path].output)` with the contract schema object, never a local copy. The `.output()` check also catches a router that returns extra keys.
- `src/server/api/contract-types.test.ts` (planned) checks with `expectTypeOf` that `RouterInputs` and `RouterOutputs` from `~/trpc/react` equal `z.input` and `z.output` of each `routeContract` entry. `make typecheck` fails on drift (R1.8).
- `src/server/api/contract.test.ts` (planned) checks that every `routeContract` key is a registered procedure and that every browser-facing procedure has a `routeContract` key.
- The frontend imports router types only from `~/trpc/react` (R1.7). Shapes come from `@repo/shared/contract`.

### Fake backend

| Piece            | Where                                   | Behaviour                                                                                                                                                                                                                    |
| ---------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route fixtures   | contract `fixtures/routes.ts`           | One named fixture per `routeContract` output, plus the Request variants of R3.6 (with picture, description only, with and without requester name, 140 characters).                                                           |
| Message fixtures | contract `fixtures/messages.ts`         | One per message `type` in the three unions.                                                                                                                                                                                  |
| Scripted match   | contract `fixtures/scripted-match.ts`   | `scriptedMatch: { atMs, message }[]`: 3 players, `hello`, `snapshot`, one `submit_rejected` then a `confirmed` turn, one `timed_out` turn, one `category_change`, `match_end` and `match_credited`.                          |
| Fake channel     | contract `testing/fake-channel.ts`      | `createFakeChannel(script, clock)` returns a `RoomChannel` that replays the script on an injected clock and records sent messages. Pure, so Storybook and Vitest share it.                                                   |
| Mock room server | `scripts/mock-room-server.ts` (planned) | `Bun.serve` WebSocket server on port 8787 at `/rooms/<CODE>` and `/lobby` that replays `scriptedMatch` and the lobby fixtures, so the real transport runs with no Worker. No new dependency. Started with `make mock-rooms`. |
| Fake recogniser  | doodle-recognition testing (planned)    | `recognizeDoodle` returns a scripted top 3; `preloadRecognizer` resolves after a set delay.                                                                                                                                  |
| Storybook        | `.storybook/mock-providers.tsx`         | tRPC calls resolve from route fixtures by path; room stories use the fake channel (R3.5).                                                                                                                                    |

`fixtures/fixtures.test.ts` parses every fixture with its schema and fails when a `routeContract` key or a message `type` has no fixture (R3.1, R3.4).

### Ownership

`.github/CODEOWNERS`, last match wins:

```text
*                                  @tanzhongyan @weishenl
/src/app/                          @tanzhongyan
/src/features/*/components/        @tanzhongyan
/src/features/doodle-recognition/  @tanzhongyan
/src/features/canvas-engine/       @tanzhongyan
/src/shared/components/            @tanzhongyan
/e2e/                              @tanzhongyan
/.storybook/                       @tanzhongyan
/scripts/mock-room-server.ts       @tanzhongyan
/src/server/                       @weishenl
/src/features/*/server/            @weishenl
/drizzle/                          @weishenl
/supabase/                         @weishenl
/workers/                          @weishenl
/.kiro/specs/*/tasks.md            @weishenl
/.kiro/specs/*/tasks-frontend.md   @tanzhongyan
/.kiro/specs/frontend-design-direction/tasks.md  @tanzhongyan
/packages/shared/contract/         @tanzhongyan @weishenl
```

`.github/rulesets/main.json` sets `require_code_owner_review: true` and `required_approving_review_count: 1`. GitHub cannot require two approvals for one path, so one approval meets R4.2 only when the author is one of the two owners: the other owner is then the only code owner who can approve. A pull request that touches `packages/shared/contract/` from any other author (the third builder or a bot account) needs an approval from each owner, and the second owner to review checks both approvals before merging.

The line for `frontend-design-direction/tasks.md` follows the general `tasks.md` line, so it wins for that file (frontend-design-direction D6).

## Error Handling

| Constant                | Values                                                                                   | Source                                                                                                       |
| ----------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `ROOM_ERROR_CODES`      | `room_full`, `not_host`, `settings_locked`                                               | ghost-rooms design                                                                                           |
| `SUBMIT_REJECT_REASONS` | `off_theme`                                                                              | room-realtime-do 1.14                                                                                        |
| `APP_ERROR_CODES`       | `insufficient_points`, `sold_out`, `already_owned`, `link_required`                      | sponsor-and-cosmetics R2.2 to R2.4; `link_required` names the link-account error of R2.5, proposed here (K8) |
| `CLOSE_CODES`           | `message_too_large` 4008, `too_many_messages` 4029, `replaced` 4009, `unauthorized` 4401 | proposed here                                                                                                |

tRPC errors keep the tRPC code and put an app code in `data.appCode` next to the platform's `data.retryAfterSeconds`.

## Testing Strategy

Unit tests sit next to each contract file. `index.test.ts` checks the barrel exports every public name, including each `match/` function (R1.5). The drift tests of the tRPC section run in `make verify`. Property tests use `fast-check` and are listed below.

## Correctness Properties

- **P1. Message round-trip.** For any valid client, server or lobby message, JSON serialise then `parseMessage` gives an equal message. Validates: 2.5.
- **P2. Parse never throws.** For any JSON value, `parseMessage` returns a message or `null`. Validates: 2.6.
- **P3. Fixture coverage.** Every `routeContract` output and every message `type` has a fixture that its schema accepts. Validates: 3.1, 3.4.
- **P4. Purity.** No non-test file in the contract imports outside `zod` and `packages/shared/`. Validates: 1.2.

## Conflicts for the owners

| #   | Conflict                                                                                                                                                                                                                      | Recommended default                                                                                      | Answer                                                          |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| K1  | `rooms.recordMatch` is a browser mutation in the platform route table (4.2), but ghost-rooms and room-realtime-do R6 save results through a server-only route and say no browser procedure records a match.                   | Remove `rooms.recordMatch` from the platform table; `api/rooms.ts` holds only the internal route body.   | Default adopted, BE owner confirms at C1                        |
| K2  | `points.spend` (platform 9.8, 9.9, catalog constant, `CONFLICT` error) and sponsor-and-cosmetics R2 (cosmetics table, stock, idempotency key, `insufficient_points`, `sold_out`, `already_owned`) describe the same purchase. | One purchase route that follows sponsor-and-cosmetics; drop `points.spend` and the catalog constant.     | Default adopted, BE owner confirms at C1                        |
| K3  | No spec names the catalogue, inventory, equip or profile routes.                                                                                                                                                              | `cosmetics.list`, `cosmetics.buy`, `cosmetics.equip`, `profile.me`. Owners confirm before task 6 merges. | Default adopted, BE owner confirms at C1                        |
| K4  | `pickNextTheme(pool, usedThemeIds, tombstones)` in recognition-and-confirm 4.4 has three parameters; ghost-rooms design and tasks add `random`.                                                                               | Keep the injected `random` as a fourth parameter and update recognition-and-confirm 4.4.                 | Default adopted, BE owner confirms at C1                        |
| K5  | TRACKER T7 named an `answer` message, which S57 replaced with `submit`.                                                                                                                                                       | Update T7 to `submit` and `submit_rejected`.                                                             | Default adopted, BE owner confirms at C1; T7 in TRACKER updated |
| K6  | ghost-rooms tasks.md task 1 also creates `room-settings.ts`, `room-messages.ts` and `rates.ts`.                                                                                                                               | Tasks 3 and 4 here own those files; mark ghost-rooms task 1 as covered by them.                          | Default adopted, BE owner confirms at C1                        |
| K7  | daily-dig, ad-bounties and feedback hold route schemas in their feature `schemas/` folders; R1.1 puts every shape that crosses the browser in the contract.                                                                   | Move them (task 6); the features keep server-only helpers.                                               | Default adopted, BE owner confirms at C1                        |
| K8  | Lobby message names, the inventory source for a points purchase (`shop`), `CLOSE_CODES` and the app error `link_required` (the link-account error of sponsor-and-cosmetics R2.5) are new names that no spec defines.          | Use the names in this design.                                                                            | Default adopted, BE owner confirms at C1                        |
| K9  | `match_end` then `credited` is described as one message sent twice in ghost-rooms design.                                                                                                                                     | A second message type `match_credited`.                                                                  | Default adopted, BE owner confirms at C1                        |
| K10 | The open question on who owns the admin console UI is still open.                                                                                                                                                             | Zhong Yan builds the screens, Weishen the admin routes (requirements default).                           | Default adopted, BE owner confirms at C1                        |
