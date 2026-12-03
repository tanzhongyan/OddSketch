# Design

## R1

- `src/shared/components/crayon/guess-bubble.tsx`: add optional prop `reserve?: boolean` (default false, so Ghost Rooms is unchanged). With `reserve` and no guess: render the <p> with `invisible` and `aria-hidden`, holding placeholder text of the same height (e.g. "Ghost says: ..."), instead of `hidden`. With a guess: as today.
- `src/features/doodle-recognition/components/recognition-controls.tsx`: pass-through prop `reserveGuess?: boolean` to GuessBubble.
- `src/features/daily-dig/components/daily-round.tsx` playing branch: pass `reserveGuess`; give the controls block (the `flex min-h-15 flex-wrap ...` row plus its status line) a fixed height at `min-[700px]` sized for its tallest wrap at 700 px (measure; keep phone as is). Paused text and "Burying your dig..." are not mid-stroke and may keep their current layout, but the block height must not change between them either if cheap.
- Why it works: the canvas is `flex-1` inside a fixed-height grid (`min-[700px]:h-[calc(100dvh-152px)]`); its size is grid height minus this block. A fixed block = a fixed canvas. Pointer mapping (`use-drawing-canvas.ts` getBoundingClientRect) then never shifts mid-stroke.

## R2

`src/features/daily-dig/server/service.ts` submitDaily, new-insert path only:

- Change the existing `dayRows` select to also take `depth`. totalMetres = totalDepth(depths); layer = layerOf(totalMetres). isFirstRound as today.
- Keep `streak` from the existing streakAsOf call.
- Keep `{ credited }` from each earnPlayPoints call: depthPoints (0 when depth is 0), streakBonus (0 unless first round and bonus > 0).
- Build the Result with the same shape resultFromRow uses: date, dayNumber, round, valid, outcome = storedOutcome({ valid, label }), label, tier, metres = depth, totalMetres, layer, streak, points { depth, streakBonus }.
- Remove the final `select ... where id = inserted.id` and the resultFromRow call on this path. Keep resultFromRow (conflict path, other callers, test).
- Saves 5 trips (about 0.7 s at today's ~140 ms per trip).
