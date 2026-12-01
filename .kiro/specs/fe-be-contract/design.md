# Design: fe-be-contract

## Overview

Read `requirements.md` first. Requirement numbers (R1.2) refer to it. This design fixes where the shared shapes live, what they are called and in which order the two sides merge. Message semantics come from [room-realtime-do](../room-realtime-do/requirements.md) and its design, settings from [room-settings-and-rules](../room-settings-and-rules/requirements.md), submit rules and prompt data from [recognition-and-confirm](../recognition-and-confirm/requirements.md) and [daily-dig](../daily-dig/requirements.md), and the room protocol table from [ghost-rooms design](../ghost-rooms/design.md). This file names and places those shapes; it does not change their rules.

### Approaches

| Approach                                                                                                       | Trades off                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. One folder `packages/shared/contract/` with Zod schemas, pure match logic, fixtures and fakes (chosen).** | One import path for the app, the Worker and Storybook. Every contract change is one reviewed pull request. The folder must stay free of DOM, Node and Cloudflare APIs. |
| B. Schemas stay in each feature's `schemas/` folder and the Worker copies them.                                | Fast to start, but the Worker cannot import `src/` (R1.10), so copies drift. Rejected.                                                                                 |
| C. Generate types from the tRPC router and an OpenAPI or JSON Schema file.                                     | Adds a build step and a generator dependency, and does not cover WebSocket messages. Rejected.                                                                         |

## Architecture

### Where shared shapes live

Every shape that crosses the browser or Worker boundary lives in the contract package, and each feature imports it from there. Each shape exists once, with no fallback copy. `packages/shared/tokens.ts` and `packages/shared/analytics.ts` set the house style: flat files, a JSDoc header, `zod` only, imported as `@repo/shared/<file>`.

| Feature                  | Keeps                                                                                                      | Imports from the contract                                                              |
| ------------------------ | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| canvas-engine            | Rendering, the recorder and content ownership of the drawing rules (TRACKER T17)                           | `strokeSchema`, `drawingSchema`, `canvasOpSchema`, `validateDrawing`, the size helpers |
| ghost-rooms              | The WebSocket transport, the session store and the screens (ghost-rooms frontend plan)                     | Settings, room state, the message unions, `ChannelLike`, the match logic               |
| daily-dig                | Server services                                                                                            | The daily route shapes of the daily-dig design table, `CLASS_NAMES`                    |
| ad-bounties              | Server-only helpers such as `parseDescription`                                                             | The Requests, votes and admin route shapes                                             |
| feedback                 | The dialog and the router                                                                                  | The feedback route shapes                                                              |
| `src/server`, `src/trpc` | `AppRouter` in `src/server/api/root.ts`; `RouterInputs` and `RouterOutputs` in `src/trpc/react.tsx` (R1.8) | Nothing; routers read schemas from `routeContract`                                     |

The template `example` router is not part of the contract. `contract.test.ts` skips the `example.` prefix by name, and `make clean-examples` removes the router and that skip together, outside this plan.

### Package layout

Import path: `@repo/shared/contract` (the barrel `index.ts`). The alias `@repo/shared/*` already exists in `tsconfig.json` and the Vitest config; `workers/` maps the same alias in its own tsconfig. Every file below is planned. Owner is Both for the whole folder (R4.2); the Author column says who writes it first.

| File                    | Author   | Exports                                                                                                                                                                                                                                                                                                                                                                                         | Req           |
| ----------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| index.ts                | Both     | Re-exports every public name below. Nothing else imports a deep path except tests.                                                                                                                                                                                                                                                                                                              | 1.7           |
| ids.ts                  | Both     | `roomCodeSchema`, `userIdSchema`, `themeIdSchema`, `labelSchema`, `dateSchema` (`YYYY-MM-DD`), `cosmeticIdSchema`, and their types `RoomCode`, `UserId`, `ThemeId`, `Label`                                                                                                                                                                                                                     | 1.1           |
| rates.ts                | Both     | `STROKE_BATCH_MS`, `GUESS_BROADCAST_MS`, `INFERENCE_INTERVAL_MS`, `LOBBY_UPDATE_MS`, `CHAT_MIN_INTERVAL_MS`, `RECONNECT_GRACE_MS`, `TURN_PAUSE_MS`, `PUBLIC_ROOMS_MAX`, each with a cost-reason comment. No confidence threshold                                                                                                                                                                | 1.3, 1.5      |
| errors.ts               | Both     | `APP_ERROR_CODES`, `ROOM_ERROR_CODES`, `SUBMIT_REJECT_REASONS`, `CLOSE_CODES`                                                                                                                                                                                                                                                                                                                   | 1.1           |
| drawing.ts              | Frontend | Drawing schemas and limits (2000 points a stroke, 200 strokes, 128 KB)                                                                                                                                                                                                                                                                                                                          | 1.1           |
| room-settings.ts        | Backend  | Settings schema, `SETTING_LIMITS`, `defaultSettings`                                                                                                                                                                                                                                                                                                                                            | 1.1           |
| room-state.ts           | Backend  | `playerSchema`, `turnSchema`, `standingSchema`, `roomSnapshotSchema`, `lobbyCardSchema`, `roomPhaseSchema`                                                                                                                                                                                                                                                                                      | 1.1           |
| room-messages.ts        | Both     | `PROTOCOL_VERSION`, `clientMessageSchema`, `serverMessageSchema`, `lobbyMessageSchema`, `MESSAGE_SIZE_CAPS`, `parseMessage`                                                                                                                                                                                                                                                                     | 2.1 to 2.7    |
| channel.ts              | Both     | `ChannelLike<Send, Receive>`, `ChannelStatus`                                                                                                                                                                                                                                                                                                                                                   | 3.2           |
| prompt-tiers.ts         | Backend  | Built by daily-dig task 1: `Theme`, `ThemeClass`, `Tier`, `TIER_METRES`, `TIER_ROOM_BONUS`, `tierForRank`, `tierOf`, `themeById`, `roomEligible`, `ROOM_CATEGORY_MIN_UNUSED`, `CLASS_MIN_RECOGNISED_RATE`                                                                                                                                                                                       | 1.4           |
| prompt-data.ts          | Backend  | Generated and committed by daily-dig task 1.1: the theme catalogue. The daily rotation is daily-dig server code and is not in the contract                                                                                                                                                                                                                                                      | 1.4           |
| model-labels.ts         | Frontend | `CLASS_NAMES` (the 345 model labels, in model output order)                                                                                                                                                                                                                                                                                                                                     | 1.4           |
| match/                  | Backend  | Pure room logic from the ghost-rooms design: `fuseMs`, `nextHolder`, `nextCategory`, `unusedClasses`, `pickNextTheme`, `decideSubmit`, `applyTurnResult`, `rankStandings`, `evaluateEnd`, `electHost`, `roomBonus`, `filterText`. Written by ghost-rooms tasks 2 to 5; task 15 here exports them from the barrel. `room-machine.ts` (`initialRoomState`, `stepRoom`) is room-realtime-do task 1 | 1.6           |
| api/daily.ts            | Backend  | Inputs and outputs of the `daily` router                                                                                                                                                                                                                                                                                                                                                        | 1.1           |
| api/rooms.ts            | Room     | Inputs and outputs of `rooms.create`, `rooms.lookup`; the match-result route body and answer; the Worker bodies `roomInitBodySchema`, `roomKickBodySchema`, `lobbyCardsResponseSchema`, `adminRoomViewSchema`                                                                                                                                                                                   | 1.1           |
| power-ups.ts            | Backend  | Written by power-ups backend B1: `POWER_UP_IDS`, `powerUpIdSchema`, `POWER_UP_DEFS`, the proof constants, `proofClaimsSchema`, `signProof`, `verifyProof`, `POWER_UP_REJECT_REASONS`, `powerUpVoidBodySchema`                                                                                                                                                                                   | 1.1           |
| api/power-ups.ts        | Backend  | Written by power-ups backend B1: inputs and outputs of `powerups.list`, `powerups.buy`, `powerups.use` (power-ups design "Routes")                                                                                                                                                                                                                                                              | 1.1           |
| room-names.ts           | Both     | Written by ghost-rooms task 1: `ROOM_NAMES`, at least 40 fixed names of at most 18 characters                                                                                                                                                                                                                                                                                                   | 1.4           |
| random.ts               | Both     | Written by ad-bounties task 4: `fnv1a32`, `seededRandom`, shared by Request pairing and the daily rotation                                                                                                                                                                                                                                                                                      | 1.4           |
| api/sponsor.ts          | Backend  | Inputs and outputs of `sponsor.*` from sponsor-and-cosmetics                                                                                                                                                                                                                                                                                                                                    | 1.1           |
| api/flags.ts            | Backend  | `flags.get` output from feature-flags                                                                                                                                                                                                                                                                                                                                                           | 1.1           |
| economy.ts              | Both     | Written by task 19.8: `DAILY_POINTS_CAP`, `ROOM_POINTS_RATE`, `ROOM_WIN_BONUS`, `ROOM_POINTS_DAILY_MAX`, `VOTE_POINTS`, `VOTE_POINTS_DAILY_MAX`, `POWERUP_DAILY_USES_MAX`, `POWERUP_HELD_MAX` (A21, A33 to A35)                                                                                                                                                                                 | 1.3           |
| api/account.ts          | Backend  | Written by task 19.9: input and output of `account.mergeGuest` (app-shell-and-comfort)                                                                                                                                                                                                                                                                                                          | 1.1           |
| api/requests.ts         | Backend  | Inputs and outputs of the `ads` and `votes` routers (Doodle Requests)                                                                                                                                                                                                                                                                                                                           | 1.1           |
| api/points.ts           | Backend  | `points.balance` output                                                                                                                                                                                                                                                                                                                                                                         | 1.1           |
| api/cosmetics.ts        | Backend  | Catalogue, inventory and equip shapes                                                                                                                                                                                                                                                                                                                                                           | 1.1           |
| api/admin.ts            | Backend  | Inputs and outputs of the `admin` router: the Request routes kept from ad-bounties (`seedCampaignInputSchema`, `advanceCampaignInputSchema`, `adminAdInputSchema`) and every route of admin-access design and admin-console design "Routes", `ADMIN_ACTIONS`, `adminWhoamiSchema`, `pageSchema(row)`                                                                                            | 1.1           |
| api/feedback.ts         | Backend  | `FEEDBACK_KINDS` (`bug`, `idea`, `praise`, `rating`), `submitFeedbackSchema` (a note or a rating, app-shell-and-comfort design "Feedback contract change") and the outputs of `feedback.submit` and `feedback.listMine`                                                                                                                                                                         | 1.1           |
| api/profile.ts          | Backend  | Profile shape                                                                                                                                                                                                                                                                                                                                                                                   | 1.1           |
| api/routes.ts           | Both     | `routeContract`: a map from procedure path (`"daily.today"`) to `{ input, output }` schemas                                                                                                                                                                                                                                                                                                     | 1.9           |
| fixtures/               | Both     | One fixture per route output and per message type, `scriptedMatch`, and `purchase-proof.ts` (one secret, payload and signature that the app signer and the Worker verifier both test)                                                                                                                                                                                                           | 3.1, 3.4, 3.6 |
| testing/fake-channel.ts | Frontend | `createFakeChannel(script, clock)`                                                                                                                                                                                                                                                                                                                                                              | 3.2           |
| index.test.ts           | Both     | Imports the barrel and fails when a public name of this table, including every `match/` function, is missing or has the wrong kind                                                                                                                                                                                                                                                              | 1.6, 1.7      |
| purity.test.ts          | Both     | Fails when a non-test file imports anything but `zod` and relative paths inside `packages/shared/`                                                                                                                                                                                                                                                                                              | 1.2           |

Outside the folder: the fake recogniser lives in `src/features/doodle-recognition/testing/` (planned) because its input is the DOM type `ImageData`, which the Worker build does not have (R3.3). The mock room server is `scripts/mock-room-server.ts` (planned, Frontend).

### Merge order and checkpoints

1. Contract pull request C0: package skeleton, ids, rates, errors, purity test, CODEOWNERS, `workers` in `scripts/repo-policy.json`.
2. Per spec, one contract pull request with schemas and fixtures, then checkpoint C1 for that spec. Order follows R5.2: rooms (settings, state, messages, channel, scripted match, match logic) and prompt data (daily-dig task 1) first; then daily, Requests, points, admin and feedback; then cosmetics, profile, power-ups and sponsor; then the admin console.
3. After C1, the frontend ticket runs on the fake backend (C2) and the backend ticket builds against the same schemas (C3), in parallel.
4. Once the room contract and match logic are on `main`, task 14 deletes the ghost-rooms code that does not use the contract. The ghost-rooms frontend plan builds the transport (F1) and session store (F3) on the contract.
5. C4 joins them locally; C5 runs on preview. Results go to `.kiro/log.md` (R6.1).

| Checkpoint | Proof command                                                                                 | Run by                                              |
| ---------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| C1         | `bun run test:unit packages/shared/contract`                                                  | Contract author                                     |
| C2         | `make stories-build e2e`, with `make mock-rooms` running                                      | Room_Owner                                          |
| C3         | `make verify` (typechecks and tests `workers/` and `src/server/`)                             | Backend_Owner for routes, Room_Owner for `workers/` |
| C4         | `make dev-all`, then one match in two browsers, one daily run and one Request vote            | Manual, by both owners                              |
| C5         | The `preview-checks.yml` workflow on the pull request, against the Vercel and Worker previews | CI, read by both owners                             |

## Data Models

All objects use `z.strictObject` so an unknown key fails. Integers use `z.int()`. Money never appears; points are integers. Names below are the exported schema names; the type is the same name without `Schema`, in PascalCase (`playerSchema` gives `Player`).

### Room

```ts
roomSettingsSchema   // fields and ranges of room-settings-and-rules Requirement 1, defaults on every field
roomPhaseSchema      = z.enum(["lobby", "playing", "ended"])
playerSchema         = { id: UserId, handle, character: CosmeticId, pen: CosmeticId, hearts: int 0..5,
                         points: int >= 0, answers: int >= 0, ready: boolean, connected: boolean,
                         out: boolean, joinedAt: int (ms epoch), linked: boolean }
turnIdSchema         = z.string().min(1).max(64)
turnSchema           = { turnId, holderId: UserId, themeId, prompt, classes: Label[], lap: int >= 0,
                         fuseMs: int, seq: int, powerUpUsed: boolean }
standingSchema       = { playerId: UserId, handle, place: int >= 1, points, answers, linked: boolean }
roomSnapshotSchema   = { code: RoomCode, name: string | null, phase, hostId, settings, players: Player[],
                         tombstones: Label[], turn: Turn | null, fuseRemainingMs: int | null,
                         strokes: Drawing, nextSeq: int }
lobbyCardSchema      = { code, name, hostHandle, playerCount: int, maxPlayers: int, poolSize: int, phase }
adminRoomViewSchema  = { code, name: string | null, hostId, settings, phase,
                         players: { id: UserId, handle, hearts, linked: boolean }[] }
```

The `snapshot` message carries a `RoomSnapshot`; `name` is null for a private room. The `presence` message carries `{ players, hostId }`. The Lobby_DO picks `name` from `ROOM_NAMES` (room-realtime-do Requirement 3.10).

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
| `power_up`       | `{ turnId, proof }` (the Purchase_Proof string from `powerups.use`)   |

| Server to client    | Payload                                                                                                               |
| ------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `hello`             | `{ protocolVersion, playerId, hostId }`                                                                               |
| `snapshot`          | `RoomSnapshot`                                                                                                        |
| `presence`          | `{ players, hostId }`                                                                                                 |
| `settings`          | `{ settings }`                                                                                                        |
| `turn_start`        | `Turn`                                                                                                                |
| `stroke`            | `{ turnId, seq, ops }` relayed                                                                                        |
| `guess`             | `{ turnId, label, confidence }` or `{ turnId, cleared: true }` relayed                                                |
| `chat`              | `{ from: UserId, handle, text, at }`                                                                                  |
| `submit_rejected`   | `{ turnId, reason: "off_theme" }`                                                                                     |
| `turn_result`       | `{ turnId, outcome: "confirmed" \| "timed_out", tombstone: Label \| null, points, hearts, out: UserId[], standings }` |
| `category_change`   | `{ themeId, prompt, classes }`                                                                                        |
| `match_end`         | `{ matchId, reason, winnerId: UserId \| null, standings }`                                                            |
| `match_credited`    | `{ matchId, credited: { playerId, points }[] }`, after the result route answers                                       |
| `power_up_applied`  | `{ turnId, playerId, powerUpId, fuseMs, seq }`, sent to every connection                                              |
| `power_up_rejected` | `{ turnId, reason: PowerUpRejectReason }`, sent to the sender only                                                    |
| `error`             | `{ code: RoomErrorCode }`                                                                                             |

| Lobby server to client | Payload                  |
| ---------------------- | ------------------------ |
| `hello`                | `{ protocolVersion }`    |
| `lobby_cards`          | `{ cards: LobbyCard[] }` |
| `lobby_card`           | `{ card: LobbyCard }`    |
| `lobby_remove`         | `{ code }`               |

Rules:

- No message for a pick phase, a pick or "none of these" exists in any union (R2.8).
- The `power_up` message and its two answers follow room-realtime-do Requirement 8. The proof is the opaque token of power-ups design "Purchase_Proof"; its claims are `proofClaimsSchema` in `power-ups.ts`.
- `parseMessage(union, raw)` returns the parsed message or `null` and never throws. The caller counts `null` results (R2.6).
- `MESSAGE_SIZE_CAPS` gives a byte cap per `type`; the receiver checks it before parsing.
- `PROTOCOL_VERSION = 1`. A committed file `room-messages.protocol.json` holds `z.toJSONSchema` output for the three unions. A test fails when the unions and the file differ, so a shape change always touches the file in review; both owners decide there whether the change breaks old clients and needs a version bump (R2.4).
- Round-trip property: for any message from a `fast-check` arbitrary, `parse(JSON.parse(JSON.stringify(m)))` equals `m` (R2.5, TRACKER T10).

### Route shapes: daily, Requests, points, cosmetics, profile, admin, feedback

Shapes of the routes in the contract. The full route list is in "Route table" below. Each row names the spec whose design owns the shape.

| Schema                                                                        | Shape (summary)                                                                                                                                                                             | Route                                                                                                                                               |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dailyTodaySchema`                                                            | `{ date, dayNumber, themes: { round, themeId, prompt, classes }[] (7), challenge, nextPromptAt, rounds: DailyResult[] }`                                                                    | `daily.today` (daily-dig)                                                                                                                           |
| `dailySubmitInputSchema`                                                      | `{ date, round: 1..7, drawing, label: Label \| null, confidence }`                                                                                                                          | `daily.submit`                                                                                                                                      |
| `dailyResultSchema`                                                           | `{ date, dayNumber, round, valid, outcome, label, tier, metres, totalMetres, layer, streak, points }`                                                                                       | `daily.submit` output, inside `today`                                                                                                               |
| `dailyDistributionSchema`                                                     | `{ date, round, themeId, total, top: { label, count, percent }[], other }`                                                                                                                  | `daily.distribution`                                                                                                                                |
| `dailySummarySchema`                                                          | `{ date, dayNumber, rounds: { round, drawing, label, tier, metres, powerUp: PowerUpId \| null }[] (7), totalMetres, layer, streak, assisted: boolean, beatPercent }`                        | `daily.summary` (daily-dig, power-ups Requirement 10)                                                                                               |
| `dailyHistorySchema`                                                          | `{ date, totalMetres, layer, roundsPlayed, assisted: boolean }[]`                                                                                                                           | `daily.history`                                                                                                                                     |
| `requestSchema`                                                               | `{ id, description, referenceImage: { url, alt } \| null, requesterName: string \| null, requesterLink, prizes, status, drawEndsAt, voteEndsAt, slots }`                                    | `ads.list` (ad-bounties 2.2)                                                                                                                        |
| `requestPrizesSchema`                                                         | `{ entryPoints, places: { place, cosmeticId, points: int \| null }[] }`                                                                                                                     | inside `requestSchema` and `seedCampaignInputSchema` (ad-bounties 8)                                                                                |
| `pinnedDrawingSchema`                                                         | `{ id, campaignId, rank, place: int \| null, strokes: Drawing, requesterName, requesterLink, artistHandle, artistCharacter }`                                                               | `ads.list` (ad-bounties 2.4)                                                                                                                        |
| `duelSchema`                                                                  | `{ campaignId, left, right }` with drawings only, or `{ done: true }`                                                                                                                       | `votes.duel`                                                                                                                                        |
| `pointsBalanceSchema`                                                         | `{ balance: int }`                                                                                                                                                                          | `points.balance`                                                                                                                                    |
| `cosmeticSchema`                                                              | `{ id, kind, name, description, image, rarity, obtain, pricePoints: int \| null, sponsorTier: string \| null, stock: int \| null, endsAt: date \| null, grantsPowerUp: PowerUpId \| null }` | `cosmetics.list` (sponsor-and-cosmetics design "Contract changes")                                                                                  |
| `inventoryItemSchema`                                                         | `{ cosmeticId, source: "starter" \| "shop" \| "sponsor" \| "campaign" \| "event", equipped, revoked, suspended }`                                                                           | `cosmetics.list`                                                                                                                                    |
| `profileSchema`                                                               | `{ id, handle, linked, provider: "google" \| "discord" \| null, equipped: Record<CosmeticKind, CosmeticId>, wins, matches }`                                                                | `profile.me`                                                                                                                                        |
| `seedCampaignInputSchema`, `advanceCampaignInputSchema`, `adminAdInputSchema` | the Request admin inputs, names kept; `seedCampaignInputSchema` carries `prizes` and `referenceImage: { base64, alt } \| null`                                                              | `admin.seedCampaign`, `admin.requests.updateDraft`, `admin.advanceCampaign`, `admin.approveAd`, `admin.rejectAd`, `admin.hideAd`, `admin.restoreAd` |
| `queueItemSchema`                                                             | a reported or pending drawing with `campaignId`, report count and `latestReportAt`                                                                                                          | `admin.reviewReports`                                                                                                                               |
| `submitFeedbackSchema`                                                        | a note `{ kind: "bug" \| "idea" \| "praise", body, page }` or a rating `{ kind: "rating", score: 1..3, body, page }`                                                                        | `feedback.submit` input (app-shell-and-comfort)                                                                                                     |
| `feedbackSubmitResultSchema`                                                  | `{ success: true, id: int }`                                                                                                                                                                | `feedback.submit` output                                                                                                                            |
| `feedbackItemSchema`                                                          | one stored feedback row as the router returns it                                                                                                                                            | `feedback.listMine`                                                                                                                                 |

The rarity enum is `common`, `rare`, `epic`, `limited` (stock count and end date) and `unobtainable` (sponsor, Request or event only), from sponsor-and-cosmetics. The wire keeps the existing `campaignId` field name; only player copy says Request (S58).

## Route table

`routeContract` in `api/routes.ts` is the source; this table is its reading copy, and platform Requirement 4 points here. Levels: `public`, `protected` (guest or better), `linked`, `admin` (Staff or Super_Admin at AAL2), `superAdmin` (Super_Admin at AAL2) and `gate` (`admin.whoami` only), as platform Requirement 3 and admin-access Requirement 8 define. Limit classes are in platform Requirement 5: `read`, `write`, `dailySubmit`, `vote`, `adSubmit`, `roomCreate`, `shop` (20 an hour, every purchase route) and `admin` (60 a minute, every admin route). The Spec column names the design that owns the body.

### Player routes

| Route                | Kind     | Level     | Limit       | Input, output (summary)                                                                                                                                              | Spec                                          |
| -------------------- | -------- | --------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `daily.today`        | query    | protected | read        | none; `dailyTodaySchema` with the 7 themes of the date (S61)                                                                                                         | daily-dig                                     |
| `daily.submit`       | mutation | protected | dailySubmit | `dailySubmitInputSchema`; `dailyResultSchema`. The confidence is stored and never checked (S60)                                                                      | daily-dig                                     |
| `daily.distribution` | query    | protected | read        | `{ date, round }`; `dailyDistributionSchema`                                                                                                                         | daily-dig                                     |
| `daily.summary`      | query    | protected | read        | `{ date }`; `dailySummarySchema` with `assisted` and `powerUp` per round                                                                                             | daily-dig, power-ups                          |
| `daily.history`      | query    | protected | read        | `{ limit? }`; `dailyHistorySchema` with `assisted` per day                                                                                                           | daily-dig, power-ups                          |
| `rooms.create`       | mutation | protected | roomCreate  | `roomSettingsSchema`; `{ code, settings }`. Error `public_rooms_full`                                                                                                | ghost-rooms, room-realtime-do                 |
| `rooms.lookup`       | query    | protected | read        | `{ code }`; `roomsLookupOutputSchema`. Error `room_not_found`                                                                                                        | ghost-rooms                                   |
| `ads.list`           | query    | public    | read        | `{ campaignId? }`; `{ requests, pinned }` with `prizes` on each Request and `place` on each pinned drawing                                                           | ad-bounties                                   |
| `ads.submit`         | mutation | linked    | adSubmit    | `{ campaignId, strokes }`; `{ adId, moderationState }`                                                                                                               | ad-bounties                                   |
| `ads.report`         | mutation | linked    | write       | `{ adId }`; `{ ok }`                                                                                                                                                 | ad-bounties                                   |
| `votes.duel`         | query    | linked    | read        | `{ campaignId, skip }`; `duelSchema`. Sides come from `duelSides` on the server; pairing follows S62                                                                 | ad-bounties                                   |
| `votes.cast`         | mutation | linked    | vote        | `{ campaignId, winnerId, loserId }`; `{ ok }`. The server recomputes the side for the one-side rule (A7)                                                             | ad-bounties                                   |
| `points.balance`     | query    | protected | read        | none; `{ balance }`                                                                                                                                                  | platform                                      |
| `cosmetics.list`     | query    | protected | read        | none; `{ catalogue, inventory, balance }`                                                                                                                            | sponsor-and-cosmetics                         |
| `cosmetics.buy`      | mutation | linked    | shop        | `{ cosmeticId, idempotencyKey }`; `{ balance, item }`                                                                                                                | sponsor-and-cosmetics                         |
| `cosmetics.equip`    | mutation | protected | write       | `{ cosmeticId }`; `{ equipped }`                                                                                                                                     | sponsor-and-cosmetics                         |
| `profile.me`         | query    | protected | read        | none; `profileSchema`                                                                                                                                                | sponsor-and-cosmetics                         |
| `powerups.list`      | query    | protected | read        | none; `{ powerUps: PowerUpOffer[], balance, usesLeftToday }`                                                                                                         | power-ups                                     |
| `powerups.buy`       | mutation | linked    | shop        | `{ powerUpId, idempotencyKey }`; `{ balance, held }`. Error `held_limit`                                                                                             | power-ups                                     |
| `powerups.use`       | mutation | linked    | shop        | `{ powerUpId, context, idempotencyKey }` with a ranked, practice or room context; `{ balance, held, paidWith, proof: string \| null }`. Error `power_up_daily_limit` | power-ups                                     |
| `sponsor.tiers`      | query    | public    | read        | none; `{ tiers: SponsorTierView[], open }`                                                                                                                           | sponsor-and-cosmetics                         |
| `sponsor.checkout`   | mutation | linked    | shop        | `{ tier, ageConfirmed: true }`; `{ url }`. Error `already_owned`; `BAD_REQUEST` without the age tick (S67)                                                           | sponsor-and-cosmetics, payments-provider-port |
| `flags.get`          | query    | public    | read        | none; `{ cosmetics_shop, sponsor_page }`                                                                                                                             | feature-flags (built here, task 24)           |
| `feedback.submit`    | mutation | protected | write       | `submitFeedbackSchema` (note or rating); `{ success, id }`                                                                                                           | app-shell-and-comfort                         |
| `feedback.listMine`  | query    | protected | read        | none; feedback items                                                                                                                                                 | feedback                                      |
| `account.mergeGuest` | mutation | linked    | write       | `{ guestToken }`; `{ merged, points, items }`. Error `guest_token_invalid`                                                                                           | app-shell-and-comfort                         |

### Admin routes

Every admin route uses the `admin` limit class and answers `NOT_FOUND` to every non-admin. Every admin write records an audit row in the same transaction. Shapes are in admin-console design "Routes" and admin-access design.

| Route                                                                  | Kind     | Level      | Input, output (summary)                                                               | Spec                     |
| ---------------------------------------------------------------------- | -------- | ---------- | ------------------------------------------------------------------------------------- | ------------------------ |
| `admin.whoami`                                                         | query    | gate       | none; `{ step: "verify" }` or `{ step: "ready", role }`                               | admin-access             |
| `admin.daily.schedule`                                                 | query    | admin      | `{ from, to }`; `ScheduleDay[]` with `source` and the override's author               | daily-dig, admin-console |
| `admin.daily.override`                                                 | mutation | admin      | `{ date, themeIds[7] }`; `ScheduleDay`. Any date with no stored round                 | daily-dig Requirement 18 |
| `admin.daily.clearOverride`                                            | mutation | admin      | `{ date }`; `ScheduleDay`                                                             | daily-dig Requirement 18 |
| `admin.themeFailRates`                                                 | query    | admin      | `{ from, to }`; fail rate per theme and class                                         | daily-dig                |
| `admin.requests.list`                                                  | query    | admin      | `{ status?, cursor? }`; `Page<RequestRow>` including drafts                           | ad-bounties              |
| `admin.requests.get`                                                   | query    | admin      | `{ campaignId }`; `RequestDetail` with entries and ranks                              | ad-bounties              |
| `admin.seedCampaign`                                                   | mutation | admin      | `seedCampaignInputSchema`; `{ campaignId }`                                           | ad-bounties              |
| `admin.requests.updateDraft`                                           | mutation | admin      | `{ campaignId, ...seedCampaignInput }`; `{ campaignId }`; `CONFLICT` unless `draft`   | ad-bounties              |
| `admin.advanceCampaign`                                                | mutation | admin      | `{ campaignId, expectedStatus }`; the new status                                      | ad-bounties              |
| `admin.reviewReports`                                                  | query    | admin      | `{ cursor? }`; `Page<QueueItem>`                                                      | ad-bounties              |
| `admin.approveAd`, `admin.rejectAd`, `admin.hideAd`, `admin.restoreAd` | mutation | admin      | `{ adId }`; `{ ok }`                                                                  | ad-bounties              |
| `admin.rooms.list`                                                     | query    | admin      | none; `LobbyCard[]` from `GET /lobby/cards`                                           | room-realtime-do 9       |
| `admin.rooms.get`                                                      | query    | admin      | `{ code }`; `adminRoomViewSchema` from `GET /rooms/<CODE>/view`                       | room-realtime-do 9       |
| `admin.rooms.close`                                                    | mutation | admin      | `{ code, reason }`; `{ ok }`                                                          | room-realtime-do 9       |
| `admin.rooms.kick`                                                     | mutation | admin      | `{ code, userId, reason }`; `{ ok }`                                                  | room-realtime-do 9       |
| `admin.catalog.list`                                                   | query    | admin      | `{ kind?, rarity?, state?, q?, cursor? }`; `Page<AdminItem>`                          | sponsor-and-cosmetics    |
| `admin.catalog.create`, `admin.catalog.update`                         | mutation | admin      | `ItemInput` (update adds `id`); `AdminItem`                                           | sponsor-and-cosmetics    |
| `admin.catalog.retire`                                                 | mutation | admin      | `{ id, reason }`; `AdminItem`                                                         | sponsor-and-cosmetics    |
| `admin.catalog.uploadArt`                                              | mutation | admin      | `{ base64, alt }`; `{ artId, url, width, height }`                                    | admin-console            |
| `admin.powerups.list`                                                  | query    | admin      | `{ from, to }`; `AdminPowerUp[]`                                                      | power-ups                |
| `admin.powerups.update`                                                | mutation | admin      | `{ id, pricePoints, enabled }`; `AdminPowerUp`                                        | power-ups                |
| `admin.users.lookup`                                                   | query    | admin      | `{ q, cursor? }`; `Page<UserRow>`                                                     | admin-console            |
| `admin.users.get`                                                      | query    | admin      | `{ userId }`; `UserSummary` and the first page of each section                        | admin-console            |
| `admin.users.section`                                                  | query    | admin      | `{ userId, section, cursor }`; `Page<SectionRow>`                                     | admin-console            |
| `admin.users.adjustPoints`                                             | mutation | admin      | `{ userId, delta, reason, idempotencyKey }`; `{ balance, ledgerId, auditId }`         | admin-console            |
| `admin.users.ban`, `admin.users.unban`                                 | mutation | admin      | `{ userId, reason }`; `{ banned }`                                                    | admin-console            |
| `admin.feedback.list`                                                  | query    | admin      | `{ from, to, kind?, page?, handled?, q?, cursor? }`; `Page<FeedbackRow>`              | admin-console            |
| `admin.feedback.counts`                                                | query    | admin      | `{ from, to }`; counts per day and per page                                           | admin-console            |
| `admin.feedback.mark`                                                  | mutation | admin      | `{ id, handled }`; `FeedbackRow`                                                      | admin-console            |
| `admin.analytics.overview`                                             | query    | admin      | `{ from, to }`; the daily series of admin-console Requirement 11                      | admin-console            |
| `admin.analytics.topLabels`                                            | query    | admin      | `{ date, round }`; `{ label, count }[]`, at most 20                                   | daily-dig                |
| `admin.analytics.ads`                                                  | query    | admin      | `{ from, to }`; impressions, house cards and rate per slot and day                    | admin-console            |
| `admin.analytics.revenue`                                              | query    | admin      | `{ from, to }`; paid, refunded, disputed and net per month and tier, in minor units   | payments-provider-port   |
| `admin.staff.list`                                                     | query    | superAdmin | none; `{ superAdmins[], staff[] }`                                                    | admin-access             |
| `admin.staff.grant`, `admin.staff.revoke`, `admin.staff.resetFactor`   | mutation | superAdmin | `{ userId }`; `StaffRow` or `{ ok }`                                                  | admin-access             |
| `admin.audit.list`                                                     | query    | superAdmin | `{ from, to, actorId?, action?, targetId?, result?, id?, cursor? }`; `Page<AuditRow>` | admin-access             |
| `admin.payments.issues`                                                | query    | superAdmin | `{ cursor? }`; `Page<OrderIssue>`                                                     | payments-provider-port   |
| `admin.payments.reconcile`                                             | mutation | superAdmin | `{ orderId }`; `{ before, after }`                                                    | payments-provider-port   |
| `admin.flags.list`                                                     | query    | superAdmin | none; `{ name, value, safeDefault, source }[]`                                        | feature-flags            |

Not in the table: `rooms.recordMatch`, `points.spend` and `feedback.listAll` (R7.5; staff read feedback through `admin.feedback.list`). The match result arrives at `MATCH_RESULT_PATH` from the Room_DO, a rejected power-up proof at `POST /api/internal/powerups/void`, and every purchase goes through `cosmetics.buy`, `powerups.buy`, `powerups.use` or `sponsor.checkout`.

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

- A browser-facing procedure is every procedure in `appRouter` except the template's `example.*`: `daily`, `rooms`, `ads`, `votes`, `points`, `cosmetics`, `profile`, `powerups`, `sponsor`, `flags`, `admin` and `feedback`.
- Browser-facing procedures call `.input(routeContract[path].input)` and `.output(routeContract[path].output)` with the contract schema object, never a local copy. The `.output()` check also catches a router that returns extra keys.
- `src/server/api/contract-types.test.ts` (planned) checks with `expectTypeOf` that `RouterInputs` and `RouterOutputs` from `~/trpc/react` equal `z.input` and `z.output` of each `routeContract` entry. `make typecheck` fails on drift (R1.9).
- `src/server/api/contract.test.ts` (planned) checks that every `routeContract` key is a registered procedure and that every browser-facing procedure has a `routeContract` key.
- The frontend imports router types only from `~/trpc/react` (R1.8). Shapes come from `@repo/shared/contract`.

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
/src/app/api/webhooks/             @weishenl
/src/app/api/cron/                 @weishenl
/src/app/api/trpc/                 @weishenl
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
/workers/                          @tanzhongyan
/src/features/ghost-rooms/         @tanzhongyan
/src/app/api/internal/rooms/       @tanzhongyan
/src/app/api/internal/powerups/    @weishenl
/.kiro/specs/*/tasks.md            @weishenl
/.kiro/specs/*/tasks-backend.md    @weishenl
/.kiro/specs/*/tasks-frontend.md   @tanzhongyan
/.kiro/specs/frontend-design-direction/tasks.md  @tanzhongyan
/.kiro/specs/ghost-rooms/          @tanzhongyan
/.kiro/specs/room-realtime-do/     @tanzhongyan
/packages/shared/contract/         @tanzhongyan @weishenl
```

`.github/rulesets/main.json` sets `require_code_owner_review: true` and `required_approving_review_count: 1`. GitHub cannot require two approvals for one path, so one approval meets R4.2 only when the author is one of the two owners: the other owner is then the only code owner who can approve. A pull request that touches `packages/shared/contract/` from any other author (the third builder or a bot account) needs an approval from each owner, and the second owner to review checks both approvals before merging.

The lines for `frontend-design-direction/tasks.md`, `ghost-rooms/` and `room-realtime-do/` follow the general `tasks.md` line, so they win for those files. The ghost-rooms lines follow `/src/features/*/server/`, so room server code goes to the Room_Owner (decision A20). `/src/app/api/internal/powerups/` follows `/src/app/`, so the void route goes to the Backend_Owner.

## Error Handling

| Constant                  | Values                                                                                                                                         | Source                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `ROOM_ERROR_CODES`        | `room_full`, `not_host`, `settings_locked`, `public_rooms_full`, `room_closed`                                                                 | ghost-rooms design; room-realtime-do 3.5, 9.2           |
| `SUBMIT_REJECT_REASONS`   | `off_theme`                                                                                                                                    | room-realtime-do 1.14                                   |
| `POWER_UP_REJECT_REASONS` | `malformed`, `bad_signature`, `expired`, `wrong_player`, `wrong_room`, `wrong_turn`, `not_holder`, `not_allowed`, `power_up_limit`, `replayed` | power-ups design "Purchase_Proof"; room-realtime-do 8.9 |
| `APP_ERROR_CODES`         | every `appCode` of "Error codes" below                                                                                                         | the specs named in that table                           |
| `CLOSE_CODES`             | `kicked` 4003, `message_too_large` 4008, `replaced` 4009, `room_closed` 4010, `too_many_messages` 4029, `unauthorized` 4401                    | room-realtime-do 2.8, 2.11, 2.12, 9.2, 9.3              |

tRPC errors keep the tRPC code and put an app code in `data.appCode` next to the platform's `data.retryAfterSeconds`.

## Contract defaults (K1 to K3, K11 to K14)

All rows are defaults pending Weishen confirmation at C1. Recorded as A23 to A28 in the decisions log. No Q row is settled here.

| #   | Question                                                                        | Default in the contract                                                                                                                                                                                                                                                                            | Status                                     |
| --- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| K1  | Is `rooms.recordMatch` a browser procedure?                                     | No. The Room object posts `matchResultBodySchema` to `POST /api/internal/rooms/match-result` (`MATCH_RESULT_PATH`) with the `x-worker-secret` header (`WORKER_SECRET_HEADER`). The answer is `matchResultResponseSchema`. A repeat of a stored `matchId` returns the same answer and credits once. | Default pending Weishen confirmation at C1 |
| K2  | One purchase route or two?                                                      | One: `cosmetics.buy` `{ cosmeticId, idempotencyKey }`. Errors: `insufficient_points`, `sold_out`, `already_owned`, `link_required`. `points.spend` and the platform catalog constant are dropped. Limit class `shop`: 20 an hour per user.                                                         | Default pending Weishen confirmation at C1 |
| K3  | Names of the catalogue, inventory, equip and profile routes, and the app routes | `cosmetics.list` (catalogue, inventory and balance in one call), `cosmetics.buy`, `cosmetics.equip`, `profile.me`. App routes `/shop` and `/profile`.                                                                                                                                              | Default pending Weishen confirmation at C1 |
| K11 | Does the wire carry a tier as a number or a name?                               | A number 1 to 6 (`tierSchema`), as the daily-dig design says. The frontend port maps it to Crumb, Pebble, Nugget, Crystal, Relic, Moonstone.                                                                                                                                                       | Default pending Weishen confirmation at C1 |
| K12 | Timestamps on the wire                                                          | ISO 8601 strings (`timestampSchema`), never `Date` and never `z.date()`, so the app, the Worker and the internal route read the same shapes.                                                                                                                                                       | Default pending Weishen confirmation at C1 |
| K13 | The daily result shape                                                          | The seven-round shape of the daily-dig design: `round`, `tier`, `metres`, `totalMetres`, `layer`. `daily.today.rounds` holds the stored results.                                                                                                                                                   | Default pending Weishen confirmation at C1 |
| K14 | The Request wire shape                                                          | `requestSchema` carries `description`, `requesterName`, `requesterLink`, `referenceImage` (S58). The wire keeps the key `campaignId` for ids in inputs. `admin.seedCampaign` takes `referenceImage: { base64, alt } or null`. `ads.list` returns `{ requests, pinned }`.                           | Default pending Weishen confirmation at C1 |

## Error codes

The server raises a tRPC error and puts the stable machine code in `data.appCode`. The client branches on `appCode`, then on the tRPC code, and never on the message. `APP_ERROR_TABLE`, `TRPC_HTTP_STATUS` and `PLATFORM_ERROR_TABLE` in `errors.ts` are the source; this table copies them for reading.

| `appCode`                 | tRPC code               | HTTP | Raised by                                                                                                       |
| ------------------------- | ----------------------- | ---- | --------------------------------------------------------------------------------------------------------------- |
| `insufficient_points`     | `BAD_REQUEST`           | 400  | `cosmetics.buy`, `powerups.buy`, `powerups.use`: balance below price                                            |
| `sold_out`                | `CONFLICT`              | 409  | `cosmetics.buy`, stock zero                                                                                     |
| `already_owned`           | `CONFLICT`              | 409  | `cosmetics.buy`, inventory row exists; `sponsor.checkout`, a paid Order for the tier exists                     |
| `not_for_sale`            | `CONFLICT`              | 409  | `cosmetics.buy` for an ended, retired or non-points item (sponsor-and-cosmetics)                                |
| `feature_disabled`        | `NOT_FOUND`             | 404  | shop and sponsor procedures while their flag is off (feature-flags)                                             |
| `link_required`           | `FORBIDDEN`             | 403  | any `linked` procedure called by a guest, including `powerups.buy` and `powerups.use`                           |
| `banned`                  | `FORBIDDEN`             | 403  | any `protected` mutation by a banned player (admin-console 9.9)                                                 |
| `power_up_not_allowed`    | `BAD_REQUEST`           | 400  | `powerups.buy`, `powerups.use`: the power-up is switched off or not allowed in the mode                         |
| `power_up_limit`          | `CONFLICT`              | 409  | `powerups.use`: a use exists for this ranked round or room turn (A29)                                           |
| `power_up_daily_limit`    | `CONFLICT`              | 409  | `powerups.use`: the player has used `POWERUP_DAILY_USES_MAX` power-ups today (A35)                              |
| `held_limit`              | `CONFLICT`              | 409  | `powerups.buy`: the player already holds `POWERUP_HELD_MAX` of that power-up (A35)                              |
| `guest_token_invalid`     | `BAD_REQUEST`           | 400  | `account.mergeGuest`: the guest token is invalid, expired, not anonymous or the caller's own                    |
| `round_closed`            | `CONFLICT`              | 409  | `powerups.use`: a ranked context names another date or a submitted round                                        |
| `round_already_submitted` | `CONFLICT`              | 409  | `daily.submit` repeat with a different payload (same payload returns the stored result)                         |
| `reference_image_invalid` | `BAD_REQUEST`           | 400  | `admin.seedCampaign`, `admin.requests.updateDraft`: wrong type, size, side or alt text                          |
| `moderation_flagged`      | `BAD_REQUEST`           | 400  | `admin.seedCampaign` picture, `ads.submit` drawing                                                              |
| `moderation_unavailable`  | `INTERNAL_SERVER_ERROR` | 500  | moderation call failed; nothing stored, staff retry                                                             |
| `request_not_open`        | `CONFLICT`              | 409  | `ads.submit`, `votes.cast` outside the window                                                                   |
| `room_not_found`          | `NOT_FOUND`             | 404  | `rooms.lookup`                                                                                                  |
| `public_rooms_full`       | `CONFLICT`              | 409  | `rooms.create` for a public room when the Lobby is full (room-realtime-do 3.4)                                  |
| none                      | `UNAUTHORIZED`          | 401  | no session on a protected procedure                                                                             |
| none                      | `TOO_MANY_REQUESTS`     | 429  | limit class exhausted; `data.retryAfterSeconds` is set                                                          |
| none                      | `NOT_FOUND`             | 404  | any `admin.*` call by a caller who is not an admin at AAL2, and any `superAdmin` route called by Staff, no hint |

`link_required` keeps the message "Link your account to do this" so the existing `isLinkRequired` helper still matches while the frontend moves to `appCode`.

## Admin gate

Spec sources: [admin-access](../admin-access/requirements.md) 1 to 3.

- `adminProcedure` answers `NOT_FOUND` with no message hint for a signed-out caller, a guest, a linked non-admin, an allowlisted user below AAL2, and a Staff user calling a Super_Admin procedure. The body and status match an unknown route.
- `admin.whoami` (query, level `gate`) is the probe. It answers a Listed_User below AAL2 with `{ step: "verify" }`, an admin with `{ step: "ready", role }`, and everyone else with `NOT_FOUND` (admin-access 6.5). The not-found page calls it only on `/admin` URLs with a linked session, to show the TOTP step-up. No page links to `/admin`.
- The `/admin` layout reads the signed `__Host-os_admin` cookie (admin-access Requirement 5) and renders `notFound()` without it. Until admin-access backend task 5 merges, `src/app/admin/page.tsx` keeps returning `notFound()`.
- The frontend does no role check the server does not repeat. Each admin procedure still checks the allowlist and AAL2 on its own.

## WebSocket token acceptance

Spec sources: [room-realtime-do](../room-realtime-do/requirements.md) auth requirements 1 to 3.

- The browser cannot set headers on a WebSocket upgrade, so the frontend sends the Supabase access token as `?token=<jwt>` on `wss://<worker>/rooms/<CODE>` and `wss://<worker>/lobby` (`socket-channel.ts` already does, URL-encoded).
- The Worker reads `token` from the query string, verifies the signature, `exp` and `aud` against the Supabase key held as a binding (JWKS if the project uses signing keys, otherwise the shared secret; question 2 of room-realtime-do stays open), and takes the user id and `is_anonymous` from the token only.
- Missing, malformed, expired or badly signed token: the Worker answers the upgrade with HTTP 401 and no body detail, and never opens a socket. A browser sees a socket that never opened; the frontend then refreshes the session once and retries (`refreshToken`). Unknown room code: HTTP 404.
- A token that expires while the socket is open does not close the socket. The Worker checks `exp` only at upgrade. When the client reconnects with a new token, an older socket of the same user closes with `replaced` (4009).
- Close code `unauthorized` (4401) is for a socket the Worker accepted and must then drop for an auth reason, for example a server restart that finds the token invalid on re-verification. The frontend treats 4401 like a refused upgrade: refresh once, then show the sign-in prompt.
- The Worker never logs the token or the full URL; it logs the path without the query string.
- The same-site rooms call `rooms.create` uses the `Authorization: Bearer` header over HTTPS, so the token is not in a URL there.

## Port swap

Five ports run on fixtures today: `DailyRunPort`, `RoomDirectory`, `RequestsPort`, `ShopPort` and `ProfilePort`. `port-swap.md` lists, per port, the fixture file, the one factory call to change, the target procedures and the mapping. Each swap keeps the port interface (R8.2). After the swap the page builds the tRPC adapter, and Storybook and tests keep passing a Fixture_Port explicitly. A Fixture_Port that no story or test imports is deleted in the same pull request (R3.7, R8.4).

## Routers no other spec builds

| Router  | File                                                 | Bodies follow | Owner         |
| ------- | ---------------------------------------------------- | ------------- | ------------- |
| `flags` | `src/features/shop/server/flags-router.ts` (task 24) | feature-flags | Backend_Owner |

Every other router comes from its spec: `cosmetics`, `sponsor` and `profile` from sponsor-and-cosmetics (S4, S5, S7), `powerups` and the void route from power-ups (B4, B5), `account` from app-shell-and-comfort (ticket 16), and `admin` at `src/features/admin/server/router.ts` from admin-access and admin-console. Rules for each: `.input()` and `.output()` from `routeContract`; user-owned reads and writes filtered by `ctx.ownerId` with a database test for a second player (R9.3); purchases idempotent on `idempotencyKey`; points move only through the platform ledger functions. Every call to the Worker goes through one helper, `src/server/worker-client.ts` (task 26), which `rooms.create` and the admin room routes share.

## Local development

One machine runs the whole game (R10). Ports:

| Process        | Command inside `make dev-all`                   | Address                                                                     |
| -------------- | ----------------------------------------------- | --------------------------------------------------------------------------- |
| Local Supabase | `supabase start`                                | API `127.0.0.1:54321`, Postgres `127.0.0.1:54322`, Studio `127.0.0.1:54323` |
| Migrations     | `DATABASE_URL=<local Supabase> make db-migrate` | once, before the others                                                     |
| Worker         | `make workers-dev` (`wrangler dev`)             | `http://127.0.0.1:8787`                                                     |
| App            | `make dev`                                      | `http://localhost:3000`                                                     |

- `make dev-all` runs `scripts/dev-all.ts` with Bun. It starts Supabase, waits for its health check, migrates, then starts the Worker and the app as child processes with prefixed output, and stops all of them on Ctrl-C. It needs no new dependency.
- The app's `.env` sets `NEXT_PUBLIC_ROOMS_URL=ws://127.0.0.1:8787`, `WORKER_URL=http://127.0.0.1:8787`, and the same `WORKER_SECRET` and `POWERUP_PROOF_SECRET` as `workers/.dev.vars`.
- `supabase/config.toml`: `[auth] enable_anonymous_sign_ins = true`, `enable_manual_linking = true`; `[auth.external.google]` and `[auth.external.discord]` enabled with `client_id = "env(SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID)"`, `secret = "env(SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET)"` and the Discord pair, and the redirect `http://127.0.0.1:54321/auth/v1/callback`; `[auth.mfa.totp] enroll_enabled = true`, `verify_enabled = true`; `[realtime] enabled = false`.
- Without Google or Discord keys, anonymous play, rooms and the Daily still work; linking, voting and admin sign-in need one provider.
- `*.db.test.ts` keep using compose Postgres (`docker-compose up -d postgres`), so `make test` never needs Supabase (R10.5).
- The mock room server (`make mock-rooms`) stays for C2 and end-to-end tests on fakes; it listens on the same port as `wrangler dev`, so only one of the two runs at a time.

## Testing Strategy

Unit tests sit next to each contract file. `index.test.ts` checks the barrel exports every public name, including each `match/` function and the Room_Machine (R1.6). The drift tests of the tRPC section run in `make verify`. Property tests use `fast-check` and are listed below.

## Correctness Properties

- **P1. Message round-trip.** For any valid client, server or lobby message, JSON serialise then `parseMessage` gives an equal message. Validates: 2.5.
- **P2. Parse never throws.** For any JSON value, `parseMessage` returns a message or `null`. Validates: 2.6.
- **P3. Fixture coverage.** Every `routeContract` output and every message `type` has a fixture that its schema accepts. Validates: 3.1, 3.4.
- **P4. Purity.** No non-test file in the contract imports outside `zod` and `packages/shared/`. Validates: 1.2.

## Conflicts for the owners

| #   | Conflict                                                                                                                                                                                                                        | Recommended default                                                                                      | Answer                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| K1  | `rooms.recordMatch` is a browser mutation in the platform route table (4.2), but ghost-rooms and room-realtime-do R6 save results through a server-only route and say no browser procedure records a match.                     | Remove `rooms.recordMatch` from the platform table; `api/rooms.ts` holds only the internal route body.   | Default pending Weishen confirmation at C1; applied in `packages/shared/contract/api/` |
| K2  | `points.spend` (platform 9.8, 9.9, catalog constant, `CONFLICT` error) and sponsor-and-cosmetics R2 (cosmetics table, stock, idempotency key, `insufficient_points`, `sold_out`, `already_owned`) describe the same purchase.   | One purchase route that follows sponsor-and-cosmetics; drop `points.spend` and the catalog constant.     | Default pending Weishen confirmation at C1; applied in `packages/shared/contract/api/` |
| K3  | No spec names the catalogue, inventory, equip or profile routes.                                                                                                                                                                | `cosmetics.list`, `cosmetics.buy`, `cosmetics.equip`, `profile.me`. Owners confirm before task 6 merges. | Default pending Weishen confirmation at C1; applied in `packages/shared/contract/api/` |
| K4  | `pickNextTheme(pool, usedThemeIds, tombstones)` in recognition-and-confirm 4.4 has three parameters; ghost-rooms design and tasks add `random`.                                                                                 | Keep the injected `random` as a fourth parameter and update recognition-and-confirm 4.4.                 | Default adopted, BE owner confirms at C1                                               |
| K5  | The room submit message is `submit`, answered by `submit_rejected` when off theme.                                                                                                                                              | Update T7 to `submit` and `submit_rejected`.                                                             | Default adopted, BE owner confirms at C1; T7 in TRACKER updated                        |
| K6  | ghost-rooms tasks.md task 1 also creates `room-settings.ts`, `room-messages.ts` and `rates.ts`.                                                                                                                                 | Tasks 3 and 4 here own those files; mark ghost-rooms task 1 as covered by them.                          | Default adopted, BE owner confirms at C1                                               |
| K7  | daily-dig, ad-bounties and feedback hold route schemas in their feature `schemas/` folders; R1.1 puts every shape that crosses the browser in the contract.                                                                     | Move them (task 6); the features keep server-only helpers.                                               | Default adopted, BE owner confirms at C1                                               |
| K8  | Lobby message names, the inventory source for a points purchase (`shop`), `CLOSE_CODES` and the app error `link_required` (the link-account error of sponsor-and-cosmetics Requirement 3.6) are new names that no spec defines. | Use the names in this design.                                                                            | Default adopted, BE owner confirms at C1                                               |
| K9  | `match_end` then `credited` is described as one message sent twice in ghost-rooms design.                                                                                                                                       | A second message type `match_credited`.                                                                  | Default adopted, BE owner confirms at C1                                               |
| K10 | The open question on who owns the admin console UI is still open.                                                                                                                                                               | Zhong Yan builds the screens, Weishen the admin routes (requirements default).                           | Default adopted, BE owner confirms at C1                                               |
