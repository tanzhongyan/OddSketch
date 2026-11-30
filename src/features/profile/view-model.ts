import type { DailyHistory, Profile } from "~/features/shop";

export interface ProfileStats {
  daysPlayed: number;
  bestDepth: number;
  wins: number;
  matches: number;
}

/** The four stat tiles: days with at least one round, the deepest day, room wins and matches. */
export function statsOf(
  history: DailyHistory,
  profile: Pick<Profile, "wins" | "matches">,
): ProfileStats {
  const played = history.filter((day) => day.roundsPlayed > 0);
  return {
    daysPlayed: played.length,
    bestDepth: played.reduce((best, day) => Math.max(best, day.totalMetres), 0),
    wins: profile.wins,
    matches: profile.matches,
  };
}

/** The newest day first, as the history list shows it. */
export function newestFirst(history: DailyHistory): DailyHistory {
  return [...history].sort((a, b) => b.date.localeCompare(a.date));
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
