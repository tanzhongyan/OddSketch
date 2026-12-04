# Home hill billboards: design

- ad-slot-rules.ts: add "home-hill-2" and "home-hill-3" to AD_SLOTS (shape "wide") and SLOT_LABELS ("Billboard, hill 2", "Billboard, hill 3"). Board 1 reuses "home-billboard".
- land.tsx: DesktopLand takes `extend` (px, default 0). The SVG height and viewBox become H + extend, still bottom-anchored. FAR, BACK, RIVER, FRONT, road and rut keep their exact coordinates. Only the FRONT band's closing bottom edge goes to H + extend, so the light front grass fills the new space below. No other change in land.tsx.
- landmarks.tsx: unchanged from 0121af7. The wobble filter covers only strokes (crests, river, road) that end above y 700, so the new grass fill needs no filter change.
- home-modes.tsx: HillRow sits after the zones grid, at the bottom of the page under the buttons row. At 1180 px and wider it is the row of 3. Below 1180 px the row is `display: none` and BottomBillboard stays where it is today. DesktopLand gets `extend={HILL_ROW_HEIGHT}`. Because the page grows by the row height and the land stays bottom-anchored, the hill line keeps its place.
- hill-billboards.tsx: HILL_ROW_HEIGHT = 260 (the 246 px cork board with legs, plus a 14 px gap). No top padding. The row reserves its height on the server render at 1180 px and wider.
- Mount rule: `useWide()` returns true at 1180 px and wider, false below, and null while unknown (server and hydration). HillRow mounts its slots only when wide is true. BottomBillboard mounts its slot only when wide is false, and while unknown it holds a 140 px reserved box and mounts nothing. Each slot mounts once, so the house card is claimed once and views count once.
- home-modes.tsx: HomeModes gets `renderBillboard?: (slot: "home-billboard" | "home-hill-2" | "home-hill-3", pinnedIndex: 0 | 1 | 2) => ReactNode`. Default renders AdSlot with drawing null. home-live.tsx passes a renderBillboard that returns PinnedDrawingSlot with billboard.data?.pinned[pinnedIndex] ?? null.
- notice-board.tsx: legs from `pb-7 before:h-9 after:h-9` to `pb-[70px] before:h-[78px] after:h-[78px]`. Hill boards 2 and 3 use the same classes (NOTICE_BOARD_LEGS).
- Widths: each board is 300 to 480 px wide (`w-full max-w-[480px]`) in a three-column grid with items centred, so the row does not stretch.

## Testing

- ad-slot-rules test: the 2 new slots are wide with their labels (red first).
- hill-billboards.test.tsx: at wide true, 3 boards mount in order with pinned index 0 to 2; at false and null, none mount; the bottom billboard mounts only at false and reserves 140 px at null. Red first.
- home-modes.test.tsx: the hill row comes after the buttons row in the server HTML; DesktopLand's viewBox is 1440 by 880; the row reserves 260 px; no billboard mounts on the server. Red first.
- copy.test.ts: the server HTML has no home-billboard slot and has the reserved bottom placeholder.
- Screenshots before and after at 1180, 1280, 1440, 1536, 1700, 1920 and 2560 px, light and dark, from the same story. Before comes from a worktree of 0121af7. A measurement script reports each board's box and overlaps, and a pixel comparison from the top of the page to the bottom of the buttons row reports the first differing row per width.
