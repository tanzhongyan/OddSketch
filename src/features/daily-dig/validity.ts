/** Minimum confidence required for a guess to count as a valid daily answer. */
export const VALID_CONFIDENCE_MIN = 0.5;

/** True when the top-1 label is present in the day's class list and meets the confidence threshold. */
export function isValidAnswer(
  answer: { label: string | null; confidence: number },
  classes: readonly string[],
): boolean {
  return (
    answer.label !== null &&
    answer.confidence >= VALID_CONFIDENCE_MIN &&
    classes.includes(answer.label)
  );
}

/** Extracts the top-1 answer from recognizer guesses, or returns an empty answer. */
export function answerFromGuesses(
  guesses: readonly { label: string; confidence: number }[] | null | undefined,
): { label: string | null; confidence: number } {
  const first = guesses?.[0];
  return first
    ? { label: first.label, confidence: first.confidence }
    : { label: null, confidence: 0 };
}
