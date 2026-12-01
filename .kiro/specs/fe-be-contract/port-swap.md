# Port swap: fixtures to tRPC and the Worker

Audience: Zhong Yan (frontend swap, task 17 of `tasks.md`, and the room procedures) and Weishen (the other procedures behind each row). Every port keeps its interface; only the factory behind it changes, so no screen or hook changes beyond the factory call. Shapes come from `@repo/shared/contract`; run `bun run test:unit packages/shared/contract` to see them parse.

Status: five ports run on fixtures today: `DailyRunPort`, `RoomDirectory`, `RequestsPort`, `ShopPort` and `ProfilePort`. Each swap needs the backend task named in its section. The swap tickets are task 17.1 to 17.5 of `tasks.md`.

## Shared client facts

- The tRPC client lives in `src/trpc/react.tsx`. It signs every visitor in as a guest (`ensureGuestSession`) and sends `Authorization: Bearer <access token>` through `buildTrpcHeaders(getAccessToken)`. A port that needs tRPC outside React uses the same client factory; do not add a second client.
- Errors: a failed call carries `error.data.code` (tRPC code) and `error.data.appCode` (see "Error codes" in `design.md`). `PortError` in `ad-bounties/lib/requests-port.ts` keeps its shape: `data.code`. Add `data.appCode` to it when a screen needs one.
- Timestamps are ISO strings. Drawings are `Drawing` from the contract.
- Swap steps for any port: 1) write `create<Name>TrpcPort(client)` next to the fixture port; 2) add a contract test that feeds `routeFixtures` through it with a fake client; 3) switch the one factory call named below; 4) delete the fixture port if no story or test imports it, or keep it for those only; 5) run `make verify`.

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

| Item          | Value                                                                                                             |
| ------------- | ----------------------------------------------------------------------------------------------------------------- |
| Interface     | `src/features/ghost-rooms/realtime/room-directory.ts` (`RoomDirectory.create(settings)`)                          |
| Fixture       | `createHttpRoomDirectory(wsBase, fetch, getToken)`, which posts to the mock room server `POST /rooms`             |
| Target        | tRPC `rooms.create`; the sockets stay on the Worker                                                               |
| Backend needs | ghost-rooms task 9 (`rooms` router on the Worker client of fe-be-contract task 26); room-realtime-do tasks 4 to 6 |

| Port method / call        | Target                                                        | Mapping                                                                                                                                                                                                                                                           |
| ------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create(settings)`        | `rooms.create` `{ settings }`                                 | Output `{ code }`. `TOO_MANY_REQUESTS` becomes `RoomRateLimitedError(retryAfterSeconds)`. `CONFLICT` with `appCode: "public_rooms_full"` becomes `PublicRoomsFullError`, so the screen offers a private room. Any other error becomes the existing generic error. |
| join by code (new, small) | `rooms.lookup` `{ code }`                                     | Output `RoomsLookupOutput`. `NOT_FOUND` with `appCode: "room_not_found"` shows "No room with that code". Use before opening a socket to a typed-in code.                                                                                                          |
| room socket               | `wss://<NEXT_PUBLIC_ROOMS_URL host>/rooms/<CODE>?token=<jwt>` | Unchanged: `socket-channel.ts` already appends the token. See "WebSocket token acceptance" in `design.md`.                                                                                                                                                        |
| lobby socket              | `wss://<host>/lobby?token=<jwt>`                              | Unchanged.                                                                                                                                                                                                                                                        |

Swap step: in the code that builds the directory (where `createHttpRoomDirectory` is called with `roomsBaseUrl()`), call `createTrpcRoomDirectory(client)` when the deployment has the Worker, and keep the HTTP directory only when `NEXT_PUBLIC_ROOMS_URL` points at the mock server in e2e. Message shapes are unchanged by this swap; `room-protocol.ts` moves to the contract in tasks 3, 4 and 14.

The swap does not stop at the directory: `NEXT_PUBLIC_ROOMS_URL` points at the Worker in every deployment, and at the mock room server only in e2e runs on fakes.

## 3. RequestsPort (Doodle Requests)

| Item          | Value                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------- |
| Interface     | `src/features/ad-bounties/lib/requests-port.ts` (`RequestsPort`)                            |
| Fixture       | `src/features/ad-bounties/lib/fixture-port.ts`                                              |
| Factory call  | `src/features/ad-bounties/hooks/use-requests-port.ts`, the only place that creates the port |
| Backend needs | `tasks-backend.md` B5 (Requests routers) and B6 (admin routes), fe-be-contract task 19.7    |

| Port method                               | Target procedure                                    | Mapping                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `billboard({ campaignId? })`              | `ads.list`                                          | Output `{ requests, pinned }` replaces `{ campaigns, ads }`. A `BillboardCampaign` becomes `DoodleRequest`: `brief` is `description`, `brand` is `requesterName` (nullable), `link` is `requesterLink`, `prize` is `prizes` (entry points and places; show each place's cosmetic name from `cosmetics.list`), `endsAt` is `drawEndsAt`, `votingEndsAt` is `voteEndsAt`. A pinned `BillboardAd` has `requesterName`, `requesterLink` and `place`. New field `referenceImage: { url, alt } or null`: render `<img src={url} alt={alt}>`; the URL is on the app's own domain. |
| `submit({ campaignId, strokes })`         | `ads.submit`                                        | Same input. Output `{ adId, moderationState }` unchanged. `moderation_flagged` and `request_not_open` are the two errors to show.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `duel({ campaignId, skip })`              | `votes.duel`                                        | Output `{ done: true }` or `{ done: false, campaignId, left, right, description, referenceImage, requesterName }`. `brand` and `brief` of the old `Duel` are replaced by `requesterName` and `description`.                                                                                                                                                                                                                                                                                                                                                                |
| `cast({ campaignId, winnerId, loserId })` | `votes.cast`                                        | Same input, output `{ ok: true }`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `report({ adId })`                        | `ads.report`                                        | Same.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `reviewReports()`                         | `admin.reviewReports`                               | Output is `ReportQueue`, the same as `ReportedAd[]`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `approve`, `reject`, `hide`               | `admin.approveAd`, `admin.rejectAd`, `admin.hideAd` | Same input `{ adId }`, output `{ ok: true }`. A non-admin gets `NOT_FOUND`: the screen shows the 404 page.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

Type work in step 1: change `src/features/ad-bounties/types.ts` to re-export the contract types (`DoodleRequest`, `PinnedDrawing`, `Duel`, `ReportQueue`) and update the screens that read `brand`, `brief` and `prize`. Team-made Requests have `requesterName: null`: the screens already show no requester line then (`requester-line`).

## 4. ShopPort

| Item          | Value                                                                                                                                                     |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Interface     | `src/features/shop/ports.ts` (`ShopPort`)                                                                                                                 |
| Fixture       | `createFixturePorts` in `src/features/shop/fixtures.ts`                                                                                                   |
| Factory call  | `src/features/shop/ports-provider.tsx`: the default `createFixturePorts({ scenario })` becomes `createTrpcPorts(client)`; stories pass `ports` explicitly |
| Backend needs | sponsor-and-cosmetics S4 (`cosmetics` router), power-ups backend B4                                                                                       |

| Port method  | Target procedure  | Mapping                                                                                                                                  |
| ------------ | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `list()`     | `cosmetics.list`  | Same shape, `CosmeticsListOutput`.                                                                                                       |
| `buy(input)` | `cosmetics.buy`   | Same input. Errors become `PortError(appCode)`: `insufficient_points`, `sold_out`, `already_owned`, `link_required`, `feature_disabled`. |
| `equip(id)`  | `cosmetics.equip` | `{ cosmeticId }` in, `{ equipped }` out.                                                                                                 |

## 5. ProfilePort

| Item          | Value                                                              |
| ------------- | ------------------------------------------------------------------ |
| Interface     | `src/features/shop/ports.ts` (`ProfilePort`)                       |
| Fixture       | `createFixturePorts` in `src/features/shop/fixtures.ts`            |
| Factory call  | the same `ports-provider.tsx` default as ShopPort                  |
| Backend needs | sponsor-and-cosmetics S5 (`profile` router), `tasks-backend.md` B4 |

| Port method      | Target procedure | Mapping                                                                        |
| ---------------- | ---------------- | ------------------------------------------------------------------------------ |
| `me()`           | `profile.me`     | Same shape, `Profile`.                                                         |
| `history(limit)` | `daily.history`  | `{ limit }` in, `DailyHistory` out.                                            |
| `streak()`       | `daily.summary`  | `{ date }` of the latest `history` entry; `streak` of the output, 0 when none. |

## Proof

- Unit: each tRPC port gets a test that feeds `routeFixtures` through a fake client and compares with the fixture port's output shape.
- C2: `make stories-build e2e` with `make mock-rooms` running, on fixture ports.
- C4: `make dev-all`, then one daily run, one room match in two browsers, one Request vote, one shop purchase and one equip from the profile, all on the tRPC ports.
