import { guessText } from "~/shared/components/crayon/submit-state";

export interface HintRow {
  label: string;
  text: string;
  current: boolean;
}

/** The "Things that count" rows: every class of the round as words, A to Z, the guess marked. */
export function thingsThatCount(classes: readonly string[], guessLabel: string | null): HintRow[] {
  return classes
    .map((label) => ({ label, text: guessText(label), current: label === guessLabel }))
    .sort((a, b) => a.text.localeCompare(b.text, "en") || (a.label < b.label ? -1 : 1));
}
