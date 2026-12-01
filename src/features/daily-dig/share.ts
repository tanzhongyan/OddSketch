import type { Tier } from "@repo/shared/contract";

export type ShareRound = { tier: Tier | null; metres: number };

export const TIER_SQUARE: Readonly<Record<Tier, string>> = {
  1: "🟫",
  2: "⬜",
  3: "🟨",
  4: "🟦",
  5: "🟧",
  6: "🟪",
};

export const FAIL_SQUARE = "⬛";

export function buildShareText(r: { dayNumber: number; rounds: readonly ShareRound[] }): string {
  const total = r.rounds.reduce((sum, round) => sum + round.metres, 0);
  const strip = r.rounds
    .map((round) => (round.tier === null ? FAIL_SQUARE : TIER_SQUARE[round.tier]))
    .join("");
  return `OddSketch Daily Dig #${r.dayNumber} · ${total} m · ${strip}`;
}
