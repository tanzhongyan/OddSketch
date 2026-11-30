# Implementation Plan: Ghost Rooms (frontend)

**Goal:** Build the screens and browser wiring for Ghost Rooms: the room list, lobby, match, turn result and match end screens, the WebSocket transport and the React hook over it.

**Architecture:** The browser sends intent and renders what the Room_DO sends. The transport implements `ChannelLike` over one WebSocket to the Realtime_Worker. A session store folds server messages into a `RoomView`. A hook exposes it with `useSyncExternalStore`. Screens hold no game rules. Visual choices are Zhong Yan's.

**Tech Stack:** React 19, Next.js 16 App Router, tRPC 11 through `~/trpc/react`, Supabase Auth client through `~/features/auth`, Tailwind 4 tokens, `src/shared/components/ui/`, Storybook.

**Spec:** `.kiro/specs/ghost-rooms/requirements.md` and `design.md`. Backend plan: `tasks.md` (Weishen, `@weishenl`). This file is Zhong Yan's (`@tanzhongyan`).

## Screens in this spec

| Screen      | Route                              | Task |
| ----------- | ---------------------------------- | ---- |
| Room list   | `/rooms`                           | F4   |
| Room lobby  | `/rooms/[code]` while in the lobby | F5   |
| Room match  | `/rooms/[code]` while playing      | F6   |
| Turn result | overlay on the match for 3 s       | F7   |
| Match end   | `/rooms/[code]` after `match_end`  | F7   |

`/rooms/[code]` is one page because one WebSocket stays open from lobby to results (R2.6). Each screen has ready, loading, empty and error states where they apply.

## Contract from backend

Frontend code imports message types, constants and settings from `packages/shared/contract`, and `rooms.create` and `rooms.lookup` through `~/trpc/react`. It never imports `~/server/**` or `workers/`.

| Name                                                           | Where                      | Behaviour                                                                                  |
| -------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------ |
| Message unions, `PROTOCOL_VERSION`, `parseMessage`             | `packages/shared/contract` | typed WebSocket messages                                                                   |
| `roomSettingsSchema`, `SETTING_LIMITS`                         | `packages/shared/contract` | form bounds and defaults, no second copy                                                   |
| Rate constants                                                 | `packages/shared/contract` | `STROKE_BATCH_MS`, `GUESS_BROADCAST_MS`, `INFERENCE_INTERVAL_MS`, `CONFIRM_CONFIDENCE_MIN` |
| `fuseMs(settings, lap)`                                        | `packages/shared/contract` | full fuse length for the Fuse_Balloon                                                      |
| `rooms.create`, `rooms.lookup`                                 | tRPC                       | `TOO_MANY_REQUESTS` carries `data.retryAfterSeconds`                                       |
| `ChannelLike` double and fixtures                              | `packages/shared/contract` | for Storybook and tests (fe-be-contract)                                                   |
| `recognizeDoodle`, `preloadRecognizer`, submit button          | recognition-and-confirm    | top-1 guess and `Pass it` button                                                           |
| `useRemoteCanvas`, `DrawingCanvas`, `StaticCanvas`, `ToolDock` | `~/features/canvas-engine` | strokes in and out                                                                         |
| `getSupabaseBrowserClient`, `ensureGuestSession`               | `~/features/auth`          | access token for the WebSocket                                                             |

## Global Constraints

- Verification is `make typecheck`, `make lint`, `make anti-slop`, `make knip` and a Storybook story for every visible component (`make stories-build`). No `*.test.tsx`.
- `"use client"` files never import `~/server/**` or `server-only`. Features are imported through their barrel.
- Use tokens from `packages/shared/tokens.ts` and primitives from `src/shared/components/ui/`.
- Render every received string (handles, chat, labels, prompts) as React text, never as HTML. Clamp handles for display.
- Copy fixed by the spec: "Room full or gone" with a link to `/rooms` (R2.2); "create a room and copy the invite link" for an empty list (R3.4); a toast naming the new host (R10.3).
- Colour is never the only carrier of a state: the balloon also changes shape and motion, and shows no seconds number outside reduced motion. The chat send control is disabled while the chat interval applies.
- Dependency rationale goes in the pull request description and ADR 0003.
- Commits: Conventional Commits, explicit paths.

## Review Focus

- Opening `/rooms/ABCD` twice in one tab opens one WebSocket, and leaving the page closes it (F3).
- A phone with the keyboard open on the match screen keeps the chat input visible and the canvas steady (F6).
- A spectator sees the match, the top-1 guess and chat, and has no canvas controls (F6).
- A 40-character or emoji-only handle does not break the player ring or the podium (F6, F7).
- The host leaves and the toast shows once (F6).
- A theme change while the Fuse_Balloon inflates or pops shows the new colours on the next animation beat (frontend-design-direction R4.4; F6 test).
- There is no pick window: the balloon pops when the fuse ends, and the `Pass it: <top guess>` button submits the top-1 guess at any time, shaking and leaving the fuse running when the submit is rejected (F6).
- The balloon size comes from the received fuse duration, so a late joiner sees the right size, and under reduced motion it steps every 10% beside a whole-second number (F6).

## Tasks

- [ ] F1. WebSocket transport
  - Files: create `src/features/ghost-rooms/realtime/socket-channel.ts`, `reconnect.ts`
  - Produces: `ChannelLike` over a WebSocket to `/rooms/<CODE>` and `/lobby`, token from the Supabase session, one refresh and retry on 401, reconnect with exponential backoff capped at 5 seconds, `hello` version check that raises the "update the page" state, every incoming message through `parseMessage`
  - Step 1: write the transport; run `make typecheck`, `make lint`, `make anti-slop`
  - Step 2: commit `feat(ghost-rooms): add room websocket transport`
  - _Requirements: 2.1, 2.5, 9.6_

- [ ] F2. Room list and create hooks
  - Files: create `hooks/use-room-list.ts`, `hooks/use-create-room.ts`
  - Produces: `useRoomList()` (cards from the lobby socket), `useCreateRoom()` (wraps `rooms.create`, turns `TOO_MANY_REQUESTS` into a message with the retry time), `useLookupRoom(code)`
  - Step 1: write the hooks; run `make typecheck`, `make lint`, `make anti-slop`
  - Step 2: commit `feat(ghost-rooms): add room list and create hooks`
  - _Requirements: 1.1, 1.4, 3.1_

- [ ] F3. Session store and `useGhostRoom`
  - Files: create `realtime/room-session.ts`, `hooks/use-ghost-room.ts`
  - Produces: one session per room code in the tab (a second mount reuses it), a `RoomView` built from `hello`, `snapshot`, `presence`, `turn_start`, `turn_result`, `match_end`; fuse countdown with `performance.now` from the received duration; drawer side: stroke batcher at `STROKE_BATCH_MS`, recognition every `INFERENCE_INTERVAL_MS` only when strokes changed, `guess` at most every `GUESS_BROADCAST_MS`, a cleared guess when the canvas clears; snapshot validation with canvas-engine `validateDrawing` before the receiver resets; messages for another turn or match id ignored
  - Step 1: write the store and hook; run `make typecheck`, `make lint`, `make anti-slop`, `make knip`
  - Step 2: commit `feat(ghost-rooms): add room session and hook`
  - _Requirements: 2.6, 5.3, 5.5, 6.1, 6.2, 6.3, 6.4, 6.5, 11.2, 11.3, 16.5_

- [ ] F4. Room list screen
  - Files: create `components/room-list.tsx`, `room-card.tsx`, `create-room-dialog.tsx`, `join-by-code.tsx` and a `.stories.tsx` next to each
  - Produces: public rooms with host, player count, category pool size and phase; create dialog built from `SETTING_LIMITS`; join by four letters; states loading, empty, error, full card, rate limited
  - Step 1: write components and stories; run `make typecheck`, `make lint`, `make anti-slop`, `make stories-build`
  - Step 2: commit `feat(ghost-rooms): add room list screen`
  - _Requirements: 1.1, 1.4, 2.1, 3.2, 3.4_

- [ ] F5. Lobby screen
  - Files: create `components/lobby.tsx`, `player-slot.tsx`, `room-settings-form.tsx`, `invite-link.tsx` and stories
  - Produces: code and invite link, slots with characters and ready state, host-editable settings and read-only view for others, ready toggle, start button with a visible reason when disabled, chat on or off indicator
  - Step 1: write components and stories (`Host`, `HostReady`, `Guest`, `Full8`, `LongHandle`); run the frontend gates
  - Step 2: commit `feat(ghost-rooms): add lobby screen`
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.6_

- [ ] F6. Match screen
  - Files: create `components/match-screen.tsx`, `fuse-balloon.tsx`, `player-ring.tsx`, `heart-pips.tsx`, `guess-chip.tsx`, `submit-button.tsx`, `tombstone-list.tsx`, `chat-panel.tsx` and stories
  - Produces: Holder canvas and tool dock, static canvas for watchers, category prompt, Fuse_Balloon at the centre of the ring (crayon pumpkin, 100% to 160% of its size with the share of the fuse used, breathing below 40%, wobble from 40% to 66%, red-orange shake with sweat drops above 66%, pop on the Holder when the turn is burnt, deflate and hop to the next Holder on an accepted answer, size derived from the received fuse duration and server sequence number), reduced-motion display with a whole-second number, a bar that steps per second and a balloon that steps every 10%, player ring with hearts, the live top-1 guess marked in class list, tombstone or off prompt, the `Pass it: <top guess>` button (disabled on an empty canvas, "Keep drawing" below `CONFIRM_CONFIDENCE_MIN`, shakes on `submit_rejected`), tombstones, chat, toast for a host change
  - Step 1: write components and stories (`Holder`, `Watcher`, `Spectator`, `Phone`, `BalloonCalm`, `BalloonWobble`, `BalloonSweating`, `SubmitRejected`, `Pop`, `PassHop`, `ReducedMotion`, `HostChanged`, `LongHandle`); run the frontend gates
  - Step 2: commit `feat(ghost-rooms): add match screen`
  - _Requirements: 5.3, 5.5, 5.7, 6.4, 6.6, 6.7, 6.9, 6.10, 9.5, 10.3, 12.1, 12.4, 16.6_

- [ ] F7. Turn result and match end screens
  - Files: create `components/turn-result.tsx`, `match-end.tsx`, `podium.tsx` and stories
  - Produces: accepted or burnt result with points (the 100 base and the tier bonus), hearts and players out, the burnt result tied to the balloon pop; podium with placement and reason; points earned from the `credited` map of the server, a saving state while it is pending, a prompt for a Guest to link an account
  - Step 1: write components and stories (`Accepted`, `Burnt`, `Winner`, `NobodyLeft`, `CappedCredit`, `Saving`, `Tie`); run the frontend gates
  - Step 2: commit `feat(ghost-rooms): add result screens`
  - _Requirements: 7.10, 8.2, 8.3, 15.9_

- [ ] F8. Pages under `src/app/rooms`
  - Files: create `src/app/rooms/page.tsx`, `[code]/page.tsx`, `[code]/room-client.tsx`, `loading.tsx`, `error.tsx`
  - Produces: `/rooms` and `/rooms/[code]`; an invalid code or a missing room shows "Room full or gone"; the client picks the screen from the session phase and shows the turn result overlay for 3 seconds
  - Step 1: write the routes; run `make typecheck`, `make lint`, `make anti-slop`, `make knip`; open both routes against `wrangler dev` by hand
  - Step 2: commit `feat(ghost-rooms): add rooms pages`
  - _Requirements: 2.1, 2.2, 2.6, 3.4, 4.1_

- [ ] F9. Final gates
  - Step 1: run `make typecheck`, `make lint`, `make anti-slop`, `make knip`, `make tokens`, `make contrast`, `make brand-check`, `make stories-build`
  - Step 2: fix frontend files only; a failure in a backend file goes to Weishen
  - Step 3: commit fixes `fix(ghost-rooms): frontend gate fixes`
  - _Requirements: 2.6, 12.4, 16.6_
