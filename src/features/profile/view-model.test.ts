import { describe, expect, it } from "vitest";
import { layerLabel, shortDate, statsOf, weekOf } from "./view-model";

const history = [
  { date: "2026-11-18", totalMetres: 180, layer: "clay-cellar", roundsPlayed: 7, assisted: false },
  { date: "2026-11-20", totalMetres: 96, layer: "wormy-soil", roundsPlayed: 5, assisted: false },
  { date: "2026-11-19", totalMetres: 0, layer: "sunny-lawn", roundsPlayed: 0, assisted: false },
] as const;

describe("profile view model", () => {
  it("adds up the depth, finds the best day and keeps the wins", () => {
    expect(statsOf([...history], { wins: 3 })).toEqual({
      totalDepth: 276,
      bestDepth: 180,
      wins: 3,
    });
  });
  it("gives zeros for no history", () => {
    expect(statsOf([], { wins: 0 })).toEqual({ totalDepth: 0, bestDepth: 0, wins: 0 });
  });
  it("lists played days oldest first, scaled to the deepest, coloured by layer", () => {
    const input = [...history];
    expect(weekOf(input)).toEqual([
      {
        date: "2026-11-18",
        day: "Wed",
        metres: 180,
        layer: "clay-cellar",
        stratum: 5,
        heightPercent: 100,
      },
      {
        date: "2026-11-20",
        day: "Fri",
        metres: 96,
        layer: "wormy-soil",
        stratum: 2,
        heightPercent: 53,
      },
    ]);
    expect(input[0]?.date).toBe("2026-11-18");
  });
  it("keeps only the latest seven played days", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      date: `2026-11-${String(i + 10).padStart(2, "0")}`,
      totalMetres: 10 + i,
      layer: "sunny-lawn" as const,
      roundsPlayed: 7,
      assisted: false,
    }));
    const week = weekOf(many);
    expect(week).toHaveLength(7);
    expect(week[0]?.date).toBe("2026-11-13");
    expect(week[6]?.date).toBe("2026-11-19");
  });
  it("formats layers and dates", () => {
    expect(layerLabel("clay-cellar")).toBe("Clay Cellar");
    expect(shortDate("2026-11-20")).toBe("20 Nov");
  });
});
