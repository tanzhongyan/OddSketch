# Implementation Plan: Ghost Rooms (frontend)

**Goal:** Build the screens and browser wiring for Ghost Rooms: the room list, lobby, match, turn result and match end screens, the power-up flow of a turn, the WebSocket transport and the React hook over it.

**Architecture:** The browser sends intent and renders what the Room_DO sends. The transport implements `ChannelLike` over one WebSocket to the Realtime_Worker. A session store folds server messages into a `RoomView`. A hook exposes it with `useSyncExternalStore`. Screens hold no game rules. The room list rules live in `lib/room-list.ts` and the home village reuses them.

**Tech Stack:** React 19, Next.js 16 App Router, tRPC 11 through `~/trpc/react`, Supabase Auth client through `~/features/auth`, Tailwind 4 tokens, `src/shared/components/ui/`, Storybook, Playwright.

**Spec:** `.kiro/specs/ghost-rooms/requirements.md` and `design.md`; `room-settings-and-rules` Requirement 8 for the power-up rules. Backend plan: `tasks.md`. Both plans belong to Zhong Yan (`@tanzhongyan`, decisions A20). Unbuilt UI tickets are built by Claude Opus 5.5 and marked `(FE, Opus 5.5)`.

## Screens in this spec

| Screen       | Route                              | Task         |
| ------------ | ---------------------------------- | ------------ |
| Room list    | `/rooms`                           | F4, F11, F12 |
| Room lobby   | `/rooms/[code]` while in the lobby | F5, F12      |
| Room match   | `/rooms/[code]` while playing      | F6, F13      |
| RedeemDialog | shared dialog over the match       | F13          |
| Turn result  | overlay on the match for 3 s       | F7           |
| Match end    | `/rooms/[code]` after `match_end`  | F7           |

`/rooms/[code]` is one page because one WebSocket stays open from lobby to results (R2.6). Each screen has ready, loading, empty and error states where they apply.

## Contract from backend

Frontend code imports message types, constants and settings from `packages/shared/contract`, and tRPC procedures through `~/trpc/react`. It never imports `~/server/**` or `workers/`.

| Name                                                           | Where                                      | Behaviour                                                                                              |
| -------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Message unions, `PROTOCOL_VERSION`, `parseMessage`             | `packages/shared/contract`                 | typed WebSocket messages, including `power_up`, `power_up_applied`, `power_up_rejected`                |
| `roomSettingsSchema`, `SETTING_LIMITS`                         | `packages/shared/contract`                 | form bounds and defaults, no second copy                                                               |
| Rate constants, `PUBLIC_ROOMS_MAX`                             | `packages/shared/contract`                 | `STROKE_BATCH_MS`, `GUESS_BROADCAST_MS`, `INFERENCE_INTERVAL_MS`, the 20-room cap                      |
| `fuseMs(settings, lap)`                                        | `packages/shared/contract`                 | full fuse length for the Fuse_Balloon                                                                  |
| `rooms.create`, `rooms.lookup`                                 | tRPC                                       | `TOO_MANY_REQUESTS` carries `data.retryAfterSeconds`; `CONFLICT` carries `appCode` `public_rooms_full` |
| Power-up button, effect views, `usePowerUp`                    | `~/features/power-ups`                     | name, cost, balance; the room redeem returns a Purchase_Proof                                          |
| `RedeemDialog`                                                 | `~/shared/components/crayon/redeem-dialog` | shop-and-profile F5; the `sheet` placement keeps the Fuse_Balloon in view                              |
| `ChannelLike` double and fixtures                              | `packages/shared/contract`                 | for Storybook and tests (fe-be-contract)                                                               |
| `recognizeDoodle`, `preloadRecognizer`, submit button          | recognition-and-confirm                    | top-1 guess and the `Pass it` button                                                                   |
| `useRemoteCanvas`, `DrawingCanvas`, `StaticCanvas`, `ToolDock` | `~/features/canvas-engine`                 | strokes in and out                                                                                     |
| `getSupabaseBrowserClient`, `ensureGuestSession`               | `~/features/auth`                          | access token for the WebSocket, linked state for power-ups                                             |

## Global Constraints

- Verification is `make typecheck`, `make lint`, `make anti-slop`, `make knip`, a Storybook story for every visible component (`make stories-build`) and the Playwright specs named per ticket. No `*.test.tsx`.
- `"use client"` files never import `~/server/**` or `server-only`. Features are imported through their barrel.
- Use tokens from `packages/shared/tokens.ts` and primitives from `src/shared/components/ui/`.
- Render every received string (handles, chat, labels, prompts, Room_Names) as React text, never as HTML. Clamp handles for display.
- Copy fixed by the spec: "Room full or gone" with a link to `/rooms` (R2.2); "No public rooms yet" with "Create a room and copy the invite link to bring friends in." (R3.12); the public-cap message, "Make it private" and "Cancel" (R1.8); a toast naming the new host (R10.3); the power-up lines of R18.
- Colour is never the only carrier of a state: the balloon also changes shape and motion and shows no seconds number outside reduced motion, and a Room_State always has a text label.
- A click-through check runs at 375 px and 1440 px in Light and Dark, with the listed actions, plus an axe run with zero violations. Screenshots alone never count.
- Playwright specs run with `make mock-rooms` and `make dev` started, with `NEXT_PUBLIC_ROOMS_URL=ws://localhost:8787`, unless a ticket names `make dev-all`.
- Dependency rationale goes in the pull request description and ADR 0003.
- Commits: Conventional Commits, explicit paths.
- Shared files: app-shell-and-comfort tickets 8 (`useDockHidden` in `room-screen.tsx`) and 9 (`RatingAsk` in `match-end.tsx`) each add one line to this feature's components; rebase on them, do not redo them.

## Review Focus

- Opening `/rooms/ABCD` twice in one tab opens one WebSocket, and leaving the page closes it (F3).
- A phone with the keyboard open on the match screen keeps the chat input visible and the canvas steady (F6).
- A spectator sees the match, the top-1 guess and chat, and has no canvas or power-up controls (F6, F13).
- A 40-character or emoji-only handle does not break the player ring or the podium (F6, F7).
- The host leaves and the toast shows once (F6).
- A theme change while the Fuse_Balloon inflates or pops shows the new colours on the next animation beat (frontend-design-direction R4.4; F6).
- There is no pick window: the balloon pops when the fuse ends, and `Pass it: <top guess>` submits the top-1 guess at any time, with no confidence floor (F6).
- The balloon size comes from the received fuse duration, so a late joiner sees the right size, including after a `power_up_applied` (F6, F13).
- Twenty rooms at 375 px: every Room_Name is readable, nothing is hidden behind "show more", and full rooms are not links (F11).
- The fuse keeps moving while the power-up dialog is open, and the dialog never covers the balloon (F13).
- A `power_up_applied` for an old turn id or an older `seq` changes nothing (F13).

## Tasks

- [x] F1. (FE) WebSocket transport
  - Files: create `src/features/ghost-rooms/realtime/socket-channel.ts`, `reconnect.ts`
  - Produces: `ChannelLike` over a WebSocket to `/rooms/<CODE>` and `/lobby`, token from the Supabase session, one refresh and retry on 401, reconnect with exponential backoff capped at 5 seconds, a `hello` version check that raises the "update the page" state, every incoming message through `parseMessage`
  - Proof: `bun run test:unit src/features/ghost-rooms/realtime`
  - _Requirements: 2.1, 2.5, 9.6_

- [x] F2. (FE) Room list and create hooks
  - Files: create `hooks/use-room-list.ts`, `hooks/use-create-room.ts`
  - Produces: `useRoomList()` (cards from the lobby socket), `useCreateRoom()` (wraps `rooms.create`, turns `TOO_MANY_REQUESTS` into a message with the retry time), `useLookupRoom(code)`
  - Proof: `make typecheck`
  - _Requirements: 1.1, 1.4, 3.2_

- [x] F3. (FE) Session store and `useGhostRoom`
  - Files: create `realtime/room-session.ts`, `hooks/use-ghost-room.ts`
  - Produces: one session per room code in the tab (a second mount reuses it); a `RoomView` built from `hello`, `snapshot`, `presence`, `turn_start`, `turn_result`, `match_end`; fuse countdown with `performance.now` from the received duration; drawer side: stroke batcher at `STROKE_BATCH_MS`, recognition every `INFERENCE_INTERVAL_MS` only when strokes changed, `guess` at most every `GUESS_BROADCAST_MS`, a cleared guess when the canvas clears; snapshot validation with canvas-engine `validateDrawing` before the receiver resets; messages for another turn or match id ignored
  - Proof: `bun run test:unit src/features/ghost-rooms/realtime`
  - _Requirements: 2.6, 5.3, 5.5, 6.1, 6.2, 6.3, 6.4, 6.5, 11.2, 11.3, 16.5_

- [x] F4. (FE) Room list screen
  - Files: create `components/room-list.tsx`, `room-card.tsx`, `create-room-dialog.tsx`, `join-by-code.tsx` and a `.stories.tsx` next to each
  - Produces: public rooms with player count and phase; a create dialog built from `SETTING_LIMITS`; join by four letters; states loading, empty, error, full card, rate limited. F11 brings the cards to the list rules of R3
  - Proof: `make stories-build`
  - Click-through: at 375 px and 1440 px in Light and Dark, open `/rooms`, create a room, join `ABCD` by code; axe shows zero violations
  - _Requirements: 1.1, 1.4, 2.1, 3.12_

- [x] F5. (FE) Lobby screen
  - Files: create `components/lobby.tsx`, `player-slot.tsx`, `room-settings-form.tsx`, `invite-link.tsx` and stories
  - Produces: code and invite link, slots with characters and ready state, host-editable settings and a read-only view for others, ready toggle, start button with a visible reason when disabled, chat on or off indicator; stories `Host`, `HostReady`, `Guest`, `Full8`, `LongHandle`
  - Proof: `make stories-build`
  - Click-through: at 375 px and 1440 px in Light and Dark, create a room, change the fuse, join from a second browser, toggle ready, start; axe shows zero violations
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.6_

- [x] F6. (FE) Match screen
  - Files: create `components/match-screen.tsx`, `fuse-balloon.tsx`, `player-ring.tsx`, `heart-pips.tsx`, `guess-chip.tsx`, `submit-button.tsx`, `tombstone-list.tsx`, `chat-panel.tsx` and stories
  - Produces: Holder canvas and tool dock; static canvas for watchers; category prompt; the Fuse_Balloon at the centre of the ring (room-settings-and-rules Requirement 3: inflation from 100% to 160%, breathing, wobble, red-orange shake with sweat drops, pop on a burnt turn, deflate and hop on an accepted answer, size from the received fuse duration and server sequence number); the reduced-motion display with a whole-second number, a stepped bar and a balloon that steps every 10%; player ring with hearts; the live top-1 guess marked in class list, tombstone or off prompt; the `Pass it: <top guess>` button, disabled only on an empty canvas and shaking on `submit_rejected`; tombstones; chat; a toast for a host change; stories `Holder`, `Watcher`, `Spectator`, `Phone`, `BalloonCalm`, `BalloonWobble`, `BalloonSweating`, `SubmitRejected`, `Pop`, `PassHop`, `ReducedMotion`, `HostChanged`, `LongHandle`
  - Proof: `make stories-build`
  - Click-through: at 375 px and 1440 px in Light and Dark, play a turn as Holder, pass with a rejected then an accepted guess, watch a turn from a second browser, let a fuse burn; axe shows zero violations
  - _Requirements: 5.3, 5.5, 5.7, 6.4, 6.6, 6.7, 6.8, 6.9, 6.10, 9.5, 10.3, 12.1, 12.4, 16.6_

- [x] F7. (FE) Turn result and match end screens
  - Files: create `components/turn-result.tsx`, `match-end.tsx`, `podium.tsx` and stories
  - Produces: accepted or burnt result with points (the 100 base and the tier bonus), hearts and players out, the burnt result tied to the balloon pop; podium with placement and reason; points earned from the server's `credited` list, a saving state while it is pending, a prompt for a Guest to link an account; stories `Accepted`, `Burnt`, `Winner`, `NobodyLeft`, `CappedCredit`, `Saving`, `Tie`
  - Proof: `make stories-build`
  - Click-through: at 375 px and 1440 px in Light and Dark, finish a match against the mock and read the podium as a Guest; axe shows zero violations
  - _Requirements: 7.10, 8.2, 8.3, 15.9_

- [x] F8. (FE) Pages under `src/app/rooms`
  - Files: create `src/app/rooms/page.tsx`, `[code]/page.tsx`, `[code]/room-client.tsx`, `loading.tsx`, `error.tsx`
  - Produces: `/rooms` and `/rooms/[code]`; an invalid code or a missing room shows "Room full or gone"; the client picks the screen from the session phase and shows the turn result overlay for 3 seconds
  - Proof: `bunx playwright test e2e/rooms.spec.ts`
  - Click-through: at 375 px and 1440 px in Light and Dark, open `/rooms/ZZZZ` and follow the link back, then join `ABCD`; axe shows zero violations
  - _Requirements: 2.1, 2.2, 2.6, 4.1_

- [x] F9. (FE) Final gates
  - Files: frontend files only; a failure in a backend file goes to the backend plan
  - Produces: green frontend gates
  - Proof: `make verify`
  - _Requirements: 2.6, 12.4, 16.6_

- [ ] F10. (FE) Room list rules
  - Files: create `src/features/ghost-rooms/lib/room-list.ts` and `room-list.test.ts`; modify `src/features/ghost-rooms/index.ts`
  - Produces: `roomCardState(card)` and `sortRoomCards(cards)` per design.md, exported with `useRoomList` from the barrel for `/rooms` and the home village; property P12; tests for a full room in a match (`full`), an empty lobby room (`open`) and ties broken by players, name and code
  - Proof: `bun run test:unit src/features/ghost-rooms/lib/room-list.test.ts`
  - _Requirements: 3.4, 3.8, 3.14_

- [ ] F11. (FE, Opus 5.5) `/rooms` page and room cards
  - Needs: F10; room-realtime-do task 2 (the mock runs the Room_Machine)
  - Files: modify `components/room-card.tsx`, `room-list.tsx`, `rooms-home.tsx` and their stories; modify `scripts/mock-room-server.ts` (Room_Names on cards, a mock-only `POST /__lobby { count, states }` that replaces the listed cards) and `scripts/mock-room-server.test.ts`; create `e2e/rooms-layout.spec.ts`
  - Produces: cards with the Room_Name, code, "N of M players", a Room_State label and the host; `full` cards as plain list items; `open` and `mid_match` cards as links of at least 44 px with an accessible name that holds name, code, count and state; the list in `sortRoomCards` order with no cap; one column below 700 px; create and join above the list; the "N of 20 public rooms in use" line; loading, empty, error with reconnect and unavailable states; stories `Empty`, `One`, `Six`, `Seven`, `Twelve`, `Twenty`, `Loading`, `Error`, `Unavailable`
  - `rooms-layout.spec.ts` seeds 0, 1, 6, 7, 12 and 20 rooms and, at 375 px and 1440 px, checks that every Room_Name is visible and not clipped, no two cards overlap, the page has no horizontal scroll, the DOM order matches `sortRoomCards`, and axe reports zero violations in Light and Dark. `e2e/rooms.spec.ts` keeps its cases; its card link still matches the code
  - Proof: `bunx playwright test e2e/rooms-layout.spec.ts`
  - Click-through: at 375 px and 1440 px in Light and Dark, seed 20 rooms and read all 20 names by scrolling; join an open room; tap a full room and see that nothing opens, then type its code and see "Room full or gone"; join a mid-match room and land as a Spectator; stop the mock and see the error state, then restart it and press "Try again"; axe shows zero violations in each state
  - _Requirements: 3.2, 3.3, 3.5, 3.6, 3.7, 3.12, 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 17.9, 17.10_

- [ ] F12. (FE, Opus 5.5) Create at the public cap
  - Needs: F11; fe-be-contract task 19 (`public_rooms_full`)
  - Files: modify `components/create-room-dialog.tsx`, `room-settings-form.tsx`, `hooks/use-create-room.ts` and their stories; modify `scripts/mock-room-server.ts` (answer `409 public_rooms_full` to a public create, and `error public_rooms_full` to a switch to public, while 20 cards are listed); add cases to `e2e/rooms.spec.ts`
  - Produces: on `public_rooms_full`, the R1.8 message inside the create dialog with "Make it private" (creates with the same settings as private and opens the room) and "Cancel" (keeps the dialog and settings); in the lobby, a switch to public at the cap shows the same message next to the visibility control and the control stays on private; stories `CapReached` for the dialog and the settings form
  - Proof: `bunx playwright test e2e/rooms.spec.ts`
  - Click-through: at 375 px and 1440 px in Light and Dark, seed 20 rooms, create a public room, read the message, press "Make it private" and land in the new room's lobby while the list still shows 20; repeat and press "Cancel"; in a private lobby switch to public and see the message; axe shows zero violations with the message open
  - _Requirements: 1.7, 1.8, 1.9, 1.10; room-settings-and-rules 2.8_

- [ ] F13. (FE, Opus 5.5) Power-up during a turn
  - Needs: shop-and-profile F5 (`RedeemDialog`); power-ups frontend F1 to F3 (button, effect views, `usePowerUp`) and `powerups.use` with a room context (power-ups backend B4); room-realtime-do task 7; `make dev-all` from fe-be-contract
  - Files: modify `components/holder-board.tsx`, `match-screen.tsx`, `fuse-balloon.tsx` and their stories; modify `realtime/room-state.ts`, `realtime/room-store.ts` and their tests; modify `scripts/mock-room-server.ts` (answer a `power_up` with a non-empty proof by `power_up_applied`, and a second one in the turn by `power_up_rejected` with reason `power_up_limit`); create `e2e/rooms-power-up.spec.ts`
  - Produces: the power-ups button for the Holder of an undecided turn only, never for watchers or Spectators; the shared `RedeemDialog` over the match with the Fuse_Balloon still running and in view, in the `sheet` placement below the balloon on phones; Redeem sends `power_up` with the returned proof; `power_up_applied` restarts the balloon at 100% and keeps the canvas; the 3-second "<handle> used <name>" notice for everyone; the effect view for the Holder only; the "Used this turn", "Link your account to use power-ups", "No power-ups left today" and "Need N more points" states; Escape and Cancel redeem nothing and return focus; "The fuse burnt out first." when the turn ends with the dialog open; on `power_up_rejected`, "That power-up was not used. You get it back." for a refunded reason and "That power-up could not be used." for `malformed`, `bad_signature` or `replayed`; `powerUpUsed` restored from a snapshot; stories `HolderWithPowerUp`, `DialogOpen`, `NotEnoughPoints`, `Guest`, `NoneLeftToday`, `UsedThisTurn`, `PowerUpApplied`, `Rejected`, `BurntWhileOpen`
  - Proof: `bunx playwright test e2e/rooms-power-up.spec.ts` against `make dev-all` with a linked test player who holds points
  - Click-through: at 375 px and 1440 px in Light and Dark, as a linked Holder pick Peek, read "Redeem 150 points for Peek?", watch the balloon keep inflating, press Redeem, see the balloon refill and the peek show, then see "Used this turn"; in a second browser as a watcher see the notice and the refilled balloon and no power-up button; as a Guest Holder see the disabled reason; with too few points see "Need N more points"; with a player who used three power-ups today see "No power-ups left today"; open the dialog and let the fuse burn; axe shows zero violations with the dialog open and closed
  - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.7, 18.8, 18.9, 18.10, 18.11, 18.12, 18.13, 18.14, 18.16, 18.17, 18.18, 18.19; room-settings-and-rules 8.8_

- [ ] F14. (FE) Gates after F10 to F13
  - Files: frontend files only; a failure in a backend file goes to the backend plan
  - Produces: green gates, with `make knip` showing no unused export from F10 to F13
  - Proof: `make check`
  - _Requirements: 3.14, 17.10, 18.18_
