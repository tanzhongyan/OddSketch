# Drawing board fill (requirements)

- R1 Largest 4:3. In Daily Dig (daily-round.tsx) and multiplayer (holder-board.tsx) the drawing board is the largest 4:3 box that fits its space at every screen size. Measured board within 2 px of that max.
- R2 Power-ups by the colours. The power-ups slot leaves its own row under the board and sits at the end of the colour row in the tool bar. The blocked label "Link your account to use power-ups" shows as "✨ Power-ups" (visible text); tapping still explains linking, as today; the full reason stays as its accessible name. On a narrow phone it wraps under the colours.
- R3 Ten colours. The colour row shows Ink, Mist, Red, Orange, Gold, Lime, Blue, Purple, Pink, Brown. Slate, Forest, Teal, Navy, Cyan are hidden from the picker only: PALETTE, its indexes, saved drawings, raster and the rainbow pen (pen-effects) are unchanged. Keys 1-9 and 0 pick the ten shown colours in that order.
- R4 Same swatch size. Each colour box keeps today's size (cell h-11, swatch max-w-8). The row does not stretch boxes to fill the width.
- R5 Size only. Thin and Thick change the size only; the current tool (pen or eraser) stays. The eraser uses the chosen size. The size button stays lit while erasing. A colour tap switches to the pen.
- R6 Nothing else changes. Guess bubble, Bury it / Pass it, off prompt tag, side list, power-up panel, status lines and all other text stay as they are. The board size stays the same for the whole round (a guess or status line appearing does not resize it).
- R7 Safe. No sideways scroll at 320 px. CANVAS 320x240 and the stroke format unchanged.
