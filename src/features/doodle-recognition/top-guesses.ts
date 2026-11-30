import type { Guess } from "./types";

/** The `k` most likely labels, best first. Ties keep model order. */
export function topGuesses(
  probabilities: ArrayLike<number>,
  labels: readonly string[],
  k: number,
): Guess[] {
  const ranked: Guess[] = [];
  const count = Math.min(probabilities.length, labels.length);
  for (let i = 0; i < count; i++) {
    const confidence = probabilities[i] ?? 0;
    const label = labels[i] as string;
    let at = ranked.length;
    while (at > 0 && (ranked[at - 1] as Guess).confidence < confidence) at--;
    if (at < k) {
      ranked.splice(at, 0, { label, confidence });
      if (ranked.length > k) ranked.pop();
    }
  }
  return ranked;
}
