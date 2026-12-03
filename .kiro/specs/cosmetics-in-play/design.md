# Cosmetics in play: design

## R1

- `src/features/ghost-rooms/components/player-roster.tsx` and `player-slot.tsx`: replace the 6-icon `AVATARS` map with `<img src="/cosmetics/<id>.svg">` from the cosmetics catalogue; fall back to Blobby. Room `playerSchema` already carries `character` and `pen`.

## R3

- `src/features/canvas-engine/components/tool-dock.tsx`: new "Your pens" group; props `pens` (owned pen ids with rarity) and `onPickPen`.
- New `src/features/canvas-engine/pen-effects/` : one pure painter per pen id, `paint(ctx, stroke, colour, seed, reducedMotion)`, drawn after the base stroke by `drawing-canvas.tsx`, `replay-canvas.tsx` and `static-canvas.tsx`. Seeded so every client draws the same thing.
- Stored strokes stay as today; the drawing record gains the `pen` id it was drawn with (Daily Dig submission, room turn). Rasterising for the Ghost's guess ignores effects.
- Picking a pen calls the existing `cosmetics.equip`.

## R4

- New `src/features/cosmetics/components/framed-drawing.tsx`: wraps a drawing in the frame's SVG border, outside the drawing box.
- Request entries and Daily Dig submissions store the artist's `frame` id when entered (new nullable column each, null = Doodle Box). One new migration.
- Used by `billboard-slot.tsx`, `pinned-drawing-slot.tsx`, the Request entry views, and `daily-summary.tsx`.

## Clashes with held plans

- `daily-summary.tsx`: completion-page plan. `billboard-slot.tsx`, `pinned-drawing-slot.tsx`: home-billboards plan. `tool-dock.tsx`, room components: ghost-room-juice plan. This spec runs after those plans land.

## Checked against the drawing code (2026-12-03)

- All three canvases (`drawing-canvas.tsx` via `use-drawing-canvas.ts`, `static-canvas.tsx`, `replay-canvas.tsx` which reuses StaticCanvas) paint one palette-index buffer with `putImageData`. `putImageData` overwrites pixels, so an effect cannot be drawn into that same canvas.
- So each canvas gets a second `<canvas>` (or SVG) layer, same logical size (CANVAS_WIDTH x CANVAS_HEIGHT), absolutely placed on top inside `CanvasFrame`, `pointer-events: none`. Pointer input still lands on the base canvas, so drawing feels the same.
- The base buffer stays the only source for scoring: the Ghost's guess and the server's `rasterizeStrokes` never see the effect layer.
- Live room viewers already rebuild strokes with `use-remote-canvas.ts`, and `playerSchema` already carries each player's `pen`, so a viewer paints the drawer's effect from the same strokes. No new room message is needed.
- Effects are painted from strokes plus a seed taken from the stroke index, so the drawer, viewers and replays draw the same crumbs, bats or stars.
- Performance: the effect layer repaints at most once per animation frame, only for strokes that changed, and caps particles per stroke (40) so a 3,000-point drawing stays smooth on phones.
