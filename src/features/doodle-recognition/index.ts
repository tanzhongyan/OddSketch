// Pure exports: safe for server code and the worker.

export {
  type BenchmarkSample,
  type BenchmarkSummary,
  type BenchmarkVerdict,
  type InputKind,
  judgeBenchmark,
  percentile,
  S1_BARS,
  summarizeBenchmark,
} from "./benchmark";
export {
  RecognitionControls,
  type RecognitionControlsProps,
} from "./components/recognition-controls";

// UI exports
export { S1Benchmark } from "./components/s1-benchmark";
export { INFERENCE_INTERVAL_MS, MODEL_INPUT_SIZE, MODEL_URL, TOP_GUESS_COUNT } from "./constants";
export { type UseRecognizerOptions, useRecognizer } from "./hooks/use-recognizer";
export { MODEL_LABELS } from "./model-labels";
export {
  createWorkerRecognizer,
  preloadRecognizer,
  recognizeDoodle,
  type WorkerRecognizer,
} from "./recognizer";
export { RecognizerProvider, useRecognizerPort } from "./recognizer-context";
export {
  createFakeRecognizer,
  type FakeRecognizer,
  type FakeRecognizerOptions,
} from "./testing/fake-recognizer";
export { topGuesses } from "./top-guesses";
export type { Guess, RecognitionSource, Recognizer, RecognizerStatus } from "./types";
