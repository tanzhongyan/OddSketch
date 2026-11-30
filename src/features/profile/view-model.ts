import { LAYER_IDS } from "@repo/shared/contract";
import type { DailyHistory, Profile } from "~/features/shop";

export interface ProfileStats {
  totalDepth: number;
  bestDepth: number;
  wins: number;
}

/** The stat tiles: total and best depth over the history, and room wins. */
export function statsOf(history: DailyHistory, profile: Pick<Profile, "wins">): ProfileStats {
  const played = history.filter((day) => day.roundsPlayed > 0);
  return {
    totalDepth: played.reduce((sum, day) => sum + day.totalMetres, 0),
    bestDepth: played.reduce((best, day) => Math.max(best, day.totalMetres), 0),
    wins: profile.wins,
  };
}

export interface WeekBar {
  date: string;
  /** `Wed`, in UTC so server and browser agree. */
  day: string;
  metres: number;
  layer: string;
  /** 1 for the shallowest layer to 9 for the deepest; it picks the bar colour. */
  stratum: number;
  /** Bar height as a percent of the deepest day shown. */
  heightPercent: number;
}

/** The last seven played days, oldest first, scaled to the deepest of them. */
export function weekOf(history: DailyHistory): WeekBar[] {
  const days = [...history]
    .filter((day) => day.roundsPlayed > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 7)
    .reverse();
  const deepest = Math.max(1, ...days.map((day) => day.totalMetres));
  return days.map((day) => ({
    date: day.date,
    day: new Date(`${day.date}T00:00:00Z`).toLocaleDateString("en-GB", {
      weekday: "short",
      timeZone: "UTC",
    }),
    metres: day.totalMetres,
    layer: day.layer,
    stratum: LAYER_IDS.indexOf(day.layer) + 1,
    heightPercent: Math.round((day.totalMetres / deepest) * 100),
  }));
}

/** `clay-cellar` to `Clay Cellar`. */
export function layerLabel(layerId: string): string {
  return layerId
    .split("-")
    .map((word) => (word[0]?.toUpperCase() ?? "") + word.slice(1))
    .join(" ");
}

/** `2026-11-20` as `20 Nov`, in UTC so server and browser agree. */
export function shortDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function providerLabel(provider: Profile["provider"]): string {
  return provider === "google" ? "Google" : provider === "discord" ? "Discord" : "";
}
