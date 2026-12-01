import { createInferenceThrottle } from "./inference-throttle";
import type { Guess, RecognitionSource, Recognizer } from "./types";

export interface RecognitionLoopOptions {
  source: RecognitionSource;
  recognizer: Recognizer;
  intervalMs: number;
  pollMs: number;
  /** Shows the new top guess, or null to clear it. */
  onGuess: (guess: Guess | null) => void;
  onError?: (error: unknown) => void;
  now?: () => number;
  setTimer?: (tick: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

export interface RecognitionLoop {
  start(): void;
  /** Stops polling and drops any result still in flight (R2.9). */
  stop(): void;
}

/**
 * Watches a drawing and keeps the top guess current without ever running more often than the
 * throttle allows. No React: the hook only starts and stops it.
 */
export function createRecognitionLoop(options: RecognitionLoopOptions): RecognitionLoop {
  const { source, recognizer, intervalMs, pollMs, onGuess, onError } = options;
  const now = options.now ?? (() => performance.now());
  const setTimer = options.setTimer ?? ((tick, ms) => setInterval(tick, ms));
  const clearTimer =
    options.clearTimer ?? ((handle) => clearInterval(handle as ReturnType<typeof setInterval>));
  const throttle = createInferenceThrottle(intervalMs);

  let timer: unknown = null;
  // Bumped whenever a result in flight stops being wanted: clear, undo to blank, stop.
  let generation = 0;
  let showing = false;

  const run = async (wanted: number): Promise<void> => {
    try {
      const guesses = await recognizer.recognizeDoodle(source.strokes());
      throttle.finish();
      if (wanted !== generation) return;
      showing = guesses.length > 0;
      onGuess(guesses[0] ?? null);
    } catch (error) {
      throttle.finish();
      if (wanted === generation) onError?.(error);
    }
  };

  const tick = (): void => {
    if (source.isEmpty()) {
      if (showing) {
        showing = false;
        onGuess(null);
      }
      generation++;
      return;
    }
    if (!throttle.tryStart(source.version(), now())) return;
    void run(generation);
  };

  return {
    start() {
      if (timer !== null) return;
      timer = setTimer(tick, pollMs);
      tick();
    },
    stop() {
      if (timer !== null) clearTimer(timer);
      timer = null;
      generation++;
    },
  };
}
