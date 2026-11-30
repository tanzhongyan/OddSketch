import { preprocessDoodle } from "../preprocess";
import type { Guess, Recognizer } from "../types";

export interface FakeRecognizerOptions {
  /** Delay before `preloadRecognizer` resolves, in milliseconds. */
  loadMs?: number;
  /** Delay before each `recognizeDoodle` answer. */
  latencyMs?: number;
  /** Rejects `preloadRecognizer`, to show the error state. */
  failLoad?: boolean;
}

export type FakeRecognizer = Recognizer & {
  /** How many times `recognizeDoodle` was called with a drawing. */
  readonly calls: number;
};

const wait = (ms: number): Promise<void> =>
  ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();

/**
 * A recognizer that needs no worker and no model. Each call with ink returns the next entry of
 * `script` (the last entry repeats); a blank canvas returns no guesses, as the real one does.
 */
export function createFakeRecognizer(
  script: readonly (readonly Guess[])[],
  options: FakeRecognizerOptions = {},
): FakeRecognizer {
  const { loadMs = 0, latencyMs = 0, failLoad = false } = options;
  let calls = 0;
  let loaded: Promise<void> | null = null;
  return {
    get calls() {
      return calls;
    },
    preloadRecognizer() {
      loaded ??= wait(loadMs).then(() => {
        if (failLoad) throw new Error("Fake recognizer failed to load");
      });
      return loaded;
    },
    async recognizeDoodle(pixels) {
      await wait(latencyMs);
      if (preprocessDoodle(pixels) === null) return [];
      const answer = script[Math.min(calls, script.length - 1)] ?? [];
      calls++;
      return answer.map((guess) => ({ ...guess }));
    },
  };
}
