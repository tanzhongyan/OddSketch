/** The model's top-1 guess for the current drawing. */
export interface Guess {
  label: string;
  confidence: number;
}

export type SubmitState = { kind: "empty" } | { kind: "pending" } | { kind: "ready"; guess: Guess };

/**
 * Decides what the submit button offers for the canvas and the current top guess. Any guess
 * on a drawn canvas can be submitted, whatever its confidence.
 */
export function submitState({
  canvasEmpty,
  guess,
}: {
  canvasEmpty: boolean;
  guess: Guess | null;
}): SubmitState {
  if (canvasEmpty) return { kind: "empty" };
  if (guess === null) return { kind: "pending" };
  return { kind: "ready", guess };
}

/** A class label as players read it: `hot_dog` shows as "hot dog". */
export function guessText(label: string): string {
  return label.replaceAll("_", " ");
}
