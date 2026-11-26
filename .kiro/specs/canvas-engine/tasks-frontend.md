# Implementation Plan: canvas-engine (frontend)

**Goal:** Build the React half of the shared drawing engine: the drawing, replay and remote-canvas hooks, the keyboard hook, the four canvas components and their Storybook stories.

**Split:** This is the frontend plan (Zhong Yan). The pure logic is in `.kiro/specs/canvas-engine/tasks.md` (WeiShen, the backend plan). Every export this plan calls is listed in "Contract from backend" with the backend task that delivers it.

**Architecture:** Hooks and components are wiring only. Every decision (tool state, limits, recorder, replay timing, remote apply, shortcut mapping, geometry) is made by the backend's pure modules, which have unit tests. This plan has no unit tests because no DOM test project exists (design "Testing", a known gap); it is checked by typecheck, lint, anti-slop and Storybook stories.

**Tech Stack:** TypeScript strict, React 19, Canvas 2D and pointer events, Storybook 10 (`make stories`), design tokens from `packages/shared/tokens.ts`, primitives from `src/shared/components/ui/`.

**Spec:** `.kiro/specs/canvas-engine/requirements.md` and `design.md` (sections "Hooks and components" and "Frontend contract"). Every path below is under `src/features/canvas-engine/` (written `CE/`; expand it in every command) unless it starts with `.kiro`.

## Contract from backend

Import these from `~/features/canvas-engine` once the backend task lands, or from the file named here. Until then, start with the stories of tasks 3 and 4 using `makeFakeDrawing` (backend task 12), which needs only backend tasks 1 and 2.

| Export                                                                                       | Type                                                                                                                                                                                                 | Delivered by backend task |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| `CANVAS_WIDTH`, `CANVAS_HEIGHT`, `PEN_SIZES`, `PALETTE`, `LIMITS`, `REPLAY`                  | constants; `PALETTE[i]` is `{ name, hex, rgb }`, `PEN_SIZES` is `{ thin: 2, thick: 5 }`                                                                                                              | 1                         |
| `Stroke`, `Drawing`, `Point`, `PaletteIndex`, `PenSize`, `Tool`, `LimitHit`, `CanvasOp`      | types                                                                                                                                                                                                | 1                         |
| `validateDrawing`, `drawingByteSize` (not used by the UI; listed so the barrel test matches) | `(input: unknown) => SafeParseReturn`, `(strokes) => number`                                                                                                                                         | 2                         |
| `rasterizeStroke`, `rasterizeStrokes`, `IndexBuffer`                                         | `(buf: IndexBuffer, stroke: Stroke, fromPoint?: number) => void`, `(strokes, into?: IndexBuffer) => IndexBuffer`                                                                                     | 3                         |
| `indexBufferToRgba`                                                                          | `(buf: IndexBuffer, out: Uint8ClampedArray) => void`                                                                                                                                                 | 4                         |
| `pointToLogical`, `fitScale`                                                                 | `(clientX, clientY, rect) => [number, number]`, `(containerWidth, containerHeight) => number`                                                                                                        | 5                         |
| `ToolState`, `initialToolState`, `selectTool`, `selectColor`, `selectSize`, `strokeColor`    | `{ tool: Tool; color: PaletteIndex; size: PenSize }` and pure `(state, value) => ToolState`; `strokeColor(state) => PaletteIndex`                                                                    | 6                         |
| `DrawingRecorder`                                                                            | class: `begin`, `extend`, `end`, `undo`, `clear`, `strokes`, `open`, `bytes`; `begin` and `extend` return `{ ok: true, ... } or { ok: false; limit: LimitHit }`; `undo` and `clear` return `boolean` | 7                         |
| `replayDurationMs`, `strokesAtReplayTime`, `shouldAnimateReplay`                             | `(strokes) => number`, `(strokes, elapsedMs) => Stroke[]`, `(prefersReducedMotion, requested) => boolean`                                                                                            | 8                         |
| `createOpBatcher`, `OpBatcher`                                                               | `({ send: (op: CanvasOp) => void }) => { point, end, undo, clear, dispose }`                                                                                                                         | 9                         |
| `createRemoteState`, `applyOp`, `RemoteState`, `ApplyStatus`                                 | `(strokes?, nextSeq?) => RemoteState`; `(state, input: unknown) => { state, status }`                                                                                                                | 10                        |
| `keyToAction`, `ShortcutAction`                                                              | `(input: { key, ctrlKey?, metaKey?, altKey?, repeat?, target }) => ShortcutAction or null`                                                                                                           | 11                        |
| `makeFakeDrawing`                                                                            | `(seed: number) => Drawing`                                                                                                                                                                          | 12                        |
| `CE/index.ts` with the pure exports and a final `// UI exports` comment                      | barrel                                                                                                                                                                                               | 13                        |

## Global Constraints

- Canvas element: `width=320 height=240`, CSS `image-rendering: pixelated`, CSS width `320 * fitScale(containerWidth, containerHeight)`, `touch-action: none`, `aria-hidden="true"`.
- Palette is the same in both themes: swatches use `PALETTE[i].hex`, never a theme token. UI chrome uses tokens and `src/shared/components/ui/` primitives and meets WCAG 2.2 AA.
- Every tool, size and swatch control is keyboard-focusable, has an accessible name, exposes selected state with `aria-pressed`, is at least 44x44 CSS px and shows a visible focus ring. Swatch names are `PALETTE[i].name`.
- Replay takes 2000 to 3000 ms; with `prefers-reduced-motion: reduce` it shows the final frame at once unless the viewer presses a replay control.
- All client files start with `"use client"` and never import `~/server/**` or `server-only`.
- Visual direction (layout, spacing, dock arrangement beyond "below the canvas on phones, left of it on desktop") is the frontend developer's choice.
- No `*.test.tsx`, no jsdom, no Playwright, no `console.log`. This plan creates or edits only `CE/hooks/`, `CE/components/`, `CE/index.ts` (below the `// UI exports` comment) and `CE/index.ui.test.ts`.

## Review Focus

Inputs the spec implies that no feature test covers, most likely first. Each has a story or check in the task named at the end.

- Pointer released outside the canvas or the window mid-stroke: the stroke ends once and later moves add nothing (tasks 1, 3).
- A second finger landing during a stroke: ignored, the first stroke continues (tasks 1, 3).
- Typing in a text field on the same page while shortcuts are on: no tool change, no undo (task 1; mapping tested in backend task 11).
- The drawing hits a limit: the controller's `limit` is set, the player can undo or clear, and `limit` clears (tasks 1, 3).
- `disabled` flips to true mid-stroke (turn ends in a room): the stroke ends and further input is ignored (tasks 1, 3).

## Tasks

- [ ] 1. Drawing hook and shortcut hook
  - Files: create `CE/hooks/use-drawing-canvas.ts`, `CE/hooks/use-shortcuts.ts`
  - Consumes: `DrawingRecorder`, `createOpBatcher`, `pointToLogical`, `fitScale`, tool-state functions, `rasterizeStroke`, `rasterizeStrokes`, `indexBufferToRgba`, `keyToAction` (backend tasks 3 to 11)
  - Produces: `useDrawingCanvas(opts?: { onOp?: (op: CanvasOp) => void; disabled?: boolean; shortcuts?: boolean; now?: () => number }): DrawingController` with the controller type from design "Frontend contract" (`canvasProps`, `tool`, `setTool`, `color`, `setColor`, `size`, `setSize`, `strokes`, `canUndo`, `undo`, `clear`, `limit`, `snapshot`, `reset`), and `useShortcuts(handler: (action: ShortcutAction) => void, enabled: boolean): void`
  - Verification: no unit test is possible here; the logic these hooks call is tested in the backend plan. Behaviour is checked in the stories of task 3.
  - Step 1: implement `useDrawingCanvas` per design "Hooks and components". `pointerdown` returns early when `!event.isPrimary` or `disabled` (R1.7), otherwise calls `setPointerCapture`, `recorder.begin(strokeColor(toolState), toolState.size, x, y)` and `batcher.point` (R1.2). `pointermove` maps each of `getCoalescedEvents()` (fallback: the event) through `pointToLogical` in order and calls `recorder.extend` then `batcher.point` for every `added` point (R6.4, R1.4). `pointerup`, `pointercancel` and `lostpointercapture` call `recorder.end()` and `batcher.end()` once (R1.5). When `disabled` turns true during a stroke, end it the same way. Call `batcher.end()` before any colour or size change reaches the batcher (design "Hooks and components").
  - Step 2: in the same file repaint through `rasterizeStroke(buf, stroke, fromPoint)` after each event and one `requestAnimationFrame` repaint with `indexBufferToRgba` and `putImageData`. `undo` and `clear` call the recorder, rebuild the buffer with `rasterizeStrokes` only when it returned true, and call `batcher.undo()` or `batcher.clear()` only then (R3.4, R3.5). `canUndo` is `strokes.length > 0 && !recorder.open`. Set `limit` from a refused result and clear it on undo, clear and `reset` (R5.7). Set `touch-action: none` in `canvasProps.style` so the page does not scroll while drawing (R1.3).
  - Step 3: implement `useShortcuts` as one window `keydown` listener, removed on cleanup, that calls `keyToAction({ key, ctrlKey, metaKey, altKey, repeat, target: event.target })` and the handler with a non-null result; in `useDrawingCanvas` the handler dispatches tool, undo and colour actions (R11.1, R11.2). Colour action indexes 1 to 15 go through `selectColor`.
  - Step 4: run `make typecheck`; expected exit 0
  - Step 5: run `make lint`; expected exit 0 (run `node_modules/.bin/biome check --write src/features/canvas-engine` first if it reports formatting)
  - Step 6: `git add CE/hooks/use-drawing-canvas.ts CE/hooks/use-shortcuts.ts`, `git commit -m "feat(canvas-engine): drawing and shortcut hooks" -- <those two paths>`
  - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.7, 3.2, 3.4, 3.5, 5.7, 6.4, 11.1, 11.2_

- [ ] 2. Replay hook and remote canvas hook
  - Files: create `CE/hooks/use-replay.ts`, `CE/hooks/use-remote-canvas.ts`
  - Consumes: `strokesAtReplayTime`, `replayDurationMs`, `shouldAnimateReplay` (backend task 8), `createRemoteState`, `applyOp` (backend task 10), `Stroke`, `Drawing`, `ApplyStatus`
  - Produces: `useReplay(strokes: readonly Stroke[], opts: { playing?: boolean; onDone?: () => void }): { frame: readonly Stroke[]; replay(): void }`; `useRemoteCanvas(): { strokes: readonly Stroke[]; apply(op: unknown): ApplyStatus; resetTo(strokes: Drawing, nextSeq: number): void }`
  - Verification: no unit test is possible; decisions live in backend tasks 8 and 10.
  - Step 1: implement `useReplay` with `requestAnimationFrame`, calling `strokesAtReplayTime(strokes, elapsed)` each frame and `onDone` once at `replayDurationMs(strokes)`. Read `matchMedia("(prefers-reduced-motion: reduce)")`; when `shouldAnimateReplay(reduced, requested)` is false show the full list once, with `requested` true after `replay()` is called. An empty drawing calls `onDone` at once (R8.5, R8.6).
  - Step 2: implement `useRemoteCanvas` holding `RemoteState` in a ref plus a version counter. `apply` returns the `applyOp` status and re-renders only on `"applied"`. `resetTo` calls `createRemoteState(strokes, nextSeq)`. Its doc comment states that callers must run `validateDrawing` on network strokes first and pass an integer `nextSeq >= 0` (R9.9).
  - Step 3: run `make typecheck`; expected exit 0
  - Step 4: run `make lint`; expected exit 0
  - Step 5: `git add CE/hooks/use-replay.ts CE/hooks/use-remote-canvas.ts`, `git commit -m "feat(canvas-engine): replay and remote canvas hooks" -- <those two paths>`
  - _Requirements: 8.5, 8.6, 9.7, 9.9, 12.3_

- [ ] 3. DrawingCanvas, ToolDock and their stories
  - Files: create `CE/components/drawing-canvas.tsx`, `CE/components/tool-dock.tsx`, `CE/components/drawing-canvas.stories.tsx`, `CE/components/tool-dock.stories.tsx`
  - Consumes: `useDrawingCanvas` and `DrawingController` (task 1), `PALETTE`, `PEN_SIZES`, `fitScale`; tokens and `src/shared/components/ui/` primitives for the dock chrome
  - Produces: `DrawingCanvas(props: { controller: DrawingController; className?: string }): JSX.Element`; `ToolDock(props: { controller: DrawingController; orientation?: "row" | "column" }): JSX.Element` (swatches, pen, eraser, thin, thick, undo, clear)
  - Verification: no unit test (no DOM project). The gate is `make stories-build` (exit 0); then walk each story by hand in `make stories`.
  - Step 1: write the stories first. `DrawingCanvas`: a default story with `useDrawingCanvas()`; walk through draw with a mouse; draw with touch emulation; release the pointer outside the canvas and see the stroke end; put a second finger down and see it ignored; draw 200 dots to reach the stroke limit and see `limit` shown, then undo. `ToolDock`: all controls reachable by Tab with a visible ring; undo and clear disabled on an empty drawing; selected tool, size and swatch show `aria-pressed`; both orientations; a `disabled` controller story.
  - Step 2: implement `DrawingCanvas` as a `<canvas {...controller.canvasProps}>` with the Global Constraints attributes and a container that measures its width and height (`ResizeObserver`) to pass to `fitScale` (R1.1).
  - Step 3: implement `ToolDock`: swatch group of 15 pens, pen and eraser toggles, thin and thick toggles (labels from `PEN_SIZES`), undo and clear buttons disabled via `controller.canUndo` (R3.6). Every control meets the Global Constraints (R11.3 to R11.5, R11.7). Show the `controller.limit` message in text, for example "Drawing is full: undo or clear" (R5.7).
  - Step 4: run `make typecheck`, `make lint` and `make anti-slop`; expected exit 0 each
  - Step 5: `git add` the four files, `git commit -m "feat(canvas-engine): drawing canvas and tool dock" -- <the four paths>`
  - _Requirements: 1.1, 2.3, 3.1, 3.6, 5.7, 11.3, 11.4, 11.5, 11.6, 11.7_

- [ ] 4. StaticCanvas, ReplayCanvas and their stories
  - Files: create `CE/components/static-canvas.tsx`, `CE/components/replay-canvas.tsx`, `CE/components/static-canvas.stories.tsx`, `CE/components/replay-canvas.stories.tsx`
  - Consumes: `useReplay` (task 2), `rasterizeStrokes`, `indexBufferToRgba`, `fitScale`, `makeFakeDrawing` (backend task 12), `Stroke`
  - Produces: `StaticCanvas(props: { strokes: readonly Stroke[]; className?: string }): JSX.Element`; `ReplayCanvas(props: { strokes: readonly Stroke[]; playing?: boolean; onDone?: () => void; className?: string }): JSX.Element`
  - Verification: no unit test; stories are the check.
  - Step 1: write the stories first, fed by `makeFakeDrawing(1)`: `StaticCanvas` with a drawing and with an empty list (blank paper); `ReplayCanvas` playing in 2 to 3 s, with a replay button; an empty-drawing story that finishes at once; a story with the browser's reduced-motion emulation on, where the final frame shows at once and the replay button plays it; a `StaticCanvas` story fed by `useRemoteCanvas().apply` calling in a `CanvasOp` sequence built with `createOpBatcher` and `DrawingRecorder`.
  - Step 2: implement both components with the Global Constraints canvas attributes. Both take the same `readonly Stroke[]` type, so any stored or room list can be shown (R12.3). `ReplayCanvas` paints `frame` from `useReplay` by `rasterizeStrokes` and `indexBufferToRgba`; its last frame is the final drawing (R8.4).
  - Step 3: run `make typecheck`, `make lint` and `make anti-slop`; expected exit 0 each
  - Step 4: `git add` the four files, `git commit -m "feat(canvas-engine): static and replay canvases" -- <the four paths>`
  - _Requirements: 8.1, 8.4, 8.5, 8.6, 11.6, 12.3_

- [ ] 5. UI exports in the barrel
  - Files: modify `CE/index.ts` (only below the `// UI exports` comment); create `CE/index.ui.test.ts`
  - Consumes: hooks (tasks 1, 2), components (tasks 3, 4)
  - Produces: below `// UI exports`: `useDrawingCanvas`, `useRemoteCanvas`, `useReplay`, `useShortcuts`, `DrawingCanvas`, `ToolDock`, `StaticCanvas`, `ReplayCanvas` and `export type { DrawingController }`
  - Step 1: write the failing test `CE/index.ui.test.ts` (a Node test of export names, not a component test):

    ```ts
    it("exports the UI names of the design's Frontend contract", async () => {
      const api = await import("./index");
      for (const name of ["useDrawingCanvas", "useRemoteCanvas", "useReplay", "useShortcuts", "DrawingCanvas", "ToolDock", "StaticCanvas", "ReplayCanvas"]) expect(api).toHaveProperty(name);
    });
    ```

  - Step 2: run `bun run test:unit src/features/canvas-engine/index.ui.test.ts`; expected FAIL with "expected ... to have property useDrawingCanvas"
  - Step 3: add the export lines under `// UI exports`; do not touch the lines above it.
  - Step 4: run `bun run test:unit src/features/canvas-engine/index.ui.test.ts src/features/canvas-engine/index.test.ts`; expected PASS (the backend barrel test still passes)
  - Step 5: `git add CE/index.ui.test.ts`, `git commit -m "feat(canvas-engine): export UI from the barrel" -- CE/index.ts CE/index.ui.test.ts`
  - _Requirements: 12.1_

- [ ] 6. Final gates (frontend files)
  - Files: none (fix only what a gate reports, inside this plan's files)
  - Step 1: run `make test-unit`; expected all tests PASS, including the backend's
  - Step 2: run `make typecheck`, `make lint`, `make anti-slop`, `make policy`; expected exit 0 each
  - Step 3: run `make stories-build`; expected exit 0 with the stories of tasks 3 and 4 listed (this is the gate). Then, by hand and not as a pass/fail step, open `make stories` (a dev server that does not exit) and check that every story renders with no console error and the Review Focus walk-throughs in tasks 3 and 4 hold
  - Step 4: run `make knip`; expected no unused files in `CE/hooks/` and `CE/components/`
  - Step 5: confirm `grep -rn "console\." src/features/canvas-engine` prints nothing and `git status --short` shows only canvas-engine paths from this plan.
  - Step 6: if a gate forced a change, `git commit -m "fix(canvas-engine): satisfy frontend gates" -- <exact changed paths>`; otherwise no commit.
  - _Requirements: 12.3_
