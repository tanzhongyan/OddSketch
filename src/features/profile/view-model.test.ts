import { describe, expect, it } from "vitest";
import { layerLabel, newestFirst, shortDate, statsOf } from "./view-model";

const history = [
  { date: "2026-11-18", totalMetres: 180, layer: "clay-cellar", roundsPlayed: 7 },
  { date: "2026-11-20", totalMetres: 96, layer: "wormy-soil", roundsPlayed: 5 },
  { date: "2026-11-19", totalMetres: 0, layer: "sunny-lawn", roundsPlayed: 0 },
] as const;

describe("profile view model", () => {
  it("counts played days and finds the best depth", () => {
    expect(statsOf([...history], { wins: 3, matches: 9 })).toEqual({
      daysPlayed: 2,
      bestDepth: 180,
      wins: 3,
      matches: 9,
    });
  });
  it("gives zeros for no history", () => {
    expect(statsOf([], { wins: 0, matches: 0 })).toEqual({
      daysPlayed: 0,
      bestDepth: 0,
      wins: 0,
      matches: 0,
    });
  });
  it("sorts newest first without changing the input", () => {
    const input = [...history];
    expect(newestFirst(input).map((d) => d.date)).toEqual([
      "2026-11-20",
      "2026-11-19",
      "2026-11-18",
    ]);
    expect(input[0]?.date).toBe("2026-11-18");
  });
  it("formats layers and dates", () => {
    expect(layerLabel("clay-cellar")).toBe("Clay Cellar");
    expect(shortDate("2026-11-20")).toBe("20 Nov");
  });
});
