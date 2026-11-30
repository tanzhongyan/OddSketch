# Port swap: fixtures to tRPC and the Worker

Audience: Zhong Yan (frontend swap, task 17 of `tasks.md`) and Weishen (the procedures behind each row). Every port keeps its interface; only the factory behind it changes, so no screen or hook changes. Shapes come from `@repo/shared/contract`; run `bun run test:unit packages/shared/contract` to see them parse.

Status: the three ports run on fixtures today. Each swap needs the backend task named in its section (`tasks-backend.md`).

## Shared client facts

- The tRPC client lives in `src/trpc/react.tsx`. It signs every visitor in as a guest (`ensureGuestSession`) and sends `Authorization: Bearer <access token>` through `buildTrpcHeaders(getAccessToken)`. A port that needs tRPC outside React uses the same client factory; do not add a second client.
- Errors: a failed call carries `error.data.code` (tRPC code) and `error.data.appCode` (see "Error codes" in `design.md`). `PortError` in `ad-bounties/lib/requests-port.ts` keeps its shape: `data.code`. Add `data.appCode` to it when a screen needs one.
- Timestamps are ISO strings. Drawings are `Drawing` from the contract.
- Swap steps for any port: 1) write `create<Name>TrpcPort(client)` next to the fixture port; 2) add a contract test that feeds `routeFixtures` through it with a fake client; 3) switch the one factory call named below; 4) keep the fixture port for stories and tests; 5) run `make verify`.

## 1. DailyRunPort

| Item          | Value                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------- |
| Interface     | `src/features/daily-dig/run/port.ts` (`DailyRunPort`)                                       |
| Fixture       | `src/features/daily-dig/run/fixture-port.ts` with data in `run/fixtures.ts`                 |
| Factory call  | the daily page passes `createFixtureRunPort()`; replace it with `createTrpcRunPort(client)` |
| Backend needs | B4 daily router on the seven-round shape                                                    |

| Port method                     | Target procedure     | Input mapping                              | Output mapping                                                                                                                                             |
| ------------------------------- | -------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `today()`                       | `daily.today`        | none                                       | `RunToday` equals `DailyToday`. `rounds` are the stored results; resume at round `rounds.length + 1`.                                                      |
| `submit(input)`                 | `daily.submit`       | `RunSubmitInput` equals `DailySubmitInput` | `RunResult` equals `DailyResult` except `tier`: wire is 1 to 6, the model uses `"crumb"` to `"moonstone"`. Map with the `TIERS` array (`TIERS[tier - 1]`). |
| `distribution({ date, round })` | `daily.distribution` | same                                       | `RunDistribution` equals `DailyDistribution`.                                                                                                              |
| `summary({ date })`             | `daily.summary`      | same                                       | `RunSummary` equals `DailySummary` except `rounds[].tier` (same tier map).                                                                                 |

Rules to keep: a timeout or a skip sends `label: null, confidence: 0` and the server stores a fail round (S6). A repeat of a stored round returns the stored result, so a retry after a network error is safe. The offline pending queue (`run/pending-queue.ts`) replays `submit` unchanged.

## 2. RoomDirectory and the room sockets

| Item          | Value                                                                                                 |
| ------------- | ----------------------------------------------------------------------------------------------------- |
| Interface     | `src/features/ghost-rooms/realtime/room-directory.ts` (`RoomDirectory.create(settings)`)              |
| Fixture       | `createHttpRoomDirectory(wsBase, fetch, getToken)`, which posts to the mock room server `POST /rooms` |
| Target        | tRPC `rooms.create`; the sockets stay on the Worker                                                   |
| Backend needs | B5 `rooms.create` and `rooms.lookup`; B8 Worker token check and room init                             |

| Port method / call        | Target                                                        | Mapping                                                                                                                                                  |
| ------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create(settings)`        | `rooms.create` `{ settings }`                                 | Output `{ code }`. `TOO_MANY_REQUESTS` becomes `RoomRateLimitedError(retryAfterSeconds)`. Any other error becomes the existing generic error.            |
| join by code (new, small) | `rooms.lookup` `{ code }`                                     | Output `RoomsLookupOutput`. `NOT_FOUND` with `appCode: "room_not_found"` shows "No room with that code". Use before opening a socket to a typed-in code. |
| room socket               | `wss://<NEXT_PUBLIC_ROOMS_URL host>/rooms/<CODE>?token=<jwt>` | Unchanged: `socket-channel.ts` already appends the token. See "WebSocket token acceptance" in `design.md`.                                               |
| lobby socket              | `wss://<host>/lobby?token=<jwt>`                              | Unchanged.                                                                                                                                               |

Swap step: in the code that builds the directory (where `createHttpRoomDirectory` is called with `roomsBaseUrl()`), call `createTrpcRoomDirectory(client)` when the deployment has the Worker, and keep the HTTP directory only when `NEXT_PUBLIC_ROOMS_URL` points at the mock server in e2e. Message shapes are unchanged by this swap; `room-protocol.ts` moves to the contract in tasks 3, 4 and 14.

## 3. RequestsPort (Doodle Requests)

| Item          | Value                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------- |
| Interface     | `src/features/ad-bounties/lib/requests-port.ts` (`RequestsPort`)                            |
| Fixture       | `src/features/ad-bounties/lib/fixture-port.ts`                                              |
| Factory call  | `src/features/ad-bounties/hooks/use-requests-port.ts`, the only place that creates the port |
| Backend needs | B6 requests routers on the S58 shape, B7 admin routes                                       |

| Port method                               | Target procedure                                    | Mapping                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `billboard({ campaignId? })`              | `ads.list`                                          | Output `{ requests, pinned }` replaces `{ campaigns, ads }`. A `BillboardCampaign` becomes `DoodleRequest`: `brief` is `description`, `brand` is `requesterName` (nullable), `link` is `requesterLink`, `prize` is `rewardCosmeticId` (show the cosmetic name from `cosmetics.list`), `endsAt` is `drawEndsAt`, `votingEndsAt` is `voteEndsAt`. A pinned `BillboardAd` has `requesterName`, `requesterLink`, `rewardCosmeticId`. New field `referenceImage: { url, alt } or null`: render `<img src={url} alt={alt}>`; the URL is on the app's own domain. |
| `submit({ campaignId, strokes })`         | `ads.submit`                                        | Same input. Output `{ adId, moderationState }` unchanged. `moderation_flagged` and `request_not_open` are the two errors to show.                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `duel({ campaignId, skip })`              | `votes.duel`                                        | Output `{ done: true }` or `{ done: false, campaignId, left, right, description, referenceImage, requesterName }`. `brand` and `brief` of the old `Duel` are replaced by `requesterName` and `description`.                                                                                                                                                                                                                                                                                                                                                |
| `cast({ campaignId, winnerId, loserId })` | `votes.cast`                                        | Same input, output `{ ok: true }`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `report({ adId })`                        | `ads.report`                                        | Same.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `reviewReports()`                         | `admin.reviewReports`                               | Output is `ReportQueue`, the same as `ReportedAd[]`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `approve`, `reject`, `hide`               | `admin.approveAd`, `admin.rejectAd`, `admin.hideAd` | Same input `{ adId }`, output `{ ok: true }`. A non-admin gets `NOT_FOUND`: the screen shows the 404 page.                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

Type work in step 1: change `src/features/ad-bounties/types.ts` to re-export the contract types (`DoodleRequest`, `PinnedDrawing`, `Duel`, `ReportQueue`) and update the screens that read `brand`, `brief` and `prize`. Team-made Requests have `requesterName: null`: the screens already show no requester line then (`requester-line`).

## Proof

- Unit: each tRPC port gets a test that feeds `routeFixtures` through a fake client and compares with the fixture port's output shape.
- C2: `make stories-build e2e` with `make mock-rooms` running, on fixture ports.
- C4: one daily submission, one room match and one Request vote on local Supabase with the tRPC ports.
