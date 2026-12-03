import { guessText } from "~/shared/components/crayon/submit-state";

export interface HintRow {
  label: string;
  text: string;
  current: boolean;
  used: boolean;
}

/**
 * The "Things that count" rows: every class of the round as words, A to Z, the guess marked.
 * `used` labels (rooms: the tombstones) stay listed and are marked as used.
 */
export function thingsThatCount(
  classes: readonly string[],
  guessLabel: string | null,
  used: readonly string[] = [],
): HintRow[] {
  return classes
    .map((label) => ({
      label,
      text: guessText(label),
      current: label === guessLabel,
      used: used.includes(label),
    }))
    .sort((a, b) => a.text.localeCompare(b.text, "en") || (a.label < b.label ? -1 : 1));
}
