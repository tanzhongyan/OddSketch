# Design: recognition-and-confirm

Requirements: `.kiro/specs/recognition-and-confirm/requirements.md`. Numbers like R2.3 point at its criteria. This design covers the browser half: the Recognizer, the vector Model_Input, the throttle, the live guess, the Submit_Button wiring and the S1_Bench. Prompt data, tiers and the server-side Outcome belong to the daily-dig and ghost-rooms plans and are only referenced.

## Approaches considered

### Runtime

| Approach                                                                                                                      | Trade-off                                                                                                                                                                | Verdict  |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- |
| A. `@tensorflow/tfjs` umbrella package on the main thread                                                                     | One import, but about 1.5 MB of script on the page that draws, and every inference run competes with pointer events (breaks R3.1).                                       | Rejected |
| B. Worker running `tfjs-core`, `tfjs-layers` and the CPU and WebGL backends, loaded behind a dynamic import inside the worker | Model code never reaches the initial bundle (R1.7). The canvas stays smooth (R3.1). The worker is a separate chunk that Next and Storybook both bundle from `new URL()`. | Chosen   |
| C. ONNX Runtime Web with a converted model                                                                                    | Needs a conversion step and a WASM asset, and the DoodleNet TF.js export already exists. Kept as the fallback of R1.6 if spike S1 fails a pass bar.                      | Fallback |

DoodleNet from `ml5js/ml5-data-and-models` (MIT, 2.2 MB, 28×28×1 input, 345 classes) is vendored under `public/models/doodlenet/` with its notice (TRACKER T1). Spike S1 still decides whether the team keeps it (R1.4); a swap changes `constants.ts` and the worker only.

### Model input

| Approach                                                                                | Trade-off                                                                                                                                           | Verdict  |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| A. Crop the 320×240 pixel buffer to the ink, area-average to 28×28 and lift faint cells | A 2 to 5 px pen on a box of about 100 px leaves lines under one cell wide, grey and uneven. Thickness changes with the doodle's size on the canvas. | Rejected |
| B. Redraw the vector strokes the way Quick, Draw! rendered its training bitmaps         | Line width and margins match the training data at any doodle size and position. Pure maths over point lists, so it runs in the Node test project.   | Chosen   |

Why B matches the model. Quick, Draw! stored each doodle as strokes, aligned it to the top-left and scaled its longer side to 255, then simplified it with Ramer–Douglas–Peucker at epsilon 2. Its 28×28 bitmaps were rendered from those strokes with 16-unit round-cap lines, a 16-unit pad on each side, the doodle centred, then downsampled with anti-aliasing. DoodleNet was trained on those bitmaps, and the ml5 example feeds it 16 px black strokes on a 280 px canvas, which also gives lines about 1.5 cells wide. Our pixel buffer instead gives lines of 0.5 to 1.5 cells that depend on how big the player drew, so the model sees thin grey scratches. Redrawing the vectors at 256 with 16-unit lines gives the 1.5-cell lines the model learned from, whatever the canvas size, pen size or position. We skip the simplification step because at 28×28 it moves lines by under a fifth of a cell (open question RC1).

## Module layout

All under `src/features/doodle-recognition/` (`DR/`). The slice is hand-made: `make new-feature` adds a router, a page and a `root.ts` edit that this feature does not have.

| File                                  | Responsibility                                                                                                                                      | React/DOM? |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `constants.ts`                        | `MODEL_URL`, `MODEL_INPUT_SIZE` (28), `TOP_GUESS_COUNT` (3), `POLL_MS`, `QD_SIDE` (256), `QD_PADDING` (16), `QD_LINE_WIDTH` (16), `SUPERSAMPLE` (4) | no         |
| `types.ts`                            | `Guess`, `Recognizer`, `RecognizerStatus`, `RecognitionSource`                                                                                      | no         |
| `vector-input.ts`                     | `vectorInput(strokes)`: the 28×28 `Float32Array` of R2, or `null` with no ink                                                                       | no         |
| `top-guesses.ts`                      | `topGuesses(probabilities, labels, k)`: the k best labels, best first                                                                               | no         |
| `model-labels.ts`                     | `MODEL_LABELS`: the 345 DoodleNet class names in model order                                                                                        | no         |
| `inference-throttle.ts`               | `createInferenceThrottle(intervalMs)`: decides when a run may start (R3.2 to R3.4, R3.11, R3.12)                                                    | no         |
| `recognition-loop.ts`                 | `createRecognitionLoop(...)`: ticks, asks the throttle, runs the Recognizer, drops stale results (R3.5 to R3.10)                                    | no         |
| `worker/protocol.ts`                  | Message types between the page and the worker                                                                                                       | no         |
| `worker/recognizer.worker.ts`         | Dynamic-imports TF.js, loads the model once, answers `predict` messages                                                                             | worker     |
| `recognizer.ts`                       | `createWorkerRecognizer()`, `recognizeDoodle`, `preloadRecognizer`: lazy worker, request ids, `vectorInput` on the page                             | DOM        |
| `testing/fake-recognizer.ts`          | `createFakeRecognizer(script)`: same interface, scripted answers, no worker                                                                         | no         |
| `recognizer-context.tsx`              | `RecognizerProvider`, `useRecognizerPort`: lets Storybook and tests inject the fake                                                                 | yes        |
| `hooks/use-recognizer.ts`             | `useRecognizer(source, options)`: starts the loop, exposes `guess`, `status`                                                                        | yes        |
| `components/recognition-controls.tsx` | `GuessBubble`, `SubmitButton` and the loading state, from plain props                                                                               | yes        |
| `bench/raster-input.ts`               | `rasterInput(image)`: the pixel crop and area average, for the S1_Bench comparison only (R9.7)                                                      | no         |
| `bench/bench-set.ts`                  | `parseBenchSet(json)`, `serialiseBenchSet(entries)`: the `{label, strokes}[]` file (R9.3)                                                           | no         |
| `benchmark.ts`                        | `S1_BARS`, `summarizeBenchmark`, `judgeBenchmark`, now per input kind (R9.4, R9.5)                                                                  | no         |
| `components/s1-benchmark.tsx`         | The `/dev/s1` screen: record, import, export, run, compare (R9)                                                                                     | yes        |
| `index.ts`                            | Public barrel, with a `// UI exports` comment below the pure exports. It exports nothing from `bench/`                                              | mixed      |

`preprocess.ts` and its `normalise` lift are deleted; `bench/raster-input.ts` keeps the crop and area average without the lift, as a reference only. Each pure file has its test next to it. The unit project has no DOM, so hooks are thin wiring over `recognition-loop.ts`, which takes its timers and clock as arguments.

## Pipeline

1. The loop reads `source.version()` and `source.isEmpty()` every `POLL_MS` (50 ms) while enabled. Polling costs one number compare; the throttle, not the poll, sets the run rate.
2. `createInferenceThrottle` allows a run only when no run is pending, the version differs from the last run's version, and at least `INFERENCE_INTERVAL_MS` passed since the last start. The first run after an empty canvas starts at once (R3.12).
3. The loop calls `recognizer.recognizeDoodle(source.strokes())`. `recognizer.ts` calls `vectorInput` on the page (well under 1 ms for 200 strokes), then posts the 784 floats to the worker and transfers the buffer.
4. The worker lazy-loads the model, runs `predict`, and sends back the top 3. The page ignores a result whose generation number is old (clear, stop, or a new loop).
5. The hook exposes `guess` (the first of the three) and `status`. Only the top guess is rendered (R3.5), with no threshold (R3.6).

## Vector input

`vectorInput(strokes: readonly Stroke[]): Float32Array | null`, pure.

1. Ink_Strokes are strokes whose colour is not `PALETTE[0]`. No Ink_Stroke: return `null` (R2.7).
2. Take the bounding box of all Ink_Stroke points. Let `L = max(width, height)`. When `L` is 0, every point is one position: map it to the centre (R2.8). Otherwise scale by `QD_SIDE / L` and translate so the box is centred in a square of side `S = QD_SIDE + 2 × QD_PADDING + QD_LINE_WIDTH` (304 units). Only the box enters the transform, so a translated doodle maps to the same coordinates (R2.9).
3. Rasterise onto a `28 × SUPERSAMPLE` square grid (112 × 112 samples). Each stroke is a chain of capsules: a segment between two points with radius `QD_LINE_WIDTH / 2`, which gives round caps and joins. A one-point stroke is a disc. For each capsule, visit only the samples inside its padded bounding box and set a sample when its centre lies within the radius of the segment. Ink_Strokes set samples to 1 and Eraser_Strokes set them to 0, in drawing order (R2.3, R2.4). Colour, pen size and times never enter (R2.5, R2.11).
4. Average each 4 × 4 block into one cell, giving coverage from 0 to 1 (R2.6). No peak scaling and no square root: the training bitmaps were plain anti-aliased coverage.

At 28 / 304 cells per unit, a 16-unit line is about 1.47 cells wide, and the 256-unit doodle spans about 23.6 cells with about 2.2 cells of margin on each side, as in Quick, Draw!. Scaling the doodle on the canvas changes only rounding, because points are integers in the 320×240 space (R2.10).

## Frontend contract

```ts
type Guess = { label: string; confidence: number };
type RecognizerStatus = "idle" | "loading" | "ready" | "error";

interface Recognizer {
  recognizeDoodle(strokes: readonly Stroke[]): Promise<Guess[]>; // top 3, best first; [] with no ink
  preloadRecognizer(): Promise<void>;
}

interface RecognitionSource {
  version(): number; // increases on every stroke change, including each added point
  isEmpty(): boolean; // no Ink_Stroke points
  strokes(): readonly Stroke[];
}

function useRecognizer(
  source: RecognitionSource,
  options?: { enabled?: boolean; intervalMs?: number; recognizer?: Recognizer },
): { guess: Guess | null; status: RecognizerStatus };

function RecognitionControls(props: {
  guess: Guess | null;
  canvasEmpty: boolean;
  status: RecognizerStatus;
  verb: "Bury it" | "Pass it";
  offPrompt?: boolean;
  onSubmit: (guess: Guess) => void;
}): JSX.Element;
```

`useDrawingCanvas` (canvas-engine) supplies the source through `controller.recognitionSource`, whose `strokes()` returns the recorder's stroke list without copying pixels. Daily and room screens pass `enabled: false` after a Submit so no further run starts (R3.9, R6.5).

The model URL is `MODEL_URL` (`/models/doodlenet/model.json`, served from `public/` with long-lived caching, R1.7). Stories and tests wrap the tree in `RecognizerProvider` with `createFakeRecognizer`, so no story loads TF.js.

## Submit_Button states

`submitState({ canvasEmpty, guess })` in `src/shared/components/crayon/submit-state.ts`:

| Input                      | Kind      | Button                                            |
| -------------------------- | --------- | ------------------------------------------------- |
| `canvasEmpty`              | `empty`   | Disabled, "Draw something"                        |
| not empty, `guess` null    | `pending` | Disabled, "Bury it: …" or "Pass it: …"            |
| not empty, `guess` present | `ready`   | Enabled, "Bury it: <label>" or "Pass it: <label>" |

No state reads the confidence (R3.6, R6.4). `GuessBubble` always shows the label and confidence in one style. The contract package loses `CONFIRM_CONFIDENCE_MIN`, and every importer drops it: the crayon submit state and bubble, the ghost-rooms mock room, and their tests. The daily-dig validity check and the Room_DO accept a label on Class_List membership alone (R6.9, R7.3).

## S1_Bench

`/dev/s1` renders `S1Benchmark` and calls `notFound()` in production (R9.1).

- Record: the real `DrawingCanvas` and `ToolDock`, a searchable select over `MODEL_LABELS`, and "Add to set". The set lives in component state and `localStorage` under `oddsketch.s1.set` (R9.2).
- Import and export: one JSON file of `{label, strokes}` entries. `parseBenchSet` validates each entry with the contract `drawingSchema` and `MODEL_LABELS`, and reports the index of the first bad entry (R9.3).
- Run: for each entry, time `vectorInput` plus predict, and `rasterInput(strokesToImageData(strokes))` plus predict, through the same worker. `summarizeBenchmark` takes the samples per input kind; `judgeBenchmark` checks the vector kind against `S1_BARS` and the model size (R9.4, R9.5).
- Compare: selecting an entry shows the drawing, then the two 28×28 grids enlarged with nearest-neighbour scaling, each with its top 3 (R9.6).

## Accessibility

- The visible bubble is not a live region. A visually hidden `role="status"` region announces "Ghost says: <label>" when a guess first appears, then at most once every 4 seconds and only when the label changed. It is cleared when the guess clears.
- `SubmitButton` renders one button for all states and uses `aria-disabled` plus a blocked click, not `disabled`, so keyboard focus stays on it when "Bury it: …" becomes "Bury it: pizza".

## Correctness properties

Each is a property-based test (`.kiro/steering/testing.md`).

- **P1 (T10: the vector input is position-invariant).** For any drawing and any whole-unit translation that keeps it on the canvas, `vectorInput` returns the same array. Validates R2.9, R8.7.
- **P2 (scale tolerance).** For any drawing scaled by 0.5 to 2 about its box centre, the largest cell difference is at most `SCALE_TOLERANCE`. Validates R2.10.
- **P3 (colour and pen size are ignored).** For any drawing, recolouring Ink_Strokes or changing their pen size gives the same array. Validates R2.5, R2.11.
- **P4 (centred, bounded).** For any drawing with ink, every value lies in 0 to 1 and the ink box is centred within 0.5 cells. Validates R2.6, R2.12.
- **P5 (inference runs bounded by the throttle, T10).** For any sequence of ticks and version changes over a duration d, the number of runs started is at most `ceil(d / INFERENCE_INTERVAL_MS) + 1`, and no two runs overlap. Validates R3.2, R3.4, R3.11.
- **P6 (no wasted runs).** A run starts only when the version changed since the last start and the canvas is not empty. Validates R3.3, R3.7, R3.10.
- **P7 (stale results are dropped).** For any run that resolves after a clear or a stop, the displayed guess stays `null`. Validates R3.8, R3.9.
- **P8 (top guesses are ordered).** For any probability vector, `topGuesses` returns at most k entries, sorted by confidence descending. Validates R1.2.
- **P9 (submit states are total and ignore confidence).** For any `canvasEmpty` and any guess, `submitState` returns exactly the kind of the table above, and two guesses that differ only in confidence give the same kind. Validates R6.1 to R6.4.

Examples: no ink gives `null`; an eraser-only drawing gives `null`; a single dot gives a centred round blob; a horizontal line sums to 1 to 2 in the middle column (R2.13); an erased half of a line leaves only the other half; the labels list has 345 unique entries.

## Testing

- Unit project (Node): vector input, raster reference, bench set parsing, benchmark summary, top guesses, throttle, loop (fake timers), fake recognizer, submit state.
- Markup tests (`renderToStaticMarkup`) for the announcer and controls, as the crayon tests do.
- Hooks, the worker and `/dev/s1` are checked by hand: the real worker by a bench run noted in the pull request (spike S1 owns accuracy and latency numbers).
- Dependencies, all MIT or Apache-2.0: `@tensorflow/tfjs-core`, `@tensorflow/tfjs-layers`, `@tensorflow/tfjs-backend-cpu`, `@tensorflow/tfjs-backend-webgl`. The vector input adds none: the capsule raster is about 40 lines of TypeScript.
