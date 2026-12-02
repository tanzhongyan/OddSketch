# Frontend report (Zhong Yan)

## Done

- Crayon design system: tokens, fonts, theme switch, StickerCard, LabelTag, ModeTape, ModeHeader, CrayonButton, CrayonLink, Chip, GuessBubble, SubmitButton, TimerBar, RouteError, each with stories.
- Canvas engine UI: drawing and shortcut hooks, replay and remote canvas hooks, DrawingCanvas, ToolDock, StaticCanvas, ReplayCanvas.
- Doodle recognition: preprocessing, throttle, worker with vendored DoodleNet, `useRecognizer`, fake recogniser.
- Daily Dig: seven-round run model, shaft, dig scene, chart, share card, end-of-day summary, `/daily`.
- Ghost Rooms: protocol, WebSocket transport, session store, list, lobby, match and result screens, `/rooms`, `/rooms/[code]`.
- Doodle Requests: board, request, draw, vote and admin screens (`/board/**`, `/admin`).
- Platform: guest sign-in and bearer header in the tRPC provider; home page with the three modes.
- Final hardening (FEAT-007):
  - `make check` exits 0.
  - All 42 Playwright specs pass against `next dev` plus `make mock-rooms`. Axe covers `/`, `/privacy`, `/daily`, `/rooms`, the room lobby and `/board`.
  - Axe fixes in rooms: dropped the `aria-label` on room cards that hid the visible text, and moved `role="log"` from a `ul` to a wrapping `div`.
  - Named `wood`, `wood-ink`, `sponsor-gold` and `brand-purple-foreground` in `docs/design/DESIGN.md` ("Named extras"). `make tokens`, `make contrast` and `make brand-check` pass.
  - Task checkboxes ticked for the five `tasks-frontend.md` files and fe-be-contract tasks 9 and 10.

### Bundle review (`next build`, uncompressed first-load JS)

| Route                     | First-load JS |
| ------------------------- | ------------- |
| `/`, legal pages          | 1123 KB       |
| `/board/**`, `/admin`     | 1190 KB       |
| `/daily`                  | 1213 KB       |
| `/rooms`, `/rooms/[code]` | 1261 KB       |

No route's first-load chunks contain TF.js (checked for `registerBackend`, `loadLayersModel` and `WEBGL_VERSION`). Every TF.js import in `model-session.ts` is dynamic and runs in the worker. Most of the size is the React, Next and tRPC baseline.

### Next.js review

- Every route segment (`admin`, `board`, `daily`, `rooms`) has `loading.tsx` and `error.tsx`; pages export metadata; fonts come from `next/font` (`src/styles/fonts.ts`). No `<img>` tags are used.
- Screens take plain props, so stories feed fixtures. Pages stay server components and only interactive leaves use `"use client"`.

## Blocked on Weishen

- Answers K1 to K3.
- Contract tasks 3 to 8 (room settings and state, WebSocket unions, prompt data and model labels, route shapes, fixtures, ownership) and 11 to 14 (routers, Worker boundary, integration checkpoints, Supabase-shaped code removal).
- Adapters to swap from fixtures to real tRPC or Worker code:
  - `DailyRunPort`
  - `RoomDirectory`
  - the requests port
  - `MODEL_LABELS`
  - `room-protocol.ts` (replace with the contract unions)
  - Doodle Request S58 fields (description, reference picture, requester name)
  - the Supabase token as `?token=` on the WebSocket
- Model licensing and the spike S1 result.

## Open decisions

- Theme switch placement (currently the settings menu).
- Shop, profile and the home crayon hill have no frontend plans yet.
- Spike S1 observations: the circle is misread by the vendored DoodleNet, so the pass bar is unconfirmed until the 200-doodle run.
- `.storybook/route-fixtures.ts` only covers routes stories use today; add fixtures when contract task 6 lands.

## How to run

```bash
make mock-rooms                                   # ws://localhost:8788
NEXT_PUBLIC_ROOMS_URL=ws://localhost:8788 bun run dev
PREVIEW_URL=http://localhost:3000 bunx playwright test --workers=1
NODE_ENV=development make stories-build
```

`NEXT_PUBLIC_ROOMS_URL` must be set when the dev server starts, or `/rooms` has no directory and the room specs fail. Run Playwright with `--workers=1` against `next dev`, because parallel cold compiles time out.
