# Implementation Plan: canvas-engine

**Goal:** Build the shared drawing engine: 320x240 canvas, palette, tools, the stroke format and its limits, recorder, replay, one Bresenham rasteriser, live-room stroke messages and the pixel handoff to doodle-recognition.

**Architecture:** The stroke list is the source of truth. One pure rasteriser turns it into a palette-index buffer that the screen, replay, server PNG and CNN input all read. Pure modules (schemas, raster, recorder, replay, batcher, receiver) have no React or DOM imports and are tested in the Node unit project; thin hooks and components wrap them.

**Tech Stack:** TypeScript, React, Canvas 2D and pointer events, zod 4 (installed), Vitest (unit project), `fast-check` for property tests (installed by platform task 1, not by this plan).

**Spec:** `.kiro/specs/canvas-engine/requirements.md` and `design.md`. The plan argues from the spec, so executors read both. Paths below are all (planned) under `src/features/canvas-engine/`.

## Global Constraints

- Canvas is 320x240 logical pixels, shown at a whole-number scale with smoothing off.
- Palette has 16 entries: index 0 is paper (the eraser colour), indexes 1 to 15 are pens (TRACKER T2b).
- Exactly two pen sizes, `thin = 2` and `thick = 5` pixels (spike S1 may tune); the eraser uses the same two.
- Stroke is `{color, size, points: [[x, y, t], ...]}`; x is an integer 0 to 319, y 0 to 239, t is integer milliseconds 0 to 600000, non-decreasing across the drawing.
- Limits: 2000 points per stroke, 200 strokes per drawing, 131072 bytes (128 KB) of UTF-8 JSON per drawing, validated by one shared zod schema.
- One Bresenham function and one rasteriser; no other module draws lines.
- Live ops: `points`, `end`, `undo`, `clear`; 50 ms batches; each message has `seq` starting at 0.
- Replay takes 2000 to 3000 ms; reduced motion shows the final frame.
- Shortcuts: B pen, E eraser, Z undo, 1 to 9 and 0 colours; ignored in text fields.
- Every pen colour 1 to 15 has at least 3:1 contrast against paper `#f4ead2`.
- Pure modules import no React, DOM or `~/server/**`. Other features import only from `~/features/canvas-engine`.
- No `console.log` in app code. Use `make test-unit` after every task.

## Review Focus

Input classes the requirements imply that no single feature test covers, most likely first. Each line has its test in the task named at its end.

- The pointer is released outside the canvas or the window mid-stroke: points clamp to the edge and the stroke ends (task 4 clamp test, task 10 handlers).
- A single tap with no movement: a one-point stroke that draws a dot, also with the thick brush at a corner (task 3, task 5).
- Typing the letters b, e, z or digits in room chat: no tool change and no undo (task 9 shortcut guard test).
- The drawing is full (200th stroke, 2000th point): the next input is refused with the named limit and undo makes room again (task 5).
- Live messages that arrive twice, late, or out of order, and a late joiner resetting from a snapshot: no corruption (task 8).

## Tasks

- [ ] 1. Scaffold, dependency, constants and types
  - Files: scaffold with `make new-feature name=canvas-engine`, then delete generated files this spec does not use; create `src/features/canvas-engine/constants.ts`, `src/features/canvas-engine/types.ts`; test `src/features/canvas-engine/constants.test.ts`
  - Consumes: platform task 1 (installs `fast-check`; this plan never runs `bun add`)
  - Produces: `CANVAS_WIDTH = 320`, `CANVAS_HEIGHT = 240`, `PEN_SIZES = { thin: 2, thick: 5 }`, `LIMITS` (design "Constants"), `REPLAY`, `PALETTE: readonly { name: string; hex: string; rgb: readonly [number, number, number] }[]`, and the types `PaletteIndex`, `PenSize`, `Point`, `Stroke`, `Drawing`, `Tool`, `LimitHit`, `CanvasOp` exactly as in design "Data types"
  - Step 1: write the failing test `palette and limits match the spec`:

    ```ts
    it("palette and limits match the spec", () => {
      expect(PALETTE).toHaveLength(16);
      expect(PALETTE[0]).toMatchObject({ name: "Paper", hex: "#f4ead2" });
      expect(PALETTE.every((c) => /^#[0-9a-f]{6}$/.test(c.hex))).toBe(true);
      expect(new Set(PALETTE.map((c) => c.hex)).size).toBe(16);
      expect(LIMITS).toMatchObject({ maxPointsPerStroke: 2000, maxStrokes: 200, maxBytes: 131072 });
      expect(Object.values(PEN_SIZES)).toEqual([2, 5]);
    });
    it("every pen has at least 3:1 contrast against paper", () => {
      const lum = ([r, g, b]: readonly number[]) => {
        const f = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
        return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!);
      };
      const paper = lum(PALETTE[0]!.rgb);
      for (const pen of PALETTE.slice(1)) {
        const l = lum(pen.rgb);
        expect((Math.max(l, paper) + 0.05) / (Math.min(l, paper) + 0.05)).toBeGreaterThanOrEqual(3);
      }
    });
    ```

  - Step 2: run `make test-unit`; expected FAIL with "Cannot find module './constants'"
  - Step 3: implement `constants.ts` and `types.ts` using the palette table in design.md; derive `rgb` from `hex` once at module load. Do not install anything: `fast-check` comes from platform task 1.
  - Step 4: run `make test-unit` and `make policy`; expected PASS
  - _Requirements: 2.1, 2.2, 2.3, 3.1, 4.1, 5.1 to 5.3_

- [ ] 2. Stroke and drawing schemas, byte size, test generators
  - Files: create `src/features/canvas-engine/schemas/drawing.ts`, `src/features/canvas-engine/testing/arbitraries.ts`; test `src/features/canvas-engine/schemas/drawing.test.ts`
  - Consumes: `LIMITS`, `CANVAS_WIDTH`, `CANVAS_HEIGHT`, types from task 1
  - Produces: `strokeSchema`, `drawingSchema`, `canvasOpSchema`, `validateDrawing(input: unknown): ReturnType<typeof drawingSchema.safeParse>`, `drawingByteSize(strokes: readonly Stroke[]): number`, `pointBytes(p: Point): number`, `strokeBaseBytes(color: number, size: number): number`; `drawingArb: fc.Arbitrary<Drawing>` (0 to 8 valid strokes of 1 to 40 points, t cumulative) and `strokeArb`
  - Step 1: write the failing tests:

    ```ts
    it("accepts a one-point eraser stroke", () => {
      expect(validateDrawing([{ color: 0, size: 5, points: [[0, 0, 0]] }]).success).toBe(true);
    });
    it.each([
      ["x 320", [{ color: 1, size: 2, points: [[320, 0, 0]] }]],
      ["y 240", [{ color: 1, size: 2, points: [[0, 240, 0]] }]],
      ["colour 16", [{ color: 16, size: 2, points: [[0, 0, 0]] }]],
      ["size 3", [{ color: 1, size: 3, points: [[0, 0, 0]] }]],
      ["float x", [{ color: 1, size: 2, points: [[1.5, 0, 0]] }]],
      ["t decreasing", [{ color: 1, size: 2, points: [[0, 0, 5], [1, 1, 4]] }]],
      ["t decreasing across strokes", [{ color: 1, size: 2, points: [[0, 0, 9]] }, { color: 1, size: 2, points: [[0, 0, 3]] }]],
      ["empty stroke", [{ color: 1, size: 2, points: [] }]],
      ["extra key", [{ color: 1, size: 2, points: [[0, 0, 0]], id: 1 }]],
    ])("rejects %s", (_n, input) => {
      expect(validateDrawing(input).success).toBe(false);
    });
    it("drawingByteSize equals the UTF-8 length of the JSON", () => {
      const d = [{ color: 3, size: 2 as const, points: [[10, 20, 30]] as Point[] }];
      expect(drawingByteSize(d)).toBe(JSON.stringify(d).length);
    });
    it("canvasOpSchema rejects a batch of 101 points and a negative seq", () => { /* both false */ });
    ```

  - Step 2: run `make test-unit`; expected FAIL with "Cannot find module './drawing'"
  - Step 3: implement the schemas as in design "Data types and zod schema". `drawingSchema` is `z.array(strokeSchema).max(200).superRefine(...)` checking t monotonic and `drawingByteSize <= LIMITS.maxBytes`. Implement `strokeBaseBytes` and `pointBytes` per design's byte accounting. Write `drawingArb` with `fc.array(strokeArb, { maxLength: 8 })`, building t as a running sum of non-negative steps.
  - Step 4: run `make test-unit`; expected PASS
  - _Requirements: 4.1, 4.2, 4.3, 5.1 to 5.5_

- [ ] 2.1 Property test: P2 drawing limits (schema half)
  - For any valid drawing grown past exactly one limit (a stroke to 2001 points, strokes to 201, or enough points to exceed 131072 bytes), `validateDrawing(d).success` is false; for any drawing at or under all three limits it is true. Include one fixed case at exactly 2000 points, exactly 200 strokes and a drawing whose byte size is 131072 (accepted) and 131073 (rejected). Property-based test in `src/features/canvas-engine/schemas/drawing.test.ts` using `fc.assert(fc.property(...))`.
  - _Validates: 5.1, 5.2, 5.3, 5.4_

- [ ] 3. Shared rasteriser and pixel handoff
  - Files: create `src/features/canvas-engine/raster.ts`; test `src/features/canvas-engine/raster.test.ts`
  - Consumes: `PALETTE`, `CANVAS_WIDTH`, `CANVAS_HEIGHT`, `Stroke`
  - Produces: `IndexBuffer`, `InkBuffer`, `bresenham(x0, y0, x1, y1, plot)`, `rasterizeStroke(buf, stroke, fromPoint = 0): void`, `rasterizeStrokes(strokes, into?): IndexBuffer`, `strokesToPixels(strokes): InkBuffer` (internal), `strokesToRgba(strokes, opts?: { invert?: boolean }): Uint8ClampedArray`, `strokesToImageData(strokes, opts?: { invert?: boolean }): ImageData`, `indexBufferToRgba(buf, out): void`
  - Step 1: write the failing tests:

    ```ts
    it("bresenham plots both ends of (0,0)-(3,1)", () => {
      const seen: [number, number][] = [];
      bresenham(0, 0, 3, 1, (x, y) => seen.push([x, y]));
      expect(seen).toEqual([[0, 0], [1, 0], [2, 1], [3, 1]]);
    });
    it("a zero-length line plots one pixel", () => { /* (5,5)-(5,5) gives [[5,5]] */ });
    it("a one-point thick stroke at the corner stamps a clipped 3x3", () => {
      const buf = rasterizeStrokes([{ color: 5, size: 5, points: [[0, 0, 0]] }]);
      const set = [...buf.keys()].filter((i) => buf[i] === 5);
      expect(set).toEqual([0, 1, 2, 320, 321, 322, 640, 641, 642]);
    });
    it("a one-point thin stroke stamps a 2x2 from the point", () => {
      const buf = rasterizeStrokes([{ color: 5, size: 2, points: [[10, 10, 0]] }]);
      const set = [...buf.keys()].filter((i) => buf[i] === 5);
      expect(set).toEqual([3210, 3211, 3530, 3531]);
    });
    it("a later eraser stroke overwrites ink", () => { /* colour 4 line, then colour 0 over it: all background */ });
    it("strokesToRgba paints ink white and background black, opaque", () => {
      const rgba = strokesToRgba([{ color: 4, size: 2, points: [[0, 0, 0]] }]);
      expect(rgba).toHaveLength(320 * 240 * 4);
      expect([...rgba.slice(0, 4)]).toEqual([255, 255, 255, 255]);
      expect([...rgba.slice(4 * 100, 4 * 100 + 4)]).toEqual([0, 0, 0, 255]);
    });
    it("erased pixels are background in strokesToRgba", () => {
      const rgba = strokesToRgba([
        { color: 4, size: 2, points: [[0, 0, 0], [20, 0, 10]] },
        { color: 0, size: 5, points: [[0, 0, 20], [20, 0, 30]] },
      ]);
      expect(rgba.every((v, i) => (i % 4 === 3 ? v === 255 : v === 0))).toBe(true);
    });
    it("invert swaps ink and background", () => { /* first pixel [0,0,0,255], an empty pixel [255,255,255,255] */ });
    it("strokesToImageData wraps the buffer as 320x240 ImageData", () => {
      vi.stubGlobal("ImageData", class { constructor(public data: Uint8ClampedArray, public width: number, public height: number) {} });
      const img = strokesToImageData([]);
      expect([img.width, img.height, img.data.length]).toEqual([320, 240, 307200]);
    });
    it("indexBufferToRgba writes the palette colour with alpha 255", () => { /* index 1 gives PALETTE[1].rgb */ });
    ```

  - Step 2: run `make test-unit`; expected FAIL with "Cannot find module './raster'"
  - Step 3: implement per design "Rasteriser": the integer Bresenham with both endpoints, square stamp with offset `floor((size - 1) / 2)` clipped to bounds, `rasterizeStrokes` zero-fills `into` first. `strokesToPixels` returns `{ width: 320, height: 240, ink }` for internal use. `strokesToRgba` maps ink to `255,255,255,255` and background to `0,0,0,255` (swapped when `invert` is true); `strokesToImageData` is `new ImageData(strokesToRgba(...), 320, 240)`.
  - Step 4: run `make test-unit`; expected PASS
  - _Requirements: 7.1 to 7.6, 10.1 to 10.4_

- [ ] 4. Geometry helpers
  - Files: create `src/features/canvas-engine/geometry.ts`; test `src/features/canvas-engine/geometry.test.ts`
  - Consumes: `CANVAS_WIDTH`, `CANVAS_HEIGHT`
  - Produces: `pointToLogical(clientX, clientY, rect): [number, number]`, `fitScale(containerWidth, containerHeight): number`
  - Step 1: write the failing tests:

    ```ts
    const rect = { left: 10, top: 20, width: 640, height: 480 };
    it("maps and clamps pointer positions", () => {
      expect(pointToLogical(10, 20, rect)).toEqual([0, 0]);
      expect(pointToLogical(649.9, 260, rect)).toEqual([319, 120]);
      expect(pointToLogical(700, 900, rect)).toEqual([319, 239]);
      expect(pointToLogical(-5, -5, rect)).toEqual([0, 0]);
    });
    it("fits whole-number scales", () => {
      expect(fitScale(960, 540)).toBe(2);
      expect(fitScale(640, 720)).toBe(2);
      expect(fitScale(319, 239)).toBe(1);
    });
    ```

  - Step 2: run `make test-unit`; expected FAIL with "pointToLogical is not defined"
  - Step 3: implement as in design "Geometry"
  - Step 4: run `make test-unit`; expected PASS
  - _Requirements: 1.1, 1.4, 1.6_

- [ ] 5. Recorder with limits, undo and clear
  - Files: create `src/features/canvas-engine/recorder.ts`; test `src/features/canvas-engine/recorder.test.ts`
  - Consumes: `drawingByteSize`, `pointBytes`, `strokeBaseBytes`, `validateDrawing`, `LIMITS`, `Stroke`, `LimitHit`
  - Produces: `class DrawingRecorder` with the members in design "Recorder"
  - Step 1: write the failing tests:

    ```ts
    it("records t as ms since the first stroke and drops duplicate points", () => {
      let clock = 1000;
      const r = new DrawingRecorder(() => clock);
      r.begin(4, 1, 5, 5);
      clock = 1016; expect(r.extend(6, 5)).toMatchObject({ ok: true });
      clock = 1032; expect(r.extend(6, 5)).toEqual({ ok: true, added: null });
      r.end();
      expect(r.strokes).toEqual([{ color: 4, size: 2, points: [[5, 5, 0], [6, 5, 16]] }]);
    });
    it("a tap makes a one-point stroke", () => { /* begin + end gives 1 stroke with 1 point */ });
    it("refuses the 201st stroke with limit 'strokes' and undo makes room", () => { /* 200 begin+end, 201st refused, undo(), begin ok */ });
    it("stops at 2000 points with limit 'points'", () => { /* extend 1999 distinct moves ok, next refused, stroke has 2000 points */ });
    it("refuses input that would pass 131072 bytes with limit 'size'", () => { /* fill with long-t points across strokes until refused, strokes still valid */ });
    it("undo and clear do nothing while a stroke is open", () => { /* both return false */ });
    it("clear and undo-to-empty restart the clock", () => { /* next begin has t 0 */ });
    ```

  - Step 2: run `make test-unit`; expected FAIL with "DrawingRecorder is not defined"
  - Step 3: implement `DrawingRecorder` per design: keep a running `bytes` total with `pointBytes` and `strokeBaseBytes`; compute t as `Math.round(now() - startedAt)` and raise it to the previous point's t if lower; clamp nothing (callers pass logical coordinates; `begin` and `extend` throw `RangeError` on non-integers or out-of-range coordinates).
  - Step 4: run `make test-unit`; expected PASS
  - _Requirements: 3.4, 3.5, 5.6, 5.7, 6.1 to 6.5_

- [ ] 5.1 Property test: P2 drawing limits (recorder half)
  - For any sequence of recorder actions (begin with any colour 0 to 15 and size 2 or 5, extend, end, undo, clear) with any in-range coordinates and any non-decreasing clock steps, `validateDrawing(recorder.strokes).success` is true and `recorder.bytes === drawingByteSize(recorder.strokes)`. Use a model generator of up to 3000 actions plus a variant that biases toward long strokes so the 2000-point and byte limits are reached. Property-based test in `src/features/canvas-engine/recorder.test.ts`.
  - _Validates: 5.6, 4.3_

- [ ] 6. Replay timeline
  - Files: create `src/features/canvas-engine/replay.ts`; test `src/features/canvas-engine/replay.test.ts`
  - Consumes: `REPLAY`, `Stroke`, `rasterizeStrokes`
  - Produces: `replayDurationMs(strokes): number`, `truncateAt(strokes, sourceT): Stroke[]`, `strokesAtReplayTime(strokes, elapsedMs): Stroke[]`
  - Step 1: write the failing tests:

    ```ts
    const d: Stroke[] = [{ color: 1, size: 2, points: [[0, 0, 0], [10, 0, 4000]] }];
    it("clamps duration to 2000..3000 and returns 0 for an empty drawing", () => {
      expect(replayDurationMs(d)).toBe(3000);
      expect(replayDurationMs([{ color: 1, size: 2, points: [[0, 0, 500]] }])).toBe(2000);
      expect(replayDurationMs([{ color: 1, size: 2, points: [[0, 0, 2500]] }])).toBe(2500);
      expect(replayDurationMs([])).toBe(0);
    });
    it("shows only points reached so far, scaled", () => {
      expect(strokesAtReplayTime(d, 0)[0]!.points).toHaveLength(1);
      expect(strokesAtReplayTime(d, 1500)[0]!.points).toHaveLength(1);
      expect(strokesAtReplayTime(d, 3000)[0]!.points).toHaveLength(2);
    });
    it("a one-dot drawing (D = 0) shows at once", () => { /* elapsed 0 returns the stroke */ });
    ```

  - Step 2: run `make test-unit`; expected FAIL with "replayDurationMs is not defined"
  - Step 3: implement per design "Replay" (A9: `sourceT = elapsedMs * D / duration`; when D is 0 return all points)
  - Step 4: run `make test-unit`; expected PASS
  - _Requirements: 8.1 to 8.4, 8.6_

- [ ] 6.1 Property test: P1 save/load and replay round-trip
  - For any `drawingArb` drawing d: (a) `drawingSchema.parse(JSON.parse(JSON.stringify(d)))` deep-equals d; (b) `rasterizeStrokes` of the loaded drawing equals `rasterizeStrokes(d)`; (c) `rasterizeStrokes(strokesAtReplayTime(d, replayDurationMs(d)))` equals `rasterizeStrokes(d)`; (d) painting each stroke with `rasterizeStroke(buf, s, k)` in random chunk sizes (first point count, then the rest) equals `rasterizeStrokes(d)`. Property-based test in `src/features/canvas-engine/replay.test.ts`.
  - _Validates: 4.4, 7.2, 7.6, 8.4_

- [ ] 7. Live op batcher
  - Files: create `src/features/canvas-engine/live/batcher.ts`; test `src/features/canvas-engine/live/batcher.test.ts`
  - Consumes: `CanvasOp`, `LIMITS`
  - Produces: `createOpBatcher(opts): OpBatcher` as in design "Live-room messages"
  - Step 1: write the failing tests using `vi.useFakeTimers()`:

    ```ts
    it("sends one points message per 50 ms with seq rising by one", () => {
      const sent: CanvasOp[] = [];
      const b = createOpBatcher({ send: (o) => sent.push(o) });
      b.point(4, 1, [1, 1, 0]); b.point(4, 1, [2, 1, 10]);
      vi.advanceTimersByTime(50);
      expect(sent).toEqual([{ op: "points", seq: 0, color: 4, size: 2, points: [[1, 1, 0], [2, 1, 10]] }]);
      vi.advanceTimersByTime(100);
      expect(sent).toHaveLength(1); // idle intervals send nothing
    });
    it("end flushes pending points first, then sends end", () => { /* seq 0 points, seq 1 end */ });
    it("undo and clear send their ops", () => {});
    it("splits more than 100 queued points into several messages", () => { /* 250 points: 100,100,50 */ });
    it("passes every message through canvasOpSchema", () => {});
    ```

  - Step 2: run `make test-unit`; expected FAIL with "createOpBatcher is not defined"
  - Step 3: implement per design; start the timer on the first queued point and stop it after `end`, `dispose` and idle flushes
  - Step 4: run `make test-unit`; expected PASS
  - _Requirements: 9.1 to 9.5_

- [ ] 8. Live op receiver
  - Files: create `src/features/canvas-engine/live/receiver.ts`; test `src/features/canvas-engine/live/receiver.test.ts`
  - Consumes: `canvasOpSchema`, `LIMITS`, `pointBytes`, `strokeBaseBytes`, `Stroke`
  - Produces: `RemoteState`, `ApplyStatus`, `createRemoteState(strokes?, nextSeq?)`, `applyOp(state, input: unknown)`
  - Step 1: write the failing tests:

    ```ts
    it("applies points, end, undo, clear in order", () => { /* final strokes as expected, statuses all applied */ });
    it("reports a gap for seq ahead and stale for seq behind, without changing state", () => {
      const s0 = createRemoteState();
      expect(applyOp(s0, { op: "end", seq: 2 })).toEqual({ state: s0, status: "gap" });
      const s1 = applyOp(s0, { op: "clear", seq: 0 }).state;
      expect(applyOp(s1, { op: "clear", seq: 0 }).status).toBe("stale");
    });
    it("rejects schema failures, a 2001st point, a 201st stroke, decreasing t, and a colour change mid-stroke", () => {});
    it("a late joiner resets from a snapshot and continues at nextSeq", () => {
      const s = createRemoteState([{ color: 1, size: 2, points: [[0, 0, 0]] }], 7);
      expect(applyOp(s, { op: "points", seq: 7, color: 1, size: 2, points: [[1, 0, 5]] }).status).toBe("applied");
    });
    ```

  - Step 2: run `make test-unit`; expected FAIL with "createRemoteState is not defined"
  - Step 3: implement per design "Live-room messages"; return the same state object on every non-`applied` status; never mutate the input state
  - Step 4: run `make test-unit`; expected PASS
  - _Requirements: 9.6 to 9.9_

- [ ] 8.1 Property test: P3 live messages rebuild the drawing
  - For any sequence of recorder actions fed through `createOpBatcher` (fake timers, flushing at random points) and then in order to `applyOp` from `createRemoteState()`, every status is `applied` and `state.strokes` equals `recorder.strokes`. Property-based test in `src/features/canvas-engine/live/receiver.test.ts`.
  - _Validates: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6_

- [ ] 9. Keyboard shortcut mapping and sample drawing
  - Files: create `src/features/canvas-engine/shortcuts.ts`, `src/features/canvas-engine/testing/fake-drawing.ts`; test `src/features/canvas-engine/shortcuts.test.ts`, `src/features/canvas-engine/testing/fake-drawing.test.ts`
  - Consumes: `Tool`, `PaletteIndex`, `validateDrawing`
  - Produces: `type ShortcutAction = { type: "tool"; tool: Tool } | { type: "undo" } | { type: "color"; color: PaletteIndex }`; `keyToAction(key: string, target: { tagName: string; isContentEditable: boolean }): ShortcutAction | null`; `makeFakeDrawing(seed?: number): Drawing`
  - Step 1: write the failing tests:

    ```ts
    const body = { tagName: "BODY", isContentEditable: false };
    it("maps B, E, Z and digits (Q3 default)", () => {
      expect(keyToAction("b", body)).toEqual({ type: "tool", tool: "pen" });
      expect(keyToAction("E", body)).toEqual({ type: "tool", tool: "eraser" });
      expect(keyToAction("z", body)).toEqual({ type: "undo" });
      expect(keyToAction("1", body)).toEqual({ type: "color", color: 1 });
      expect(keyToAction("9", body)).toEqual({ type: "color", color: 9 });
      expect(keyToAction("0", body)).toEqual({ type: "color", color: 10 });
      expect(keyToAction("x", body)).toBeNull();
    });
    it("ignores keys typed into text fields", () => {
      for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) expect(keyToAction("z", { tagName, isContentEditable: false })).toBeNull();
      expect(keyToAction("b", { tagName: "DIV", isContentEditable: true })).toBeNull();
    });
    it("fake drawing is valid and deterministic", () => {
      expect(validateDrawing(makeFakeDrawing(1)).success).toBe(true);
      expect(makeFakeDrawing(1)).toEqual(makeFakeDrawing(1));
    });
    ```

  - Step 2: run `make test-unit`; expected FAIL with "keyToAction is not defined"
  - Step 3: implement both. `makeFakeDrawing` builds a few strokes (a loop of line segments across colours 1 to 15, one eraser stroke) from a small seeded generator.
  - Step 4: run `make test-unit`; expected PASS
  - _Requirements: 11.1, 11.2, 12.1_

- [ ] 10. Drawing hook with pointer events
  - Files: create `src/features/canvas-engine/hooks/use-drawing-canvas.ts`, `src/features/canvas-engine/hooks/use-shortcuts.ts`
  - Consumes: `DrawingRecorder`, `createOpBatcher`, `rasterizeStroke`, `rasterizeStrokes`, `indexBufferToRgba`, `pointToLogical`, `keyToAction`, `PEN_SIZES`
  - Produces: `useDrawingCanvas(opts?)`: `DrawingController` exactly as in design "Frontend contract"
  - Step 1: no unit test exists for hooks (no DOM project, see design "Testing"). Write the Storybook story in task 11 first, then run it to see the canvas fail to draw.
  - Step 2: implement the hook: `"use client"`; one `IndexBuffer` in a ref; pointer handlers per design "Hooks and components" (`setPointerCapture`, coalesced events, `pointercancel` and `lostpointercapture` end the stroke); `disabled` ignores pointer and keyboard input; the eraser records colour 0; `setColor` ignores 0; `useShortcuts` attaches one `keydown` listener on `window` calling `keyToAction(e.key, e.target)` and does not call `preventDefault` for ignored keys.
  - Step 3: run `bun run typecheck` and `make lint`; expected PASS
  - _Requirements: 1.1 to 1.6, 3.1 to 3.7, 6.1 to 6.5, 9.2 to 9.4, 11.1, 11.2_

- [ ] 11. Components and stories
  - Files: create `src/features/canvas-engine/components/drawing-canvas.tsx`, `static-canvas.tsx`, `replay-canvas.tsx`, `tool-dock.tsx`, `hooks/use-replay.ts`, `hooks/use-remote-canvas.ts`, `components/canvas-engine.stories.tsx`
  - Consumes: everything from tasks 1 to 10; `strokesAtReplayTime`, `replayDurationMs`, `applyOp`, `createRemoteState`, `fitScale`
  - Produces: `DrawingCanvas`, `StaticCanvas`, `ReplayCanvas`, `ToolDock`, `useReplay`, `useRemoteCanvas` with the props in design "Frontend contract"
  - Step 1: write `canvas-engine.stories.tsx` with four stories: Draw (DrawingCanvas plus ToolDock), Static (`makeFakeDrawing(1)`), Replay (`makeFakeDrawing(1)`, playing), and Live (two canvases, the left one's `onOp` feeding `useRemoteCanvas().apply` for the right one).
  - Step 2: implement the components. Canvas element: `width={320} height={240}`, `image-rendering: pixelated`, CSS size `320 * scale` by `240 * scale` from `fitScale` and a `ResizeObserver`, `touch-action: none`, `aria-hidden="true"`. `ToolDock`: swatches in a `role="radiogroup"` with each swatch a button named by `PALETTE[i].name`; pen, eraser, thin and thick as `aria-pressed` buttons; undo and clear disabled when `!canUndo`; all targets at least 44x44 CSS px; a visible focus ring using the repo's focus token. `ReplayCanvas` shows the final frame at once when `matchMedia("(prefers-reduced-motion: reduce)")` matches.
  - Step 3: run `bun run typecheck`, `make lint`, `make anti-slop`, then `make stories` and check by hand: draw with mouse, undo with Z, switch to eraser with E, clear; the Live story mirrors strokes; Tab reaches every dock control.
  - _Requirements: 1.1, 1.3, 3.6, 8.1, 8.5, 11.3 to 11.7, 12.3_

- [ ] 12. Public barrel and final checks
  - Files: create `src/features/canvas-engine/index.ts`; test `src/features/canvas-engine/index.test.ts`
  - Consumes: all modules
  - Produces: the export list under design "Frontend contract", nothing else
  - Step 1: write the failing test `src/features/canvas-engine/index.test.ts`: import from `./index` and assert that `drawingSchema`, `validateDrawing`, `rasterizeStrokes`, `strokesToImageData`, `createOpBatcher`, `applyOp`, `PALETTE`, `LIMITS` are defined, and that `strokesToRgba(makeFakeDrawing(1)).length === 307200`.
  - Step 2: run `make test-unit`; expected FAIL with "Cannot find module './index'"
  - Step 3: write `index.ts` re-exporting the contract; do not export internals (`bresenham` stays unexported unless a consumer needs it, because only the rasteriser should draw lines, R7.2).
  - Step 4: run `make test-unit`, `bun run typecheck`, `make lint`, `make anti-slop`, `make knip`, `make policy`; expected PASS, with knip reporting no unused exports beyond the planned consumer features (add them to the knip entries only if the repo already does so for feature barrels).
  - _Requirements: 4.5, 12.1, 12.2_

## Coverage check

R1: tasks 4, 10, 11. R2: task 1. R3: tasks 1, 5, 10, 11. R4: tasks 2, 6.1. R5: tasks 2, 2.1, 5, 5.1. R6: task 5. R7: task 3. R8: tasks 6, 6.1, 11. R9: tasks 7, 8, 8.1. R10: task 3. R11: tasks 9, 11. R12: tasks 9, 11, 12.

Property tests: P1 task 6.1, P2 tasks 2.1 and 5.1, P3 task 8.1.
