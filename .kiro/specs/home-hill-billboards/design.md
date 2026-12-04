# Home hill billboards: design

- ad-slot-rules.ts: add "home-hill-2" and "home-hill-3" to AD_SLOTS (shape "wide") and SLOT_LABELS ("Billboard, hill 2", "Billboard, hill 3"). Hill board 1 reuses "home-billboard".
- hill-billboards.tsx: HillBillboards renders a centred flex row (gap, max widths 300-480 px per board). Board 1 is the given home-billboard slot node as is. Boards 2 and 3 wrap their slot node in CorkBoard with the same leg classes as the notice board.
- Mount rule: a small useMinWidth(1180) hook (matchMedia, false on the server). The row container is always rendered with CSS `hidden min-[1180px]:flex` so its space is reserved; the slot nodes inside mount only when the hook is true. The bottom billboard container keeps CSS `min-[1180px]:hidden` and its slot mounts only when the hook is false. So each slot mounts once, the house card is claimed once, and views count once.
- home-modes.tsx: HomeModes gets `renderBillboard?: (slot: "home-billboard" | "home-hill-2" | "home-hill-3", pinnedIndex: 0 | 1 | 2) => ReactNode`. Default renders AdSlot with drawing null. The existing billboardSlot prop is replaced by it; update callers and stories. The row sits at the top of the hill, below the title block, above the three zones.
- home-live.tsx: passes renderBillboard that returns PinnedDrawingSlot with billboard.data?.pinned[pinnedIndex] ?? null.
- notice-board.tsx: legs from `pb-7 before:h-9 after:h-9` to `pb-[70px] before:h-[78px] after:h-[78px]`. Hill boards 2 and 3 use the same.
- Grass: the row must stand on green. If the hill's green does not reach the row, report a question before touching land.tsx.

## Testing

- ad-slot-rules test: the 2 new slots are wide with their labels (red first).
- hill-billboards.test.tsx and home-modes.test.tsx: at >=1180 (matchMedia mocked true) 3 boards mount and the bottom billboard does not; below 1180 none of the 3 mount and the bottom one does; only one house card on an empty page; pinned[0..2] go to boards 1..3. Red first.
- Screenshots before/after at 320, 700, 1180, 1280, 1440, 1536, 1700, 1920, 2560, light and dark. A measurement script reports each board's box and checks it does not intersect the title, subtitle, kite, sun, clouds or signs, and widths 300-480. 320 and 700 must match before except the notice board legs.
