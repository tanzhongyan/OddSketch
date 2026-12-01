/** How a round or turn ends: a counted submit, no submit in time, or any other submit. */
export type Outcome = "confirmed" | "timed_out" | "off_theme";

/** True exactly when the submitted label is in the theme's class list. */
export function isValidAnswer(label: string | null, classes: readonly string[]): boolean {
  return label !== null && classes.includes(label);
}

/** The Outcome of a submit: a null label timed out; otherwise class-list membership decides. */
export function outcomeOf(label: string | null, classes: readonly string[]): Outcome {
  if (label === null) return "timed_out";
  return isValidAnswer(label, classes) ? "confirmed" : "off_theme";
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
