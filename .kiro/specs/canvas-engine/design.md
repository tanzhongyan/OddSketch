# Design: canvas-engine

Requirements: `.kiro/specs/canvas-engine/requirements.md`. Numbers like R5.3 point at its criteria. Paths marked (planned) do not exist yet.

## Approaches considered

| Approach                                                                                                                 | Trade-off                                                                                                                                                        | Verdict  |
| ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| A. Draw with Canvas 2D calls (`lineTo`, `stroke`) on screen, and write a separate Bresenham for the server and the CNN   | Fast to start, but anti-aliasing and line caps differ per runtime, so canvas, server PNG and CNN input disagree. Breaks TRACKER T2 ("one shared draw function"). | Rejected |
| B. One pure Bresenham rasteriser writing a palette-index buffer (320x240 `Uint8Array`); every consumer reads that buffer | One code path. Pure, so it runs in Node tests and on the server. Costs a full-buffer repaint per change (76,800 pixels, about 0.3 ms).                           | Chosen   |
| C. Store drawings as bitmaps instead of strokes                                                                          | Loses replay and live deltas, and T2 already fixes strokes as the format.                                                                                        | Rejected |

Choice: B. The stroke list is the source of truth. The index buffer is derived from it and is rebuilt on undo, clear and load. Live drawing paints only the new segments with the same function (`rasterizeStroke` with a start index), so the incremental result equals a full rebuild (property P1d).

## Module layout (planned)

All under `src/features/canvas-engine/`. Create the slice by hand; do not run `make new-feature`, because it also adds a router, a database test, a `src/app/canvas-engine/` page and an edit to `src/server/api/root.ts`, none of which this feature has.

| File                                                | Responsibility                                                                                                                    | React/DOM? |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `constants.ts`                                      | Canvas size, `LIMITS`, `PALETTE`, `PEN_SIZES`, replay bounds                                                                      | no         |
| `types.ts`                                          | `Stroke`, `Drawing`, `Point`, `CanvasOp`, tool and result types                                                                   | no         |
| `schemas/drawing.ts`                                | zod schemas, `validateDrawing`, `drawingByteSize`, `pointBytes`, `strokeBaseBytes`                                                | no         |
| `raster.ts`                                         | `bresenham`, `rasterizeStroke`, `rasterizeStrokes`, `strokesToPixels`, `strokesToRgba`, `strokesToImageData`, `indexBufferToRgba` | no         |
| `geometry.ts`                                       | `pointToLogical`, `fitScale`                                                                                                      | no         |
| `tool-state.ts`                                     | `ToolState`, `initialToolState`, `selectTool`, `selectColor`, `selectSize`, `strokeColor` (R3.2, R3.3, R3.7)                      | no         |
| `recorder.ts`                                       | `DrawingRecorder` (strokes, limits, undo, clear, clock)                                                                           | no         |
| `replay.ts`                                         | `replayDurationMs`, `truncateAt`, `strokesAtReplayTime`, `shouldAnimateReplay` (R8.5)                                             | no         |
| `live/batcher.ts`                                   | `createOpBatcher` (`STROKE_BATCH_MS` batches, end, undo, clear, `seq`)                                                            | no         |
| `live/receiver.ts`                                  | `createRemoteState`, `applyOp`                                                                                                    | no         |
| `shortcuts.ts`                                      | `keyToAction`: key to tool, undo or colour, with the text-field guard                                                             | no         |
| `testing/fake-drawing.ts`, `testing/arbitraries.ts` | Sample drawing for the frontend; fast-check generators                                                                            | no         |
| `hooks/use-drawing-canvas.ts`                       | Pointer events, tool state, repaint, wires recorder and batcher                                                                   | yes        |
| `hooks/use-shortcuts.ts`                            | Window `keydown` listener that calls `keyToAction`                                                                                | yes        |
| `hooks/use-replay.ts`                               | Timer-driven replay frames                                                                                                        | yes        |
| `hooks/use-remote-canvas.ts`                        | Holds `RemoteState`, exposes `apply`, `resetTo`                                                                                   | yes        |
| `components/drawing-canvas.tsx`                     | Interactive canvas element                                                                                                        | yes        |
| `components/static-canvas.tsx`                      | Read-only canvas for any stroke list (results, live viewers, billboard)                                                           | yes        |
| `components/replay-canvas.tsx`                      | Canvas that replays a stroke list                                                                                                 | yes        |
| `components/tool-dock.tsx`                          | Tools, sizes, swatches, undo, clear                                                                                               | yes        |
| `index.ts`                                          | The public barrel (see Frontend contract)                                                                                         | mixed      |

Tests sit next to each file as `<name>.test.ts` (unit project, Node environment, no DOM). Hooks and components are not unit-tested here (no DOM project exists); see Testing.

## Constants

```ts
export const CANVAS_WIDTH = 320;
export const CANVAS_HEIGHT = 240;
export const PEN_SIZES = { thin: 2, thick: 5 } as const; // decided in cross-spec review; spike S1 may tune
export const LIMITS = {
  maxPointsPerStroke: 2000,
  maxStrokes: 200,
  maxBytes: 131072, // 128 KB of UTF-8 JSON
  maxT: 600000, // A4
  maxBatchPoints: 100, // one batch at the 100 ms default; a receiver rejects larger
} as const;
export const REPLAY = { minMs: 2000, maxMs: 3000 } as const;
```

### Palette (Q1 default; swap here only)

Index 0 is paper and is the eraser colour. Indexes 1 to 15 are pens. Hex values 0 and 1 come from the `dir-1.html` doodle (`#f4ead2`, `#1d1b2e`); the rest are chosen. Contrast check: every pen 1 to 15 has a WCAG relative-luminance contrast ratio of at least 3:1 against paper `#f4ead2` (ratios in the table), so no pen is near-invisible on the canvas; task 1 pins this in a test. The owner may change any colour (Q1).

| Index | Name   | Hex       | Contrast vs paper |
| ----- | ------ | --------- | ----------------- |
| 0     | Paper  | `#f4ead2` | (background)      |
| 1     | Ink    | `#1d1b2e` | 14.05             |
| 2     | Slate  | `#4a4660` | 7.51              |
| 3     | Mist   | `#807c94` | 3.36              |
| 4     | Red    | `#c0392b` | 4.54              |
| 5     | Orange | `#d9600f` | 3.12              |
| 6     | Gold   | `#a67c00` | 3.19              |
| 7     | Lime   | `#4a8c1c` | 3.47              |
| 8     | Forest | `#1d5c3a` | 6.64              |
| 9     | Teal   | `#1a8a7a` | 3.54              |
| 10    | Blue   | `#3f78d0` | 3.65              |
| 11    | Navy   | `#1f2a6b` | 10.95             |
| 12    | Purple | `#7b4fb5` | 4.84              |
| 13    | Pink   | `#d1478a` | 3.52              |
| 14    | Brown  | `#7a4a2b` | 6.17              |
| 15    | Cyan   | `#0a8bb5` | 3.27              |

`PALETTE: readonly { name: string; hex: string; rgb: readonly [number, number, number] }[]` has length 16 (R2.1). Same in both themes (R2.3).

## Data types and zod schema

```ts
// types.ts
export type PaletteIndex = number; // integer 0..15 (branded in code as 0|1|...|15 is optional)
export type PenSize = 2 | 5;
export type Point = readonly [x: number, y: number, t: number];
export type Stroke = { color: PaletteIndex; size: PenSize; points: Point[] };
export type Drawing = Stroke[];
export type Tool = "pen" | "eraser";
export type LimitHit = "points" | "strokes" | "size";

export type CanvasOp =
  | { op: "points"; seq: number; color: PaletteIndex; size: PenSize; points: Point[] }
  | { op: "end"; seq: number }
  | { op: "undo"; seq: number }
  | { op: "clear"; seq: number };
```

```ts
// schemas/drawing.ts
import { z } from "zod";

const pointSchema = z.tuple([
  z.number().int().min(0).max(CANVAS_WIDTH - 1),
  z.number().int().min(0).max(CANVAS_HEIGHT - 1),
  z.number().int().min(0).max(LIMITS.maxT),
]);

export const strokeSchema = z.strictObject({
  color: z.number().int().min(0).max(15),
  size: z.union([z.literal(2), z.literal(5)]),
  points: z.array(pointSchema).min(1).max(LIMITS.maxPointsPerStroke),
});

export const drawingSchema = z
  .array(strokeSchema)
  .max(LIMITS.maxStrokes)
  .superRefine((strokes, ctx) => {
    // t never decreases along the whole drawing (R4.3)
    // drawingByteSize(strokes) <= LIMITS.maxBytes (R5.3), reported as one issue
  });

export const canvasOpSchema = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("points"), seq: seqSchema, color: ..., size: ..., points: z.array(pointSchema).min(1).max(LIMITS.maxBatchPoints) }),
  z.strictObject({ op: z.literal("end"), seq: seqSchema }),
  z.strictObject({ op: z.literal("undo"), seq: seqSchema }),
  z.strictObject({ op: z.literal("clear"), seq: seqSchema }),
]);

export const drawingByteSize = (strokes: readonly Stroke[]): number =>
  new TextEncoder().encode(JSON.stringify(strokes)).length;
export const pointBytes = (p: Point): number => JSON.stringify(p).length; // see byte accounting below
export const validateDrawing = (input: unknown) => drawingSchema.safeParse(input);
```

`seqSchema` is `z.number().int().min(0)`. Strokes may have `color` 0 (eraser). Callers in other specs write `.input(z.object({ strokes: drawingSchema, ... }))` (R5.5). Running byte totals avoid re-stringifying: the JSON length of a drawing is `2` for the outer brackets, plus `1` per comma between strokes, plus per stroke `strokeBaseBytes(color, size)` (the length of `{"color":C,"size":S,"points":[]}`), plus `pointBytes(p)` per point (the length of `[x,y,t]`) and `1` per comma between points. `strokeBaseBytes` and `pointBytes` live in `schemas/drawing.ts` and are shared by the recorder and the receiver; P2 pins that the running total equals `drawingByteSize`.

Residual risk: zod parses the whole array before the size check runs, so a hostile body with millions of points costs CPU. The platform spec should keep the tRPC/Next request body limit at or below about 1 MB; `drawingSchema` also stops arrays at 200 strokes and 2000 points before the refine.

## Rasteriser

```ts
// raster.ts
export type IndexBuffer = Uint8Array; // length CANVAS_WIDTH * CANVAS_HEIGHT, index = y * 320 + x
export type InkBuffer = { width: 320; height: 240; ink: Uint8Array }; // 1 = ink

export function bresenham(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  plot: (x: number, y: number) => void,
): void;
export function rasterizeStroke(buf: IndexBuffer, stroke: Stroke, fromPoint?: number): void;
export function rasterizeStrokes(strokes: readonly Stroke[], into?: IndexBuffer): IndexBuffer;
export function strokesToPixels(strokes: readonly Stroke[]): InkBuffer; // internal building block
export function strokesToRgba(
  strokes: readonly Stroke[],
  opts?: { invert?: boolean },
): Uint8ClampedArray; // pure, 320*240*4
export function strokesToImageData(
  strokes: readonly Stroke[],
  opts?: { invert?: boolean },
): ImageData; // public handoff (T1/F)
export function indexBufferToRgba(buf: IndexBuffer, out: Uint8ClampedArray): void; // PALETTE lookup, alpha 255
```

Rules (R7):

- `bresenham` is the classic integer algorithm, plotting both endpoints, so a zero-length line plots one pixel. It orders the endpoints first, so a line and its reverse plot the same pixels (direction-independent; the server PNG author can rely on this).
- `rasterizeStroke(buf, stroke, fromPoint = 0)`: for `fromPoint = 0` stamp point 0, then for each `i >= 1` draw `bresenham(p[i-1], p[i])`. For `fromPoint = k > 0` draw only segments `i >= k`, so appending points paints only what is new.
- The stamp for `(x, y)` fills the square `x - o .. x - o + size - 1` by the same in y, with `o = floor((size - 1) / 2)` (A1), clipped to the canvas, with value `stroke.color`.
- `rasterizeStrokes` zero-fills the buffer (paper) when `into` is given, then draws strokes in order.
- `strokesToPixels` rasterises, then sets `ink[i] = buf[i] !== 0 ? 1 : 0` (R10.2). It is an internal building block and is not exported from the barrel.
- `strokesToRgba` maps ink to opaque white `255,255,255,255` and background (index 0, including erased pixels) to opaque black `0,0,0,255`. With `{ invert: true }` it swaps them (black ink on white) so doodle-recognition can change polarity after spike S1 without a second adapter.
- `strokesToImageData` is `new ImageData(strokesToRgba(strokes, opts), 320, 240)`. It is the only handoff to doodle-recognition: `recognizeDoodle(strokesToImageData(strokes))` (TRACKER T1, cross-spec contract F). `ImageData` exists in browsers and Web Workers but not in the Node unit project, so tests cover `strokesToRgba` directly and `strokesToImageData` with a stubbed `ImageData` global.

Server PNG (ad-bounties, daily-dig): `rasterizeStrokes(strokes)` plus `PALETTE[i].rgb`, then their own PNG encoder.

## Geometry

```ts
export function pointToLogical(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): [number, number];
export function fitScale(containerWidth: number, containerHeight: number): number; // max(1, min(floor(w/320), floor(h/240)))
```

`pointToLogical` floors `(clientX - left) / width * 320` and clamps to 0..319 (R1.4, R1.6); y likewise to 0..239. Using the rect width makes it correct at any CSS scale.

## Recorder

```ts
export class DrawingRecorder {
  constructor(now: () => number);                       // production: () => performance.now()
  get strokes(): readonly Stroke[];
  get open(): boolean;                                  // a stroke is in progress
  get bytes(): number;                                  // running drawingByteSize
  begin(color: PaletteIndex, size: PenSize, x: number, y: number): { ok: true } | { ok: false; limit: LimitHit };
  extend(x: number, y: number): { ok: true; added: Point | null } | { ok: false; limit: LimitHit };
  end(): void;
  undo(): boolean;   // false while open or when empty (R3.4)
  clear(): boolean;  // false while open or when empty
}
```

- First `begin` on an empty drawing stores `startedAt = now()`; `t = Math.round(now() - startedAt)`, then raised to the previous point's t if lower (monotone, R4.3).
- `begin` refuses with `strokes` at 200 and with `size` when one more one-point stroke would pass 131072 bytes. `extend` refuses with `points` at 2000 points (the stroke stays open, later moves are ignored until `end`) and with `size` likewise (R5.6, R5.7).
- `extend` returns `added: null` when x,y equal the last point (A5, R6.3).
- `clear` resets `startedAt`; `undo` to empty also resets it (R6.2).
- `t` is also capped: `t = Math.min(t, LIMITS.maxT)` after the monotone step (R6.6), so the recorder never emits a `t` the schema rejects.
- `begin` while `open` calls `end()` first (R6.7). `extend` with no open stroke returns `{ ok: true, added: null }`.

## Replay

```ts
export function replayDurationMs(strokes: readonly Stroke[]): number; // clamp(D, 2000, 3000); D = last point t
export function truncateAt(strokes: readonly Stroke[], sourceT: number): Stroke[]; // points with t <= sourceT, strokes with none dropped
export function strokesAtReplayTime(strokes: readonly Stroke[], elapsedMs: number): Stroke[];
```

`strokesAtReplayTime` maps `sourceT = elapsedMs * D / replayDurationMs(strokes)` (A9) and returns `truncateAt(...)`. At `elapsedMs >= replayDurationMs` it returns every point, so the last frame is `rasterizeStrokes(strokes)` exactly (R8.4, P1c). With D = 0, any elapsed time returns all points. An empty drawing returns `[]` and `replayDurationMs` returns 0 (R8.6). Because replay is a prefix of the stroke list rendered by the shared rasteriser, replay cannot differ from the canvas.

`useReplay` runs `requestAnimationFrame`, calls `strokesAtReplayTime`, rasterises and paints. With `prefers-reduced-motion: reduce` it paints the final frame once unless `replay()` is called from a control (R8.5).

## Live-room messages

Payload type is `CanvasOp` (above). Ghost-rooms sends it as the `stroke` WebSocket message to the Room Durable Object (T7) and adds nothing to the format.

```ts
// live/batcher.ts
export type OpBatcher = {
  point(color: PaletteIndex, size: PenSize, p: Point): void; // queue; starts the batch timer if needed
  end(): void; // flush pending points, then send { op: "end" }
  undo(): void; // send { op: "undo" }
  clear(): void; // send { op: "clear" }
  dispose(): void; // flush and stop the timer
};
export function createOpBatcher(opts: {
  send: (op: CanvasOp) => void;
  intervalMs?: number; // default STROKE_BATCH_MS = 100, floor 50 (R9.2)
  setIntervalFn?: typeof setInterval; // injectable for tests
  clearIntervalFn?: typeof clearInterval;
}): OpBatcher;
```

- `seq` starts at 0 for a fresh batcher and rises by one per message sent (R9.1, A8).
- A `points` message carries colour and size (R9.5), at most `LIMITS.maxBatchPoints` points; a longer queue is split into several messages in the same flush.
- An interval with no queued points sends nothing (R9.2).
- A colour or size change flushes the queue first, so each `points` message has one style.

```ts
// live/receiver.ts
export type RemoteState = { strokes: Stroke[]; open: boolean; nextSeq: number; bytes: number };
export type ApplyStatus = "applied" | "gap" | "stale" | "rejected";
export function createRemoteState(strokes?: Drawing, nextSeq?: number): RemoteState; // late joiner reset (R9.9); `open` false, `bytes` from `drawingByteSize`
export function applyOp(
  state: RemoteState,
  input: unknown,
): { state: RemoteState; status: ApplyStatus };
```

`applyOp` order of checks: schema (`canvasOpSchema`) fails: `rejected`. `seq < nextSeq`: `stale`. `seq > nextSeq`: `gap` (R9.7). Otherwise apply:

- `points`: if no stroke is open, open one with the message colour and size (refuse if 200 strokes); else the open stroke must have the same colour and size. Append the points if the stroke stays within 2000 points, within `maxBytes`, and t does not decrease; otherwise `rejected` (R9.8).
- `end`: close the open stroke (no-op when none).
- `undo`: remove the last stroke and close any open one. `clear`: empty the list.

On `applied`, `nextSeq` rises by one and the state is a new object. On `gap`, `stale` and `rejected` the input state is returned unchanged.

## Hooks and components

Interactive canvas flow: `pointerdown` calls `setPointerCapture`, `recorder.begin`, `batcher.point`; `pointermove` reads `getCoalescedEvents()` (falls back to the event itself), maps each with `pointToLogical`, calls `recorder.extend` and `batcher.point` for each added point; `pointerup`, `pointercancel` and `lostpointercapture` call `recorder.end` and `batcher.end`. After each event it calls `rasterizeStroke(buf, stroke, fromPoint)` and schedules one repaint (`indexBufferToRgba` into an `ImageData`, `putImageData`). Undo and clear rebuild the buffer with `rasterizeStrokes`. The canvas element has `width=320 height=240`, CSS `image-rendering: pixelated`, CSS width `320 * fitScale(...)`, `touch-action: none`, and `aria-hidden="true"` (R11.6).

Tool state lives in the pure `tool-state.ts`; the hook only holds it. `ToolState = { tool: Tool; color: PaletteIndex; size: PenSize }`, `initialToolState = { tool: "pen", color: 1, size: 2 }`. `strokeColor(state)` is 0 for the eraser and `color` otherwise. `selectColor` ignores 0 and non-integers, and picking a pen colour while erasing returns to the pen. Switching tools never loses `color` (R3.3).

Pointer rules in the hook (R1.7): `pointerdown` ignores events where `isPrimary` is false, or while `disabled`. The hook always calls `batcher.end()` (with `recorder.end()`) before a colour or size change can reach the batcher, so a queued batch never mixes colours or sizes; the batcher does not check this itself.

Shortcut input: `keyToAction(input: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; repeat?: boolean; target: { tagName?: string; isContentEditable?: boolean } | null }): ShortcutAction | null`, with `ShortcutAction = { type: "tool"; tool: Tool } | { type: "undo" } | { type: "color"; index: PaletteIndex }`. It compares `key.toLowerCase()`, returns null in input, textarea, select and contentEditable targets, and returns null when ctrl, meta or alt is held (so Ctrl+Z and Cmd+B keep their browser meaning) or when `repeat` is true (so holding Z does not undo the whole drawing). `shouldAnimateReplay(prefersReducedMotion, requested)` is false only when reduced motion is preferred and no replay control was pressed (R8.5).

## Frontend contract

Everything below is exported from `src/features/canvas-engine/index.ts` (planned). Other features import from `~/features/canvas-engine` only.

Types and constants: `Stroke`, `Drawing`, `Point`, `PaletteIndex`, `PenSize`, `Tool`, `LimitHit`, `CanvasOp`, `ApplyStatus`, `RemoteState`, `OpBatcher`, `IndexBuffer`, `DrawingController` (type only, exported with the React API), `CANVAS_WIDTH`, `CANVAS_HEIGHT`, `LIMITS`, `PEN_SIZES`, `PALETTE`, `REPLAY`.

Also exported for the hooks: `rasterizeStroke(buf, stroke, fromPoint?)` (incremental repaint) and the `IndexBuffer` type above.

Server code (other features' routers and `scripts/`) imports only the types, constants and server-safe functions from this barrel, never the React API.

Server-safe functions: `strokeSchema`, `drawingSchema`, `canvasOpSchema`, `validateDrawing(input: unknown)`, `drawingByteSize(strokes)`, `rasterizeStrokes(strokes, into?)`, `strokesToImageData(strokes, opts?)` (`ImageData` is a browser and worker type; call it only there), `indexBufferToRgba(buf, out)`, `replayDurationMs`, `strokesAtReplayTime`, `createOpBatcher`, `createRemoteState`, `applyOp`.

React API:

```ts
type DrawingController = {
  canvasProps: React.ComponentProps<"canvas">; // ref, pointer handlers, style
  tool: Tool;
  setTool(tool: Tool): void;
  color: PaletteIndex;
  setColor(color: PaletteIndex): void; // 1..15 only; 0 is ignored
  size: PenSize;
  setSize(size: PenSize): void;
  strokes: readonly Stroke[];
  canUndo: boolean;
  undo(): void;
  clear(): void;
  limit: LimitHit | null; // last refusal, cleared by undo or clear
  snapshot(): Drawing; // deep copy to submit
  reset(): void; // empty drawing and restart the clock
};
function useDrawingCanvas(opts?: {
  onOp?: (op: CanvasOp) => void; // live rooms: called by the batcher
  disabled?: boolean; // true when it is not this player's turn
  shortcuts?: boolean; // default true
  now?: () => number; // default performance.now
}): DrawingController;

function DrawingCanvas(props: { controller: DrawingController; className?: string }): JSX.Element;
function ToolDock(props: {
  controller: DrawingController;
  orientation?: "row" | "column";
}): JSX.Element; // swatches, pen, eraser, thin, thick, undo, clear
function StaticCanvas(props: { strokes: readonly Stroke[]; className?: string }): JSX.Element;
function ReplayCanvas(props: {
  strokes: readonly Stroke[];
  playing?: boolean;
  onDone?: () => void;
  className?: string;
}): JSX.Element;

function useRemoteCanvas(): {
  strokes: readonly Stroke[];
  apply(op: unknown): ApplyStatus; // room client calls on each stroke message
  resetTo(strokes: Drawing, nextSeq: number): void; // sync reply from the drawer (T7)
};
```

Usage: daily screen calls `useDrawingCanvas()`, renders `DrawingCanvas` and `ToolDock`, and at the end of each of the 7 daily rounds sends `snapshot()` with the round number to `daily.submit` (`src/features/daily-dig/server/router.ts`), whose input uses `drawingSchema`; Request drawings go to `ads.submit` (`src/features/ad-bounties/server/ads-router.ts`) the same way. A room viewer renders `StaticCanvas strokes={remote.strokes}`. The billboard renders `ReplayCanvas`. Doodle-recognition callers do `recognizeDoodle(strokesToImageData(snapshot()))`; no other spec writes an adapter. For the frontend developer's early work there is `makeFakeDrawing(seed)` in `src/features/canvas-engine/testing/fake-drawing.ts` (planned), which returns a valid sample drawing and is also used by tests.

## Correctness properties

Each is a property-based test (see `.kiro/steering/testing.md`) with a shared `drawingArb` generator of valid drawings in `src/features/canvas-engine/testing/arbitraries.ts` (planned).

- **P1 (T10: stroke save/load and replay round-trip).** For any valid drawing d: (a) `drawingSchema.parse(JSON.parse(JSON.stringify(d)))` deep-equals d; (b) `rasterizeStrokes` of the loaded drawing equals `rasterizeStrokes(d)`; (c) `rasterizeStrokes(strokesAtReplayTime(d, replayDurationMs(d)))` equals `rasterizeStrokes(d)`; (d) painting stroke by stroke with `rasterizeStroke(buf, s, k)` in chunks of any size equals `rasterizeStrokes(d)`. Validates R4.4, R7.2, R7.6, R8.4.
- **P2 (T10: drawing limits always enforced).** For any drawing d that is otherwise valid, `validateDrawing(d).success` is true if and only if every stroke has at most 2000 points, d has at most 200 strokes and `drawingByteSize(d) <= 131072`. Over-limit inputs are produced by growing a valid drawing past each limit separately. For any sequence of recorder actions (begin, extend, end, undo, clear) with arbitrary coordinates and clock steps, `recorder.strokes` always passes `validateDrawing`, and `recorder.bytes` equals `drawingByteSize(recorder.strokes)`. Validates R5.1 to R5.4, R5.6, R4.3.
- **P3 (live messages rebuild the drawing; not a T10 tag).** For any sequence of recorder actions, passing the batcher's messages in order to `applyOp` from `createRemoteState()` gives `strokes` equal to the recorder's strokes, and every status is `applied`. Validates R9.1 to R9.6.

Examples (not properties): `bresenham` known lines, a thick stroke stamp at an edge, `pointToLogical` clamping, `fitScale` values, `applyOp` returning `gap` and `stale`, `strokesToRgba` treating eraser pixels as background.

## Testing

- Unit project (`make test-unit`, Node, no DOM): everything not marked React above.
- Hooks and components: no DOM test project exists, and adding jsdom is a new dependency. They are checked by the frontend developer through Storybook stories (`make stories`) in `components/*.stories.tsx` (planned) and by the canvas e2e step in the daily-dig spec. This is a known gap.
- A property-based testing library is needed: `fast-check` (devDependency; its rationale goes in the pull request description and ADR 0003). The platform spec's task 1 adds it (owner approved); this plan depends on that task and never installs it.
