import type { Difficulty, Mood, Pool } from "@repo/shared/contract";

export interface RawTheme {
  id: string;
  pool: Pool;
  mood: Mood;
  prompt: string;
  difficulty: Difficulty;
  use: "D" | "DG";
  classes: readonly string[];
}

export type RankedEntry = string | readonly string[];

/**
 * Builds the stage-b prompt asking a language model to rank a theme's classes from
 * "what most people would draw first" to "least likely", seeded with frequency priors.
 */
export function rankPrompt(
  theme: Pick<RawTheme, "id" | "prompt" | "classes">,
  frequency: Readonly<Record<string, number>>,
): string {
  const lines = theme.classes.map((label) => {
    const score = frequency[label];
    const prior = score === undefined ? "n/a" : score.toFixed(2);
    return `- ${label} (wordfreq Zipf: ${prior})`;
  });

  return [
    `Theme (${theme.id}): "${theme.prompt}"`,
    "Rank every class below from what most people would draw first (rank 1) to least likely (last rank).",
    "Return only the exact class labels, one per line, using every class exactly once.",
    "",
    ...lines,
  ].join("\n");
}

/**
 * Parses a language-model ranking response and validates that it is an exact permutation
 * of `theme.classes`. Throws on missing, extra, or repeated classes.
 */
export function parseRanking(theme: Pick<RawTheme, "id" | "classes">, text: string): string[] {
  const trimmed = text.trim();
  let rawItems: string[];

  if (trimmed.startsWith("[")) {
    const parsed: unknown = JSON.parse(trimmed);
    if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === "string")) {
      throw new Error(`Theme ${theme.id}: JSON ranking must be an array of class labels`);
    }
    rawItems = parsed.map((item) => item.trim()).filter(Boolean);
  } else {
    rawItems = trimmed
      .split(/\r?\n/)
      .map((line) =>
        line
          .trim()
          .replace(/^(?:\d+[.)]\s*|[-*•]\s*)/, "")
          .replace(/^`([^`]+)`$/, "$1")
          .trim(),
      )
      .filter(Boolean);
  }

  const expected = new Set(theme.classes);
  const seen = new Set<string>();

  for (const label of rawItems) {
    if (!expected.has(label)) {
      throw new Error(`Theme ${theme.id}: unexpected class "${label}" in ranking`);
    }
    if (seen.has(label)) {
      throw new Error(`Theme ${theme.id}: repeated class "${label}" in ranking`);
    }
    seen.add(label);
  }

  const missing = theme.classes.filter((label) => !seen.has(label));
  if (missing.length > 0) {
    throw new Error(`Theme ${theme.id}: missing class(es) in ranking: ${missing.join(", ")}`);
  }

  return rawItems;
}

/**
 * Flattens an LLM ranking (which may contain tie groups as sub-arrays) into a strict
 * permutation of `theme.classes`, breaking ties by higher frequency prior first, then
 * original catalogue order.
 */
export function resolveRanking(
  theme: Pick<RawTheme, "id" | "classes">,
  entries: readonly RankedEntry[],
  frequency: Readonly<Record<string, number>>,
): string[] {
  const catalogueIndex = new Map(theme.classes.map((label, idx) => [label, idx]));
  const flat: string[] = [];

  for (const entry of entries) {
    if (typeof entry === "string") {
      flat.push(entry);
    } else {
      const sortedGroup = [...entry].sort((a, b) => {
        const freqA = frequency[a] ?? -1;
        const freqB = frequency[b] ?? -1;
        if (freqA !== freqB) return freqB - freqA;
        return (catalogueIndex.get(a) ?? 0) - (catalogueIndex.get(b) ?? 0);
      });
      flat.push(...sortedGroup);
    }
  }

  return parseRanking(theme, JSON.stringify(flat));
}
