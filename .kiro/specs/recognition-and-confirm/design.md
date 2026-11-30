# Design: recognition-and-confirm

Requirements: `.kiro/specs/recognition-and-confirm/requirements.md`. Numbers like R2.3 point at its criteria. This design covers the browser half (Recognizer, throttle, live guess, Submit_Button wiring). Prompt data, tiers and the server-side Outcome belong to the daily-dig and ghost-rooms backend plans and are only referenced.

## Approaches considered

| Approach                                                                                                                      | Trade-off                                                                                                                                                                 | Verdict  |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| A. `@tensorflow/tfjs` umbrella package on the main thread                                                                     | One import, but about 1.5 MB of script on the page that draws, and every inference run competes with pointer events (breaks R2.1).                                        | Rejected |
| B. Worker running `tfjs-core`, `tfjs-layers` and the CPU and WebGL backends, loaded behind a dynamic import inside the worker | Model code never reaches the initial bundle (R1.8). Canvas stays smooth (R2.1). The worker is a separate chunk that Next and Storybook both bundle from `new URL(...)`.   | Chosen   |
| C. ONNX Runtime Web with a converted model                                                                                    | Needs a model conversion step and a WASM asset, and the DoodleNet TF.js export already exists. Kept as the fallback of R1.6 if spike S1 fails the 50 ms or 80% pass bars. | Fallback |

Choice: B. DoodleNet from `ml5js/ml5-data-and-models` (MIT, 2.2 MB, 28x28x1 input, 345 classes) is vendored under `public/models/doodlenet/` with its notice (TRACKER T1). Spike S1 still decides whether the team keeps it (R1.4); swapping it changes `constants.ts` and the worker only.

## Module layout

All under `src/features/doodle-recognition/` (`DR/`). The slice is created by hand: `make new-feature` adds a router, a page and a `root.ts` edit that this feature does not have.

| File                                  | Responsibility                                                                                                           | React/DOM? |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------- |
| `constants.ts`                        | `MODEL_URL`, `MODEL_INPUT_SIZE` (28), `TOP_GUESS_COUNT` (3), `POLL_MS`                                                   | no         |
| `types.ts`                            | `Guess`, `Recognizer`, `RecognizerStatus`                                                                                | no         |
| `preprocess.ts`                       | `preprocessDoodle(pixels)`: bounding box, square pad, white on black, 28x28 `Float32Array`, or `null` for a blank canvas | no         |
| `top-guesses.ts`                      | `topGuesses(probabilities, labels, k)`: the k best labels, best first                                                    | no         |
| `model-labels.ts`                     | `MODEL_LABELS`: the 345 DoodleNet class names in model order                                                             | no         |
| `inference-throttle.ts`               | `createInferenceThrottle(intervalMs)`: decides when a run may start (R2.2 to R2.4, R2.11)                                | no         |
| `recognition-loop.ts`                 | `createRecognitionLoop(...)`: ticks, asks the throttle, runs the Recognizer, drops stale results (R2.5 to R2.10)         | no         |
| `worker/protocol.ts`                  | Message types between the page and the worker                                                                            | no         |
| `worker/recognizer.worker.ts`         | Dynamic-imports TF.js, loads the model once, answers `predict` messages                                                  | worker     |
| `recognizer.ts`                       | `createWorkerRecognizer()`, `recognizeDoodle`, `preloadRecognizer`: lazy worker, request ids, preprocessing on the page  | DOM        |
| `testing/fake-recognizer.ts`          | `createFakeRecognizer(script)`: same interface, scripted answers, no worker                                              | no         |
| `recognizer-context.tsx`              | `RecognizerProvider`, `useRecognizerPort`: lets Storybook and tests inject the fake                                      | yes        |
| `hooks/use-recognizer.ts`             | `useRecognizer(source, options)`: starts the loop, exposes `guess`, `status`                                             | yes        |
| `components/recognition-controls.tsx` | `GuessBubble`, `SubmitButton` and the loading state, from plain props                                                    | yes        |
| `index.ts`                            | Public barrel, with a `// UI exports` comment below the pure exports                                                     | mixed      |

Each pure file has its test next to it. The unit project has no DOM, so hooks are thin wiring over `recognition-loop.ts`, which takes its timers and clock as arguments and is tested with fake timers.

## Pipeline

1. The loop reads `source.version()` and `source.isEmpty()` every `POLL_MS` (50 ms) while enabled. Polling costs one number compare; the throttle, not the poll, sets the run rate.
2. `createInferenceThrottle` allows a run only when no run is pending, the version differs from the last run's version, and at least `INFERENCE_INTERVAL_MS` passed since the last start. The first run after an empty canvas starts at once.
3. The loop calls `recognizer.recognizeDoodle(source.pixels())`. `recognizer.ts` calls `preprocessDoodle` on the page (about 0.3 ms), then posts the 784 floats to the worker and transfers the buffer.
4. The worker lazy-loads the model, runs `predict`, and sends back the top 3. The page ignores a result whose generation number is old (clear, stop, or a new loop).
5. The hook exposes `guess` (the first of the three) and `status`. Only the top guess is rendered (R2.5), with no threshold (R2.6). `submitState` in `src/shared/components/crayon/submit-state.ts` applies `CONFIRM_CONFIDENCE_MIN` to the button.

## Preprocessing

Input is the 320x240 RGBA canvas image. Ink is any pixel that differs from the paper colour (`PALETTE[0]`), so every palette colour, including dark ones, counts as ink and the eraser (paper) does not.

1. Find the bounding box of ink. No ink: return `null` and the Recognizer returns no guess (R2.7).
2. Take the larger side of the box, add a margin of 10% of it (at least 1 px) on each side, and centre the box in that square.
3. Downsample the square to 28x28 by area averaging: each output cell is the share of its source pixels that are ink, in 0 to 1. Source pixels outside the canvas count as paper.
4. Scale the strongest cell to 1 and take the square root of every cell. A pixel stroke covers only a share of a cell, and without the lift the model reads lines as "rain" or "stitches". With it, drawn squares, triangles, lines, circles and houses all rank first or near first (checked against the vendored model in `model.test.ts`). Output is white on black: `0` is background, `1` is ink, row-major, one channel.

The result depends only on the shape of the ink, so a translated doodle gives the same 784 floats (R1.7, R2.12) as long as the box shifts by a whole number of source pixels. The display size never enters (R7.7).

## Frontend contract

```ts
type Guess = { label: string; confidence: number };
type RecognizerStatus = "idle" | "loading" | "ready" | "error";

interface Recognizer {
  recognizeDoodle(pixels: ImageData): Promise<Guess[]>; // top 3, best first; [] on a blank image
  preloadRecognizer(): Promise<void>;
}

function useRecognizer(
  source: RecognitionSource, // { version(): number; isEmpty(): boolean; pixels(): ImageData }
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

`useDrawingCanvas` (canvas-engine) supplies the source through `controller.recognitionSource`: a stable object whose `version()` counts every change to the stroke list including each added point, and whose `pixels()` converts the live index buffer to `ImageData`. Daily and room screens pass `enabled: false` after a Submit so no further run starts (R2.9, R5.5).

The model URL is the constant `MODEL_URL` (`/models/doodlenet/model.json`, served by Next from `public/` with long-lived caching, R1.8). Stories and tests wrap the tree in `RecognizerProvider` with `createFakeRecognizer`, so no story loads TF.js.

## Accessibility

- The visible bubble is not a live region. A visually hidden `role="status"` region announces "Ghost says: <label>" when a guess first appears, then at most once every 4 seconds and only when the label changed. It is cleared when the guess clears.
- `SubmitButton` renders one button for all states and uses `aria-disabled` plus a blocked click, not `disabled`, so keyboard focus stays on it when "Bury it: pizza" becomes "Keep drawing".

## Correctness properties

Each becomes a property-based test (`.kiro/steering/testing.md`).

- **P1 (T10: preprocessing is position-invariant).** For any doodle and any whole-pixel translation that keeps it on the canvas, `preprocessDoodle` returns the same array. Validates R1.7, R2.12, R7.7.
- **P2 (T10: inference runs bounded by the throttle).** For any sequence of ticks and version changes over a duration d, the number of runs started is at most `ceil(d / INFERENCE_INTERVAL_MS) + 1`, and no two runs overlap. Validates R2.2, R2.4, R2.11.
- **P3 (no wasted runs).** For any tick sequence, a run starts only when the version changed since the last start and the canvas is not empty. Validates R2.3, R2.7, R2.10.
- **P4 (stale results are dropped).** For any run that resolves after a clear or a stop, the displayed guess stays `null`. Validates R2.8, R2.9.
- **P5 (top guesses are ordered).** For any probability vector, `topGuesses` returns at most k entries, sorted by confidence descending, each confidence from the input. Validates R1.2.
- **P6 (submit button states are total).** Existing `submitState` tests cover R5.1 to R5.3.

Examples (not properties): a blank canvas gives `null`; a single dot gives a centred blob; the labels list has 345 unique entries.

## Testing

- Unit project (Node): preprocessing, top guesses, throttle, loop (fake timers), fake recognizer.
- Markup tests (`renderToStaticMarkup`) for the announcer and controls, as the crayon tests do.
- Hooks and the worker are checked in Storybook with the fake recognizer, and the real worker by a manual run noted in the pull request (spike S1 owns accuracy and latency numbers).
- New dependencies, all MIT or Apache-2.0: `@tensorflow/tfjs-core`, `@tensorflow/tfjs-layers`, `@tensorflow/tfjs-backend-cpu`, `@tensorflow/tfjs-backend-webgl`. Trigger: an in-browser classifier is a product requirement (S7) and no browser API runs a Keras model. The split packages avoid the umbrella's converter and data modules.
