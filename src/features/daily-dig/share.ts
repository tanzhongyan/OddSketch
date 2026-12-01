import type { Tier } from "@repo/shared/contract";
import { LAYERS, layerOf } from "./layers";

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

export interface ShareCard {
  variant: "light" | "dark";
  title: string;
  date: string;
  rounds: readonly { tier: Tier | null; metres: number; depthMetres: number }[];
  totalMetres: number;
  layerName: string;
  reached: string;
  url: string;
  accountName?: string;
}

export function buildShareText(r: { dayNumber: number; rounds: readonly ShareRound[] }): string {
  const total = r.rounds.reduce((sum, round) => sum + round.metres, 0);
  const strip = r.rounds
    .map((round) => (round.tier === null ? FAIL_SQUARE : TIER_SQUARE[round.tier]))
    .join("");
  return `OddSketch Daily Dig #${r.dayNumber} · ${total} m · ${strip}`;
}

export function buildShareCard(r: {
  dayNumber: number;
  date: string;
  rounds: readonly ShareRound[];
  variant: "light" | "dark";
  url: string;
  accountName?: string;
}): ShareCard {
  let cumulative = 0;
  const rounds = r.rounds.map((round) => {
    cumulative += round.metres;
    return {
      tier: round.tier,
      metres: round.metres,
      depthMetres: cumulative,
    };
  });
  const totalMetres = cumulative;
  const layerId = layerOf(totalMetres);
  const layerName = LAYERS.find((layer) => layer.id === layerId)?.name ?? "Sunny Lawn";

  const card: ShareCard = {
    variant: r.variant,
    title: `OddSketch Daily Dig #${r.dayNumber}`,
    date: r.date,
    rounds,
    totalMetres,
    layerName,
    reached: `Reached ${layerName}`,
    url: r.url,
  };
  if (r.accountName !== undefined) {
    card.accountName = r.accountName;
  }
  return card;
}
