# home-one-hill design

Below 1180 px one grass layer (fill-hill-front with its speckles) sits behind the three zones, from the Daily Dig hill line to the bottom of main. Daily Dig keeps today's StackedGround (crest and back hill). For Ghost Rooms and Doodle Requests, StackedGround is replaced by a thin full-width river band at the top of each zone (reuse River). Zone padding stays, so nothing moves; only the paper between zones becomes grass. Tests: below 1180, one grass layer and two river bands render; at 1180+ none of them render.

## From home-hill-billboards

- ad-slot-rules.ts: add "home-hill-2" and "home-hill-3" to AD_SLOTS (shape "wide") and SLOT_LABELS ("Billboard, hill 2", "Billboard, hill 3"). Board 1 reuses "home-billboard".
- land.tsx: DesktopLand takes `extend` (px, default 0). The SVG height and viewBox become H + extend, still bottom-anchored. FAR, BACK, RIVER, FRONT, road and rut keep their exact coordinates. Only the FRONT band's closing bottom edge goes to H + extend, so the light front grass fills the new space below. No other change in land.tsx.
- landmarks.tsx: unchanged from 0121af7. The wobble filter covers only strokes (crests, river, road) that end above y 700, so the new grass fill needs no filter change.
- home-modes.tsx: HillRow sits after the zones grid, at the bottom of the page under the buttons row. At 1180 px and wider it is the row of 3. Below 1180 px the row is `display: none` and BottomBillboard stays where it is today. DesktopLand gets `extend={HILL_ROW_HEIGHT}`. Because the page grows by the row height and the land stays bottom-anchored, the hill line keeps its place.
- hill-billboards.tsx: HILL_ROW_HEIGHT = 260 (the 246 px cork board with legs, plus a 14 px gap). No top padding. The row reserves its height on the server render at 1180 px and wider.
- Mount rule: `useWide()` returns true at 1180 px and wider, false below, and null while unknown (server and hydration). HillRow mounts its slots only when wide is true. BottomBillboard mounts its slot only when wide is false, and while unknown it holds a 140 px reserved box and mounts nothing. Each slot mounts once, so the house card is claimed once and views count once.
- home-modes.tsx: HomeModes gets `renderBillboard?: (slot: "home-billboard" | "home-hill-2" | "home-hill-3", pinnedIndex: 0 | 1 | 2) => ReactNode`. Default renders AdSlot with drawing null. home-live.tsx passes a renderBillboard that returns PinnedDrawingSlot with billboard.data?.pinned[pinnedIndex] ?? null.
- notice-board.tsx: legs from `pb-7 before:h-9 after:h-9` to `pb-[70px] before:h-[78px] after:h-[78px]`. Hill boards 2 and 3 use the same classes (NOTICE_BOARD_LEGS).
- Widths: each board is 300 to 480 px wide (`w-full max-w-[480px]`) in a three-column grid with items centred, so the row does not stretch.

### Testing

- ad-slot-rules test: the 2 new slots are wide with their labels (red first).
- hill-billboards.test.tsx: at wide true, 3 boards mount in order with pinned index 0 to 2; at false and null, none mount; the bottom billboard mounts only at false and reserves 140 px at null. Red first.
- home-modes.test.tsx: the hill row comes after the buttons row in the server HTML; DesktopLand's viewBox is 1440 by 880; the row reserves 260 px; no billboard mounts on the server. Red first.
- copy.test.ts: the server HTML has no home-billboard slot and has the reserved bottom placeholder.
- Screenshots before and after at 1180, 1280, 1440, 1536, 1700, 1920 and 2560 px, light and dark, from the same story. Before comes from a worktree of 0121af7. A measurement script reports each board's box and overlaps, and a pixel comparison from the top of the page to the bottom of the buttons row reports the first differing row per width.

## From home-billboards

- `src/shared/components/ad-slot-rules.ts`: add slots `"home-sky-a": { shape: "sky-wide" }` and `"home-sky-b": { shape: "sky-small" }`; shapes `"wide" | "tall" | "sky-wide" | "sky-small"`; `SLOT_SHAPE_CLASSES["sky-wide"] = "h-[160px] w-[320px]"`, `["sky-small"] = "h-[140px] w-[180px]"`; `home-billboard` keeps shape `wide`; labels "Billboard, sky left" and "Billboard, sky right". The server already accepts any `AD_SLOTS` key (`ad-bounties/server/views.ts`), so no database change. Update `ad-slot-rules.test.ts` and `ad-slot.test.tsx` for the new slots and shapes.
- `src/features/home-hill/components/sky-billboard.tsx` (new): `SkyBillboard({ children, postsPx, className })`, the wooden frame and two crayon posts (inline SVG, theme colours), `data-no-scribble`, hidden below 1180px (`hidden min-[1180px]:block`).
- `home-modes.tsx`: new props `skyA?: ReactNode` and `skyB?: ReactNode`, each wrapped in `SkyBillboard` and placed absolutely in the sky (A around `left-[40%] top-[78px]`, B above the gap between the Ghost Rooms and Doodle Requests signs, tuned at 1180px, 1440px and 1700px so nothing overlaps); the `Kite` moves to keep clear of board A. Default (no prop) renders `AdSlot` for the slot, like `billboardSlot`.
- `home-live.tsx`: pass `PinnedDrawingSlot` for `home-sky-a` with `pinned[1] ?? null` and `home-sky-b` with `pinned[2] ?? null`.
- Below 1180px the sky boards are not rendered: `useWideSky()` (new, in `sky-billboard.tsx`) returns true only after a client `matchMedia("(min-width: 1180px)")` check, and listens for changes. Server render and phones get nothing, so phones count no views.
- Stories: home at 1180px, 1440px and 1700px with 0, 1 and 3 pinned drawings, light and dark; 390px phone showing one billboard.

## From home-legal-bottom

In home-modes.tsx: the copy under the Daily Dig button changes from `LegalLinks className="min-[1180px]:invisible"` to `max-[1179px]:hidden min-[1180px]:invisible`. The bottom copy wrapper changes from `hidden px-6 pb-3 min-[1180px]:flex` to `flex` at every width, with px-3 pb-3 below 700, px-6 at 700+. Test: below 1180 exactly one visible legal nav, placed after the bottom billboard in DOM order; at 1180+ the bottom one is visible and the Daily one is invisible but present.

## From home-sign-links

- One file changes: src/features/home-hill/components/home-modes.tsx.
- ModeSign gets a new required prop `href: string`. The three callers pass HOME_COPY.daily.href, HOME_COPY.multiplayer.href and HOME_COPY.draw.href from src/features/home-hill/copy.ts.
- Inside the existing h2, a Next.js Link wraps the icon chip and the title. The Link uses a stretched layer: `after:absolute after:inset-0 after:content-['']` so the whole sign is the click area. The LabelTag root is the positioning parent (relative). Do not add a second positioned parent in between.
- Link colour is inherited (`text-inherit`), no underline (`no-underline`), cursor pointer.
- Focus: the ring shows on the sign while the link has keyboard focus. Use focusOutline on the Link's after layer or `has-[a:focus-visible]` on the sign; it must look like the buttons' ring.
- The existing before: tape pseudo-element on LabelTag stays untouched.
- No other markup changes. The line and facts stay as they are, as plain text under the link layer.

### Testing

- New src/features/home-hill/components/home-modes.test.tsx: renders HomeModes, finds the three links by role and name ("Daily Dig", "Ghost Rooms", "Doodle Requests"), checks href /daily, /rooms, /board, and that the line and facts text are still present. Written first, run red, then green.
- Before/after screenshots of / at 320, 700, 1180, 1440 px, light and dark (html class 'dark'), pixel compare. Only the countdown digits may differ.
