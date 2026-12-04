import { describe, expect, it } from "vitest";
import { fixtureStandings, standingAda, standingBix } from "../testing/room-fixtures";
import { buildResultCard } from "./result-card";

describe("buildResultCard", () => {
  it("holds the player's place, the field size and the top three, best first", () => {
    const card = buildResultCard({ standings: fixtureStandings }, standingBix.playerId);
    expect(card?.place).toBe(2);
    expect(card?.players).toBe(fixtureStandings.length);
    expect(card?.headline).toBe("I came #2");
    expect(card?.podium.map((p) => p.place)).toEqual([1, 2, 3]);
    expect(card?.podium.find((p) => p.self)?.handle).toBe("Bix");
  });

  it("says I won! for first place and clamps handles so a long name cannot break the picture", () => {
    const long = { ...standingAda, handle: `  ${"x".repeat(80)}  ` };
    const card = buildResultCard({ standings: [long] }, long.playerId);
    expect(card?.headline).toBe("I won!");
    expect(Array.from(card?.podium[0]?.handle ?? "")).toHaveLength(40);
  });

  it("is null for a viewer who is not in the standings", () => {
    expect(buildResultCard({ standings: fixtureStandings }, null)).toBeNull();
  });

  it("carries only places, handles, points and the site host", () => {
    const json = JSON.stringify(
      buildResultCard({ standings: fixtureStandings }, standingAda.playerId),
    );
    expect(json).not.toContain(standingBix.playerId);
    expect(json).not.toContain("answers");
  });
});
