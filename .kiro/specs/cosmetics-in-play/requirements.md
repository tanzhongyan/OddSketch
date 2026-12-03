# Cosmetics in play: requirements

Owner: WeiShen. Status: draft, 2026-12-03. Every screen works from 320px wide; tap targets at least 44px.

Problem: owned cosmetics show only in the shop try-on and on the profile. A player who buys a pen or frame never sees it while playing, and Ghost Rooms draws every non-stock character as a plain ghost.

## R1 Character in Ghost Rooms

1. The room player list and lobby seats SHALL show each player's own character picture (`/cosmetics/<id>.svg`).
2. An unknown id SHALL show Blobby, never a broken image.

## R2 Tool in the dig

1. Covered by the dig-juice spec (equipped tool in the shaft). Nothing new here.

## R3 Pen in the drawing toolbar

1. The drawing toolbar (Daily Dig and Ghost Rooms) SHALL show a "Your pens" group beside the colours, only when the player owns a pen other than the starter.
2. Each pen button SHALL have a rarity-coloured border with a soft glow (same colours as the shop), so it stands out from the plain colours. The equipped pen starts selected; Plain is always there.
3. Picking a pen SHALL change the equipped pen (same as equipping it on the profile).
4. A pen SHALL be a look only: an effect drawn on top of the stroke, in the colour the player picked. The stored strokes, the Ghost's guess, scoring and stroke limits SHALL NOT change.
5. In Ghost Rooms, every player SHALL see the drawer's pen effect. Replays SHALL show the effect of the pen used.
6. With reduced motion on, moving effects (falling sand, confetti, stars) SHALL show still.
7. Each pen in the catalogue SHALL have one effect matching its description (Crumbs, Rainbow Smear, Wobble Worm, Hourglass Pencil, Confetti Pop, Comet Crayon, Glow Snail, Moonbeam Chalk, plus new sponsor pens). Plain Crayon has none.

## R4 Frame around your drawing

1. A drawing SHALL be shown inside its artist's equipped frame on: the 3 home billboards, Request entry cards and pages, and the Daily Dig completion page.
2. The frame SHALL be the artist's frame at the time the drawing was entered, so later changes do not reframe old drawings.
3. The starter frame (Doodle Box) SHALL look like today's plain border.
4. A frame SHALL never cover the drawing: it sits outside the drawing area.

## Not doing

- Pens that change stroke shape, size or colour data.
- Frames on Ghost Rooms canvases.

## R5 Rooms carry real looks (found in review)

1. A player joining a room SHALL appear with their equipped character and pen, not the defaults. Unknown or missing values fall back to today's defaults.
2. A pen changed during a room applies from the next room.
