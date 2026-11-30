// Pure exports: safe for server code and the worker.

// UI exports
export {
  RecognitionControls,
  type RecognitionControlsProps,
} from "./components/recognition-controls";
export { INFERENCE_INTERVAL_MS, MODEL_INPUT_SIZE, TOP_GUESS_COUNT } from "./constants";
export { type UseRecognizerOptions, useRecognizer } from "./hooks/use-recognizer";
export { MODEL_LABELS } from "./model-labels";
export { preprocessDoodle } from "./preprocess";
export { createWorkerRecognizer, preloadRecognizer, recognizeDoodle } from "./recognizer";
export { RecognizerProvider, useRecognizerPort } from "./recognizer-context";
export {
  createFakeRecognizer,
  type FakeRecognizer,
  type FakeRecognizerOptions,
} from "./testing/fake-recognizer";
export { topGuesses } from "./top-guesses";
export type { Guess, RecognitionSource, Recognizer, RecognizerStatus } from "./types";
