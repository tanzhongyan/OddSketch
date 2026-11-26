# Implementation Plan: canvas-engine

**Goal:** Build the shared drawing engine: the 320x240 canvas, palette, tools, the stroke format and its limits, recorder, replay, one Bresenham rasteriser, live-room stroke messages and the `ImageData` handoff to doodle-recognition.

**Architecture:** The stroke list is the source of truth. One pure rasteriser turns it into a palette-index buffer that the screen, replay, server PNG and CNN input all read. Everything with logic (schemas, raster, geometry, tool state, recorder, replay, batcher, receiver, shortcuts) is a pure module tested in the Node unit project. Hooks and components are thin wrappers with no logic of their own, checked by Storybook stories because no DOM test project exists.

**Tech Stack:** TypeScript strict, React 19, Canvas 2D and pointer events, zod 4 (installed), Vitest unit project (Node), `fast-check` (added by the platform plan's task 1, never by this plan).

**Spec:** `.kiro/specs/canvas-engine/requirements.md` and `design.md`. The plan argues from the spec, so executors read both. Every path below is under `src/features/canvas-engine/` (written `CE/`; expand it in every command) unless it starts with `.kiro` or `docs`. Test commands are `bun run test:unit <file>`; the `test-after-task` hook then runs `make test-unit`.

## Global Constraints

- Canvas is 320x240 logical pixels (`CANVAS_WIDTH`, `CANVAS_HEIGHT`), shown at a whole-number scale with `image-rendering: pixelated`.
- Palette has 16 entries. Index 0 is paper `#f4ead2` and the eraser colour; indexes 1 to 15 are pens. Same in both themes. Every pen has at least 3:1 WCAG contrast against paper.
- Two pen sizes: `PEN_SIZES = { thin: 2, thick: 5 }`; the eraser uses the same two. The schema literal is `2 | 5`.
- Stroke is `{ color, size, points: [x, y, t][] }`. x is an integer 0 to 319, y 0 to 239, t an integer 0 to `LIMITS.maxT` (600000), non-decreasing across the whole drawing.
- `LIMITS = { maxPointsPerStroke: 2000, maxStrokes: 200, maxBytes: 131072, maxT: 600000, maxBatchPoints: 100 }`. `maxBytes` is the UTF-8 length of `JSON.stringify(strokes)`.
- One Bresenham function and one rasteriser, both in `CE/raster.ts`. No other file draws lines.
- Live ops are `points`, `end`, `undo`, `clear`, each with `seq` starting at 0 and rising by 1; 50 ms batches.
- Replay lasts `REPLAY.minMs` 2000 to `REPLAY.maxMs` 3000 ms; reduced motion shows the final frame.
- Shortcuts: B pen, E eraser, Z undo, 1 to 9 pens 1 to 9, 0 pen 10 (Q3 default); ignored in text fields.
- Pure modules import no React, no DOM and no `~/server/**`. Other features import only from `~/features/canvas-engine`.
- No `console.log`. Tests sit next to the file as `<name>.test.ts`; no `*.test.tsx`, no jsdom, no Playwright.
- Tasks 1 to 13 write only under `CE/`. The slice is created by hand: do not run `make new-feature`, because it also adds a router, a database test, a `src/app/canvas-engine/` page and an edit to `src/server/api/root.ts`, none of which this spec has.

## Review Focus

Inputs the spec implies that no single feature test covers, most likely first. Each has its test in the task named at the end.

- Typing b, e, z, or digits into room chat: no tool change, no undo; and holding Z does not undo repeatedly (task 11).
- Live messages duplicated, late or out of order, and a late joiner resetting from a snapshot: no corruption, state object untouched on refusal (task 10).
- A full drawing (200th stroke, 2000th point, 128 KB): the next input is refused with the named limit and undo makes room again (task 7).
- A session that runs past 10 minutes: t stops at 600000 so the drawing stays valid (task 7).
- Pointer released outside the canvas or window mid-stroke, and a second finger landing during a stroke: points clamp to the edge, the stroke ends once, the second pointer is ignored (tasks 5, 7, 14).

## Tasks

- [ ] 1. Constants, types and palette
  - Files: create `CE/constants.ts`, `CE/types.ts`; test `CE/constants.test.ts`
  - Consumes: nothing
  - Produces: `CANVAS_WIDTH`, `CANVAS_HEIGHT`, `PEN_SIZES`, `LIMITS`, `REPLAY` exactly as in design "Constants"; `PALETTE: readonly { name: string; hex: string; rgb: readonly [number, number, number] }[]` (16 entries, the design table verbatim); types `PaletteIndex`, `PenSize`, `Point`, `Stroke`, `Drawing`, `Tool`, `LimitHit`, `CanvasOp` from design "Data types".
  - Step 1: write the failing test `constants.test.ts`:

    ```ts
    it("has 16 palette entries with paper first and the spec's paper and ink hex", () => {
      expect(PALETTE).toHaveLength(16);
      expect(PALETTE[0]).toMatchObject({ hex: "#f4ead2" });
      expect(PALETTE[1]).toMatchObject({ hex: "#1d1b2e" });
    });
    it("derives rgb from hex and keeps names unique and non-empty", () => {
      /* for each entry: rgb equals parsed hex; new Set(names).size === 16 */
    });
    it("gives every pen 1..15 a WCAG contrast of at least 3 against paper", () => {
      /* relative luminance per WCAG 2.x; for i in 1..15 ratio >= 3 */
    });
    it("has no theme-dependent field on a palette entry", () => {
      expect(Object.keys(PALETTE[3]).sort()).toEqual(["hex", "name", "rgb"]);
    });
    it("pins the limits and sizes", () => {
      expect(LIMITS).toEqual({ maxPointsPerStroke: 2000, maxStrokes: 200, maxBytes: 131072, maxT: 600000, maxBatchPoints: 100 });
      expect(PEN_SIZES).toEqual({ thin: 2, thick: 5 });
      expect(REPLAY).toEqual({ minMs: 2000, maxMs: 3000 });
    });
    ```

  - Step 2: run `bun run test:unit src/features/canvas-engine/constants.test.ts`; expected FAIL with "Cannot find module './constants'"
  - Step 3: create both files; give `PALETTE` the design's names and hex values and write `rgb` as literal tuples. Types only in `types.ts`, `as const` objects in `constants.ts`.
  - Step 4: run the same command; expected PASS
  - Step 5: `git add CE/constants.ts CE/types.ts CE/constants.test.ts` then `git commit -m "feat(canvas-engine): constants, types and palette" -- <those three paths>`
  - _Requirements: 2.1, 2.2, 2.3, 3.1, 4.1, 11.4_

- [ ] 2. Drawing schemas, byte accounting and drawing generator
  - Files: create `CE/schemas/drawing.ts`, `CE/testing/arbitraries.ts`; test `CE/schemas/drawing.test.ts`
  - Consumes: `LIMITS`, `CANVAS_WIDTH`, `CANVAS_HEIGHT`, types (task 1)
  - Produces: `strokeSchema`, `drawingSchema`, `canvasOpSchema` (design "Data types and zod schema"), `validateDrawing(input: unknown)` returning `drawingSchema.safeParse`, `drawingByteSize(strokes: readonly Stroke[]): number`, `pointBytes(p: Point): number`, `strokeBaseBytes(color: PaletteIndex, size: PenSize): number`; in `arbitraries.ts`, `drawingArb: fc.Arbitrary<Drawing>` (0 to 8 strokes of 1 to 30 points, x/y in range, t built from cumulative non-negative deltas so it never decreases across strokes, colours 0 to 15, sizes 2 or 5)
  - Step 1: confirm `grep -n fast-check package.json` finds it. If not, stop and report that the platform plan's task 1 has not landed; do not install it here.
  - Step 2: write the failing tests in `drawing.test.ts`:

    ```ts
    it("accepts a minimal drawing and an empty one", () => {
      expect(validateDrawing([]).success).toBe(true);
      expect(validateDrawing([{ color: 1, size: 2, points: [[0, 0, 0]] }]).success).toBe(true);
    });
    it.each([
      ["x 320", [[320, 0, 0]]], ["y 240", [[0, 240, 0]]], ["x -1", [[-1, 0, 0]]],
      ["t 600001", [[0, 0, 600001]]], ["float", [[1.5, 0, 0]]], ["empty points", []],
    ])("rejects %s", (_n, points) => { /* wrap in a stroke; success false */ });
    it("rejects colour 16, size 3 and an unknown stroke key", () => {});
    it("rejects t that decreases inside a stroke and across strokes", () => {});
    it("accepts equal t values (duplicate timestamps)", () => {});
    it("rejects a stroke with 2001 points and accepts 2000", () => {});
    it("rejects 201 strokes and accepts 200", () => {});
    it("rejects the first drawing whose drawingByteSize passes 131072 and accepts the one before", () => {
      /* five strokes of 2000 points [319,239,600000], then add points one at a time to a sixth until size > 131072; the previous drawing passes, this one fails with one issue about size */
    });
    it("keeps pointBytes and strokeBaseBytes consistent with drawingByteSize", () => {
      /* drawingByteSize(d) === 2 + (n-1 commas) + sum(strokeBaseBytes + sum(pointBytes) + (k-1)) for a hand-built 2-stroke drawing */
    });
    it("canvasOpSchema accepts the four ops and rejects 101 points, negative seq, extra keys, empty points", () => {});
    ```

  - Step 3: run `bun run test:unit src/features/canvas-engine/schemas/drawing.test.ts`; expected FAIL with "Cannot find module './drawing'"
  - Step 4: implement as in the design. The cross-stroke t check and the size check go in `drawingSchema.superRefine`, the size check as one issue. `pointBytes` is `JSON.stringify(p).length`; `strokeBaseBytes` is the length of `{"color":C,"size":S,"points":[]}`. Write `drawingArb` with fast-check.
  - Step 5: run the same command; expected PASS
  - Step 6: `git add` the three files, then `git commit -m "feat(canvas-engine): drawing schemas, byte accounting, generators" -- <paths>`
  - _Requirements: 4.1, 4.2, 4.3, 5.1, 5.2, 5.3, 5.4, 5.5, 9.8_

- [ ] 2.1 Property test: P2 drawing limits (schema half)
  - For any drawing grown past each limit separately (one stroke of 1990 to 2010 points; 190 to 210 one-point strokes; a drawing whose byte size is within 200 bytes either side of 131072), `validateDrawing(d).success` is true if and only if points <= 2000, strokes <= 200 and `drawingByteSize(d) <= 131072`. Property-based test in `CE/schemas/drawing.property.test.ts`, `numRuns: 30`. Run `bun run test:unit src/features/canvas-engine/schemas/drawing.property.test.ts`. Commit `test(canvas-engine): P2 limits property, schema half` with the file as the explicit path.
  - _Validates: 5.1, 5.2, 5.3, 5.4_

- [ ] 3. Bresenham and the stroke rasteriser
  - Files: create `CE/raster.ts`; test `CE/raster.test.ts`
  - Consumes: `CANVAS_WIDTH`, `CANVAS_HEIGHT`, `Stroke` (task 1)
  - Produces: `type IndexBuffer = Uint8Array`; `bresenham(x0, y0, x1, y1, plot: (x: number, y: number) => void): void`; `rasterizeStroke(buf: IndexBuffer, stroke: Stroke, fromPoint?: number): void`; `rasterizeStrokes(strokes: readonly Stroke[], into?: IndexBuffer): IndexBuffer`
  - Step 1: write the failing tests in `raster.test.ts`:

    ```ts
    it("plots both endpoints of a horizontal, vertical, 45-degree and steep line", () => {
      /* collect plot calls; (0,0)->(3,0) = [[0,0],[1,0],[2,0],[3,0]]; (0,0)->(2,5) has 6 pixels, one per y */
    });
    it("plots one pixel for a zero-length line", () => {});
    it("plots the same pixel set for a line and its reverse", () => {});
    it("stamps a thin dot as a 2x2 square at offset 0 and a thick dot as 5x5 at offset 2", () => {
      /* one-point stroke at (10,10): size 2 fills x 10..11, y 10..11; size 5 fills x 8..12, y 8..12 */
    });
    it("clips a thick dot at the top-left and bottom-right corners", () => {
      /* size 5 at (0,0) fills x 0..2, y 0..2 only; at (319,239) fills 317..319 and 237..239 plus x up to 319 clipped */
    });
    it("lets a later stroke, including colour 0, overwrite an earlier one", () => {});
    it("writes stroke.color into the index buffer", () => {});
    it("rasterizeStrokes zero-fills a supplied buffer first and returns it", () => {});
    it("is deterministic: two runs give equal buffers", () => {});
    it("rasterizeStroke with fromPoint k paints only segments from k on", () => {
      /* painting 0..k via a stroke slice then k.. with fromPoint equals one full pass */
    });
    ```

  - Step 2: run `bun run test:unit src/features/canvas-engine/raster.test.ts`; expected FAIL with "Cannot find module './raster'"
  - Step 3: implement. `bresenham` is the classic integer error-term algorithm. The stamp is a square from `x - o` to `x - o + size - 1` with `o = Math.floor((size - 1) / 2)`, clipped. For `fromPoint = 0` stamp point 0 then each segment; for `k > 0` draw segments `i >= k` only. A zero-length segment stamps once.
  - Step 4: run the same command; expected PASS
  - Step 5: `git add` both files, then `git commit -m "feat(canvas-engine): bresenham and stroke rasteriser" -- <paths>`
  - _Requirements: 7.1, 7.3, 7.4, 7.5, 7.6_

- [ ] 4. Pixel handoff for recognition and rendering
  - Files: modify `CE/raster.ts`; test `CE/raster.test.ts`
  - Consumes: `rasterizeStrokes`, `IndexBuffer` (task 3), `PALETTE` (task 1)
  - Produces: `strokesToPixels(strokes): { width: 320; height: 240; ink: Uint8Array }` (internal, not in the barrel); `strokesToRgba(strokes: readonly Stroke[], opts?: { invert?: boolean }): Uint8ClampedArray` (length 307200); `strokesToImageData(strokes, opts?): ImageData`; `indexBufferToRgba(buf: IndexBuffer, out: Uint8ClampedArray): void`
  - Step 1: add failing tests:

    ```ts
    it("paints ink 255,255,255,255 on background 0,0,0,255 by default", () => {});
    it("paints erased pixels as background", () => {
      /* stroke colour 5, then colour 0 over it: that pixel is 0,0,0,255 */
    });
    it("flattens every pen colour 1..15 to the same ink value", () => {});
    it("swaps ink and background with invert: true", () => {});
    it("strokesToImageData wraps the rgba in a 320x240 ImageData (stubbed global)", () => {
      /* vi.stubGlobal("ImageData", class { constructor(public data, public width, public height) {} }) */
    });
    it("indexBufferToRgba writes PALETTE[i].rgb with alpha 255", () => {});
    it("every alpha byte is 255 for any drawing", () => {});
    ```

  - Step 2: run `bun run test:unit src/features/canvas-engine/raster.test.ts`; expected FAIL with "strokesToRgba is not a function" (or an import error)
  - Step 3: implement on top of `rasterizeStrokes`: `ink[i] = buf[i] !== 0 ? 1 : 0`; `strokesToImageData` is `new ImageData(strokesToRgba(...), 320, 240)`.
  - Step 4: run the same command; expected PASS
  - Step 5: `git commit -m "feat(canvas-engine): rgba and ImageData handoff" -- CE/raster.ts CE/raster.test.ts`
  - _Requirements: 10.1, 10.2, 10.3, 10.4_

- [ ] 5. Pointer geometry
  - Files: create `CE/geometry.ts`; test `CE/geometry.test.ts`
  - Consumes: `CANVAS_WIDTH`, `CANVAS_HEIGHT`
  - Produces: `pointToLogical(clientX: number, clientY: number, rect: { left: number; top: number; width: number; height: number }): [number, number]`; `fitScale(containerWidth: number, containerHeight: number): number`
  - Step 1: write the failing tests:

    ```ts
    it("maps with the rect width, so any CSS scale works", () => {
      expect(pointToLogical(150, 100, { left: 100, top: 50, width: 640, height: 480 })).toEqual([25, 25]);
    });
    it("clamps outside positions to 0..319 and 0..239", () => {
      expect(pointToLogical(-50, 9999, { left: 0, top: 0, width: 320, height: 240 })).toEqual([0, 239]);
      expect(pointToLogical(5000, -1, { left: 0, top: 0, width: 320, height: 240 })).toEqual([319, 0]);
    });
    it("floors fractional positions", () => {});
    it("fitScale returns whole numbers: (960,720)->3, (700,500)->2, (320,240)->1, (100,100)->1 (never below 1)", () => {});
    ```

  - Step 2: run `bun run test:unit src/features/canvas-engine/geometry.test.ts`; expected FAIL with "Cannot find module './geometry'"
  - Step 3: implement. `pointToLogical` floors `(clientX - left) / width * 320` and clamps; `fitScale` is `Math.max(1, Math.min(Math.floor(w / 320), Math.floor(h / 240)))`.
  - Step 4: run the same command; expected PASS
  - Step 5: `git add` both, `git commit -m "feat(canvas-engine): pointer geometry" -- <paths>`
  - _Requirements: 1.1, 1.4, 1.6_

- [ ] 6. Tool state
  - Files: create `CE/tool-state.ts`; test `CE/tool-state.test.ts`
  - Consumes: `Tool`, `PenSize`, `PaletteIndex`, `PEN_SIZES` (task 1)
  - Produces: `type ToolState = { tool: Tool; color: PaletteIndex; size: PenSize }`; `initialToolState: ToolState`; `selectTool(s, tool): ToolState`; `selectColor(s, color): ToolState` (ignores 0 and non-integers; selecting a pen colour while the eraser is active switches to the pen); `selectSize(s, size): ToolState`; `strokeColor(s): PaletteIndex` (0 for the eraser, else `s.color`). This module has no design.md entry; the design puts this logic in `use-drawing-canvas.ts`, and the plan moves it into a pure module so the unit project covers it.
  - Step 1: write the failing tests:

    ```ts
    it("starts with the pen, thin size and palette index 1", () => {
      expect(initialToolState).toEqual({ tool: "pen", color: 1, size: 2 });
    });
    it("records eraser strokes as colour 0 at the chosen size", () => {
      const s = selectTool(selectSize(initialToolState, 5), "eraser");
      expect(strokeColor(s)).toBe(0); expect(s.size).toBe(5);
    });
    it("keeps the last pen colour across a round trip through the eraser", () => {
      const s = selectTool(selectTool(selectColor(initialToolState, 7), "eraser"), "pen");
      expect(strokeColor(s)).toBe(7);
    });
    it("ignores colour 0 and out-of-range colours", () => {});
    it("picking a colour while erasing returns to the pen", () => {});
    it("accepts only the two pen sizes", () => {});
    ```

  - Step 2: run `bun run test:unit src/features/canvas-engine/tool-state.test.ts`; expected FAIL with "Cannot find module './tool-state'"
  - Step 3: implement as pure functions returning new objects.
  - Step 4: run the same command; expected PASS
  - Step 5: `git add` both, `git commit -m "feat(canvas-engine): pure tool state" -- <paths>`
  - _Requirements: 3.1, 3.2, 3.3, 3.7_

- [ ] 7. Recorder with limits, undo and clear
  - Files: create `CE/recorder.ts`; modify `CE/testing/arbitraries.ts`; test `CE/recorder.test.ts`
  - Consumes: `drawingByteSize`, `pointBytes`, `strokeBaseBytes` (task 2), `LIMITS`, `Stroke`, `Point`, `LimitHit`, `PaletteIndex`, `PenSize`
  - Produces: `class DrawingRecorder` with the design's members: `constructor(now: () => number)`, `strokes`, `open`, `bytes` (2 for an empty drawing), `begin(color, size, x, y)`, `extend(x, y)`, `end()`, `undo()`, `clear()`, and results `{ ok: true } | { ok: false; limit: LimitHit }` and `{ ok: true; added: Point | null } | { ok: false; limit: LimitHit }`. In `arbitraries.ts`: `type RecorderAction = { type: "begin"; color: number; size: 2 | 5; x: number; y: number } | { type: "extend"; x: number; y: number } | { type: "end" } | { type: "undo" } | { type: "clear" } | { type: "advance"; ms: number }`, `recorderActionArb`, and `runRecorderActions(actions, recorder, clock, onResult?)`, a driver both this task and task 10.1 use (`advance` moves the injected clock; x and y are integers in range, `ms` goes 0 to 700000 so some runs pass maxT).
  - Plan decisions where the spec is silent: `t` is clamped to `LIMITS.maxT`; `begin` while a stroke is open ends that stroke first; `extend` with no open stroke returns `{ ok: true, added: null }`.
  - Step 1: write the failing tests in `recorder.test.ts` with a fake clock `let now = 1000`:

    ```ts
    it("stores t relative to the first begin on an empty drawing", () => {
      /* begin at now=1000, extend at now=1040 -> points [[5,5,0],[6,6,40]] */
    });
    it("keeps the drawing start after undo while strokes remain, and resets it when empty or cleared", () => {});
    it("drops a point equal to the previous x and y (added: null)", () => {});
    it("records a single click as a one-point stroke", () => {
      /* begin, end -> strokes [{points:[[x,y,0]]}] */
    });
    it("records many extend calls in the order given", () => {});
    it("never lets t decrease even if the clock steps back", () => {});
    it("clamps t to 600000 when the clock runs past ten minutes", () => {});
    it("undo and clear return false while a stroke is open or the drawing is empty", () => {});
    it("undo removes only the last stroke; clear empties the list", () => {});
    it("begin while open ends the previous stroke first", () => {});
    it("refuses begin at 200 strokes with limit 'strokes' and accepts again after undo", () => {});
    it("refuses extend at 2000 points with limit 'points', keeps the stroke open, and later moves keep being refused until end()", () => {});
    it("refuses begin and extend with limit 'size' when one more point would pass 131072 bytes, and undo makes room", () => {});
    it("exposes bytes equal to drawingByteSize after every action", () => {});
    ```

  - Step 2: run `bun run test:unit src/features/canvas-engine/recorder.test.ts`; expected FAIL with "Cannot find module './recorder'"
  - Step 3: implement. Keep `bytes` as a running total: a new stroke adds `(strokes.length > 0 ? 1 : 0) + strokeBaseBytes + pointBytes(p)`, an extra point adds `1 + pointBytes(p)`; check the limit before mutating. `strokes` returns the live array typed `readonly`.
  - Step 4: run the same command; expected PASS
  - Step 5: `git add CE/recorder.ts CE/recorder.test.ts CE/testing/arbitraries.ts`, `git commit -m "feat(canvas-engine): recorder with limits, undo, clear" -- <paths>`
  - _Requirements: 3.4, 3.5, 4.3, 5.6, 5.7, 6.1, 6.2, 6.3, 6.4, 6.5_

- [ ] 7.1 Property test: P2 drawing limits (recorder half)
  - For any action sequence from `recorderActionArb` (up to 400 actions; clock steps of 0 to 700000 ms), after every action `validateDrawing(recorder.strokes).success` is true and `recorder.bytes === drawingByteSize(recorder.strokes)`. Property-based test in `CE/recorder.property.test.ts`; the random runs rarely reach 200 strokes or 2000 points, so add one deterministic example that drives the recorder to each limit and asserts `validateDrawing` stays true. Run `bun run test:unit src/features/canvas-engine/recorder.property.test.ts`. Commit `test(canvas-engine): P2 limits property, recorder half` with the file as the explicit path.
  - _Validates: 4.3, 5.6, 5.7_

- [ ] 8. Replay timeline
  - Files: create `CE/replay.ts`; test `CE/replay.test.ts`
  - Consumes: `REPLAY`, `Stroke`
  - Produces: `replayDurationMs(strokes): number`; `truncateAt(strokes, sourceT: number): Stroke[]`; `strokesAtReplayTime(strokes, elapsedMs: number): Stroke[]`; `shouldAnimateReplay(prefersReducedMotion: boolean, requested: boolean): boolean` (false only when reduced motion is preferred and the viewer has not pressed replay)
  - Step 1: write the failing tests:

    ```ts
    it("plays 2500 ms at real speed: duration 2500, and elapsed 1250 shows points with t <= 1250", () => {});
    it("scales a 500 ms drawing up to 2000 and a 9000 ms drawing down to 3000, linearly", () => {
      /* durations 2000 and 3000; at elapsed 1000 of the 9000 drawing, sourceT is 4500 */
    });
    it("returns every point at elapsed >= duration, so the last frame equals the full drawing", () => {});
    it("drops strokes with no visible points and keeps partially drawn strokes", () => {});
    it("a one-dot drawing (D = 0) shows all points at any elapsed time and has duration 2000", () => {});
    it("an empty drawing has duration 0 and no strokes at any time", () => {});
    it("does not mutate its input", () => {});
    it("shouldAnimateReplay: reduced motion needs an explicit request", () => {
      expect(shouldAnimateReplay(true, false)).toBe(false);
      expect(shouldAnimateReplay(true, true)).toBe(true);
      expect(shouldAnimateReplay(false, false)).toBe(true);
    });
    ```

  - Step 2: run `bun run test:unit src/features/canvas-engine/replay.test.ts`; expected FAIL with "Cannot find module './replay'"
  - Step 3: implement. `D` is the t of the last point of the last stroke; `sourceT = elapsedMs * D / replayDurationMs`; clamp with `Math.min(Math.max(D, 2000), 3000)`.
  - Step 4: run the same command; expected PASS
  - Step 5: `git add` both, `git commit -m "feat(canvas-engine): replay timeline" -- <paths>`
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6_

- [ ] 8.1 Property test: P1 save/load and replay round-trip
  - For any `drawingArb` drawing d: (a) `drawingSchema.parse(JSON.parse(JSON.stringify(d)))` deep-equals d; (b) `rasterizeStrokes` of the parsed drawing equals `rasterizeStrokes(d)`; (c) `rasterizeStrokes(strokesAtReplayTime(d, replayDurationMs(d)))` equals `rasterizeStrokes(d)`; (d) painting each stroke with `rasterizeStroke(buf, s, k)` in chunks of any size (chunk boundaries from `fc.array(fc.integer({min:1,max:50}))`) equals `rasterizeStrokes(d)`. Property-based test in `CE/round-trip.test.ts`. Run `bun run test:unit src/features/canvas-engine/round-trip.test.ts`. Commit `test(canvas-engine): P1 round-trip property` with the file as the explicit path.
  - _Validates: 4.4, 7.2, 7.6, 8.4_

- [ ] 9. Live op batcher
  - Files: create `CE/live/batcher.ts`; test `CE/live/batcher.test.ts`
  - Consumes: `CanvasOp`, `Point`, `PaletteIndex`, `PenSize`, `LIMITS`
  - Produces: `type OpBatcher = { point(color, size, p: Point): void; end(): void; undo(): void; clear(): void; dispose(): void }`; `createOpBatcher(opts: { send: (op: CanvasOp) => void; intervalMs?: number; setIntervalFn?: typeof setInterval; clearIntervalFn?: typeof clearInterval }): OpBatcher`
  - Step 1: write the failing tests with an injected manual timer (`setIntervalFn` records the callback and delay; the test calls the callback by hand):

    ```ts
    it("registers a 50 ms interval by default and sends queued points as one points message with colour and size", () => {});
    it("sends nothing for an interval with no new points", () => {});
    it("numbers every message from seq 0, rising by one, across op kinds", () => {
      /* points(0), end(1), undo(2), clear(3) */
    });
    it("end flushes pending points first, then sends end", () => {});
    it("undo and clear send their op", () => {});
    it("splits 250 queued points into messages of 100, 100 and 50, in order, in one flush", () => {});
    it("dispose flushes, clears the interval, and later ticks send nothing", () => {});
    it("every sent op passes canvasOpSchema", () => {});
    ```

  - Step 2: run `bun run test:unit src/features/canvas-engine/live/batcher.test.ts`; expected FAIL with "Cannot find module './batcher'"
  - Step 3: implement. Start one interval on the first queued point and keep it until `dispose`.
  - Step 4: run the same command; expected PASS
  - Step 5: `git add` both, `git commit -m "feat(canvas-engine): live op batcher" -- <paths>`
  - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

- [ ] 10. Live op receiver
  - Files: create `CE/live/receiver.ts`; test `CE/live/receiver.test.ts`
  - Consumes: `canvasOpSchema`, `drawingByteSize`, `pointBytes`, `strokeBaseBytes` (task 2), `LIMITS`, `Stroke`, `Drawing`
  - Produces: `type RemoteState = { strokes: Stroke[]; open: boolean; nextSeq: number; bytes: number }`; `type ApplyStatus = "applied" | "gap" | "stale" | "rejected"`; `createRemoteState(strokes?: Drawing, nextSeq?: number): RemoteState` (`open` false; `bytes` from `drawingByteSize`; its input is trusted and typed, so a caller holding network data runs `validateDrawing` first); `applyOp(state: RemoteState, input: unknown): { state: RemoteState; status: ApplyStatus }`
  - Step 1: write the failing tests:

    ```ts
    it("rejects a message that fails the schema, with the same state object returned", () => {
      const s = createRemoteState(); const r = applyOp(s, { op: "points", seq: 0 });
      expect(r.status).toBe("rejected"); expect(r.state).toBe(s);
    });
    it("reports stale for seq below nextSeq and gap for seq above it, state unchanged", () => {});
    it("a points message opens a stroke with its colour and size, and a later batch with the same colour and size extends it", () => {});
    it("rejects a batch whose colour or size differs from the open stroke", () => {});
    it("end closes the stroke; a following points message opens a new one; end with no open stroke is applied", () => {});
    it("undo removes the last stroke and closes any open one; clear empties the list", () => {});
    it("rejects points that would make 201 strokes, 2001 points in a stroke, or pass 131072 bytes", () => {});
    it("rejects a batch whose first t is below the last stored t, and a batch with decreasing t inside", () => {});
    it("never mutates the input state; applied returns a new object with nextSeq + 1", () => {});
    it("createRemoteState(strokes, 7) resets: the next op must have seq 7, and old seq 0 is stale", () => {});
    it("accepts a message delivered twice only once (second is stale)", () => {});
    ```

  - Step 2: run `bun run test:unit src/features/canvas-engine/live/receiver.test.ts`; expected FAIL with "Cannot find module './receiver'"
  - Step 3: implement in the design's order: schema, then seq, then apply. Copy-on-write the strokes array and the touched stroke only.
  - Step 4: run the same command; expected PASS
  - Step 5: `git add` both, `git commit -m "feat(canvas-engine): live op receiver" -- <paths>`
  - _Requirements: 9.7, 9.8, 9.9_

- [ ] 10.1 Property test: P3 live messages rebuild the drawing
  - For any action sequence from `recorderActionArb`, drive a `DrawingRecorder` with `runRecorderActions`; whenever an action succeeds, feed the matching call to a `createOpBatcher` whose `send` collects ops (`begin` and each added point call `point`, `end` calls `end`, successful `undo` and `clear` call the same), fire the timer callback at random positions, `dispose()` at the end, then apply every collected op in order with `applyOp` from `createRemoteState()`. Every status is `"applied"` and `state.strokes` deep-equals `recorder.strokes`. Property-based test in `CE/live/live-rebuild.test.ts`. Run `bun run test:unit src/features/canvas-engine/live/live-rebuild.test.ts`. Commit `test(canvas-engine): P3 live rebuild property` with the file as the explicit path.
  - _Validates: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6_

- [ ] 11. Keyboard shortcut mapping
  - Files: create `CE/shortcuts.ts`; test `CE/shortcuts.test.ts`
  - Consumes: `Tool`, `PaletteIndex`
  - Produces: `type ShortcutAction = { type: "tool"; tool: Tool } | { type: "undo" } | { type: "color"; index: PaletteIndex }`; `keyToAction(input: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; repeat?: boolean; target: { tagName?: string; isContentEditable?: boolean } | null }): ShortcutAction | null`
  - Step 1: write the failing tests:

    ```ts
    it.each([["b", "pen"], ["B", "pen"], ["e", "eraser"]])("maps %s to the %s tool", () => {});
    it("maps z to undo, 1..9 to colours 1..9 and 0 to colour 10", () => {});
    it("returns null in input, textarea, select and contentEditable targets, for every mapped key", () => {
      /* room chat: typing 'b', 'e', 'z', '5' in an input returns null */
    });
    it("returns null with ctrl, meta or alt held, so Ctrl+Z and Cmd+B are not hijacked", () => {});
    it("returns null for a repeated keydown, so holding Z does not undo the whole drawing", () => {});
    it("returns null for unmapped keys and Enter (submit belongs to the screen)", () => {});
    it("works with a null target (focus on body)", () => {});
    ```

  - Step 2: run `bun run test:unit src/features/canvas-engine/shortcuts.test.ts`; expected FAIL with "Cannot find module './shortcuts'"
  - Step 3: implement; compare `key.toLowerCase()`; the text-field guard checks `tagName` in INPUT, TEXTAREA, SELECT or `isContentEditable`.
  - Step 4: run the same command; expected PASS
  - Step 5: `git add` both, `git commit -m "feat(canvas-engine): keyboard shortcut mapping" -- <paths>`
  - _Requirements: 11.1, 11.2_

- [ ] 12. Sample drawing for the frontend
  - Files: create `CE/testing/fake-drawing.ts`; test `CE/testing/fake-drawing.test.ts`
  - Consumes: `validateDrawing` (task 2), `Drawing`
  - Produces: `makeFakeDrawing(seed: number): Drawing`, deterministic per seed, 3 to 6 strokes, valid, with at least two colours
  - Step 1: write the failing test: same seed gives deep-equal drawings; two different seeds differ; `validateDrawing(makeFakeDrawing(s)).success` for seeds 0 to 50; replay duration of every fake drawing is within 2000 to 3000 after clamping (no assertion on raw D).
  - Step 2: run `bun run test:unit src/features/canvas-engine/testing/fake-drawing.test.ts`; expected FAIL with "Cannot find module './fake-drawing'"
  - Step 3: implement with a small seeded generator (mulberry32 style, a few lines) producing smooth random walks inside the canvas, t rising by 8 to 20 ms per point.
  - Step 4: run the same command; expected PASS
  - Step 5: `git add` both, `git commit -m "feat(canvas-engine): sample drawing for frontend work" -- <paths>`
  - _Requirements: 12.1_

- [ ] 13. Public barrel (pure exports) and purity checks
  - Files: create `CE/index.ts`, `CE/purity.test.ts`; test `CE/index.test.ts`
  - Consumes: everything above
  - Produces: `index.ts` re-exporting the design's "Frontend contract" types, constants and server-safe functions (`strokeSchema`, `drawingSchema`, `canvasOpSchema`, `validateDrawing`, `drawingByteSize`, `rasterizeStrokes`, `strokesToImageData`, `indexBufferToRgba`, `replayDurationMs`, `strokesAtReplayTime`, `createOpBatcher`, `createRemoteState`, `applyOp`) plus the plan's additions the hooks need (`DrawingRecorder`, `keyToAction`, `shouldAnimateReplay`, tool-state functions, `pointToLogical`, `fitScale`, `makeFakeDrawing`). React exports are added in task 16. `strokesToPixels` and `bresenham` stay unexported.
  - Step 1: write the failing tests:

    ```ts
    // index.test.ts
    it("exports every name the design's Frontend contract lists for server-safe code", async () => {
      const api = await import("./index");
      for (const name of ["drawingSchema", "strokeSchema", "canvasOpSchema", "validateDrawing", "drawingByteSize", "rasterizeStrokes", "strokesToImageData", "indexBufferToRgba", "replayDurationMs", "strokesAtReplayTime", "createOpBatcher", "createRemoteState", "applyOp", "LIMITS", "PEN_SIZES", "PALETTE", "REPLAY", "CANVAS_WIDTH", "CANVAS_HEIGHT", "makeFakeDrawing"]) expect(api).toHaveProperty(name);
      expect(api).not.toHaveProperty("strokesToPixels");
    });
    // purity.test.ts: read source files with node:fs
    it("keeps pure modules free of react, DOM globals and ~/server imports", () => {
      /* for raster, geometry, tool-state, recorder, replay, shortcuts, schemas/drawing, live/*, constants, types: no `from "react"`, no `document.`, `window.`, `HTMLCanvasElement`, no `~/server` */
    });
    it("has line drawing only in raster.ts", () => {
      /* no other non-test .ts/.tsx file under CE/ contains `bresenham(` or `lineTo` */
    });
    ```

  - Step 2: run `bun run test:unit src/features/canvas-engine/index.test.ts src/features/canvas-engine/purity.test.ts`; expected FAIL with "Cannot find module './index'"
  - Step 3: write `index.ts` (`export *` or named re-exports, types with `export type`).
  - Step 4: run the same command; expected PASS
  - Step 5: `git add` the three files, `git commit -m "feat(canvas-engine): public barrel and purity checks" -- <paths>`
  - _Requirements: 4.5, 5.5, 7.1, 7.2, 12.1, 12.2_

- [ ] 14. Drawing hook and shortcut hook
  - Files: create `CE/hooks/use-drawing-canvas.ts`, `CE/hooks/use-shortcuts.ts`
  - Consumes: `DrawingRecorder` (7), `createOpBatcher` (9), `pointToLogical`, `fitScale` (5), tool-state functions (6), `rasterizeStroke`, `rasterizeStrokes`, `indexBufferToRgba` (3, 4), `keyToAction` (11)
  - Produces: `useDrawingCanvas(opts?: { onOp?; disabled?; shortcuts?; now? }): DrawingController` and `useShortcuts(handler: (a: ShortcutAction) => void, enabled: boolean): void`, exactly as in design "Frontend contract". The hook contains wiring only: all decisions come from the pure modules above.
  - Verification: no unit test is possible (no DOM project, design "Testing" known gap, and this plan adds no jsdom). The logic these files call is tested in tasks 3 to 11; behaviour is checked in the stories of task 16.
  - Step 1: implement the flow in design "Hooks and components": `pointerdown` ignores events where `!event.isPrimary` or `disabled`, calls `setPointerCapture`, `recorder.begin(strokeColor(tool), size, ...)`, `batcher.point`; `pointermove` maps `getCoalescedEvents()` (fallback the event) through `pointToLogical` and calls `recorder.extend` then `batcher.point` for each `added` point; `pointerup`, `pointercancel` and `lostpointercapture` call `recorder.end` once and `batcher.end` once; after each event repaint through `rasterizeStroke(buf, stroke, fromPoint)` and one `requestAnimationFrame` repaint with `indexBufferToRgba`; undo and clear rebuild with `rasterizeStrokes` and call `batcher.undo`/`clear` only when the recorder returned true. Set `limit` from the refused result and clear it on undo or clear. The canvas props carry `width=320 height=240`, `touch-action: none`, `image-rendering: pixelated`, CSS width `320 * fitScale(...)` and `aria-hidden="true"`.
  - Step 2: run `make typecheck`; expected exit 0
  - Step 3: run `make lint`; expected exit 0 (run `node_modules/.bin/biome check --write src/features/canvas-engine` first if it reports formatting)
  - Step 4: `git add` both, `git commit -m "feat(canvas-engine): drawing and shortcut hooks" -- <paths>`
  - _Requirements: 1.2, 1.3, 1.5, 3.2, 3.4, 3.5, 3.6, 6.4, 11.1, 11.2_

- [ ] 15. Replay hook and remote canvas hook
  - Files: create `CE/hooks/use-replay.ts`, `CE/hooks/use-remote-canvas.ts`
  - Consumes: `strokesAtReplayTime`, `replayDurationMs`, `shouldAnimateReplay` (8), `rasterizeStrokes`, `indexBufferToRgba`, `createRemoteState`, `applyOp` (10)
  - Produces: `useReplay(strokes: readonly Stroke[], opts: { playing?: boolean; onDone?: () => void }): { frame: readonly Stroke[]; replay(): void }`; `useRemoteCanvas(): { strokes: readonly Stroke[]; apply(op: unknown): ApplyStatus; resetTo(strokes: Drawing, nextSeq: number): void }`
  - Verification: as task 14, no unit test is possible; decisions live in tasks 8 and 10.
  - Step 1: implement `useReplay` with `requestAnimationFrame`, calling `strokesAtReplayTime(strokes, elapsed)`; read `matchMedia("(prefers-reduced-motion: reduce)")` and show the final frame once when `shouldAnimateReplay(reduced, requested)` is false; an empty drawing calls `onDone` at once. Implement `useRemoteCanvas` holding `RemoteState` in a ref plus a version counter; `apply` returns the `ApplyStatus` and re-renders only on `applied`; `resetTo` calls `createRemoteState`.
  - Step 2: run `make typecheck`; expected exit 0
  - Step 3: run `make lint`; expected exit 0
  - Step 4: `git add` both, `git commit -m "feat(canvas-engine): replay and remote canvas hooks" -- <paths>`
  - _Requirements: 8.5, 8.6, 9.7, 9.9_

- [ ] 16. Components, stories and the full barrel
  - Files: create `CE/components/drawing-canvas.tsx`, `static-canvas.tsx`, `replay-canvas.tsx`, `tool-dock.tsx`, and one `*.stories.tsx` for each; modify `CE/index.ts`
  - Consumes: hooks (14, 15), `PALETTE`, `PEN_SIZES`, `fitScale`, `makeFakeDrawing` (12), tokens from `packages/shared/tokens.ts` and primitives from `src/shared/components/ui/` for chrome
  - Produces: `DrawingCanvas`, `ToolDock`, `StaticCanvas`, `ReplayCanvas`, `useDrawingCanvas`, `useRemoteCanvas`, `useReplay`, `useShortcuts` and the `DrawingController` type exported from `CE/index.ts`, with the props in design "Frontend contract". Client files start with `"use client"`.
  - Verification: no unit test (no DOM project; known gap). Stories are the check: run `make stories` and walk each story below by hand.
  - Step 1: write the stories: `DrawingCanvas` (draw with mouse, then with touch emulation; release outside the canvas ends the stroke), `ToolDock` (all controls reachable by Tab, each with an accessible name, pressed state visible, swatches named from `PALETTE[i].name`, undo and clear disabled on an empty drawing), `StaticCanvas` and `ReplayCanvas` (both fed `makeFakeDrawing(1)`; replay plays 2 to 3 s; with reduced motion on in the browser the final frame shows at once and the replay button plays it), plus an empty-drawing story for both.
  - Step 2: implement the components. Every control is at least 44x44 CSS px, shows a visible focus ring from the existing tokens, and uses `aria-pressed` for tool, size and swatch selection. `DrawingCanvas` and `StaticCanvas` render the canvas with `aria-hidden="true"`, `image-rendering: pixelated` and the whole-number width from `fitScale`; all three canvases accept the same `readonly Stroke[]` type.
  - Step 3: run `make typecheck`; expected exit 0
  - Step 4: run `make lint` and `make anti-slop`; expected exit 0 (checks the `"use client"` and layer rules)
  - Step 5: run `bun run test:unit src/features/canvas-engine/index.test.ts`; expected PASS (the barrel still exports the pure names after the React exports were added)
  - Step 6: `git add CE/components CE/index.ts`, `git commit -m "feat(canvas-engine): components, stories and full barrel" -- CE/components CE/index.ts`
  - _Requirements: 1.1, 2.3, 3.1, 3.6, 11.3, 11.4, 11.5, 11.6, 11.7, 12.1, 12.3_

- [ ] 17. Final gates
  - Files: none (fix only what a gate reports, inside `CE/`)
  - Step 1: run `make test-unit`; expected all canvas-engine tests PASS
  - Step 2: run `make typecheck`, `make lint`, `make anti-slop`, `make policy`; expected exit 0 each
  - Step 3: run `make knip`; expected no unused files in `CE/`. Unused-export hits on the barrel are expected until daily-dig, ghost-rooms and ad-bounties import it: record them in the commit body and do not silence them.
  - Step 4: confirm `grep -rn "console\." src/features/canvas-engine` prints nothing and `git status --short` shows only canvas-engine paths from this plan.
  - Step 5: if a gate forced a change, `git commit -m "fix(canvas-engine): satisfy final gates" -- <exact changed paths>`; otherwise no commit.
  - _Requirements: 12.1, 12.2_
