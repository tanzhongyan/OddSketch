import { describe, expect, it } from "vitest";
import { FOG, rarityToDepth, STRATA, stratumName } from "./rarity";

describe("rarity", () => {
  it.each([
    [1, 1, "lawn", 0],
    [700, 1000, "lawn", 4],
    [30, 100, "topsoil", 10],
    [225, 1000, "topsoil", 30],
    [15, 100, "grave-row", 50],
    [10, 100, "grave-row", 100],
    [5, 100, "catacombs", 150],
    [7, 200, "catacombs", 275],
    [2, 100, "fossil", 400],
    [5, 400, "fossil", 650],
    [1, 200, "core", 900],
    [1, 1000, "core", 980],
  ] as const)("rarityToDepth(%i, %i) is %s at %i m", (c, t, stratum, depth) => {
    expect(rarityToDepth(c, t)).toEqual({ stratum, depth });
  });

  it("a depth that rounds to a band's bottom keeps the exact R6.3 value and its own stratum", () => {
    expect(rarityToDepth(31, 100)).toEqual({ stratum: "lawn", depth: 10 });
    expect(rarityToDepth(151, 1000)).toEqual({ stratum: "topsoil", depth: 50 });
  });

  it.each([
    ["lawn", "Lawn"],
    ["topsoil", "Topsoil"],
    ["grave-row", "Grave row"],
    ["catacombs", "Catacombs"],
    ["fossil", "Fossil layer"],
    ["core", "Molten core"],
    ["fog", "Lost in the fog"],
  ] as const)("stratumName(%s) is %s", (id, expected) => {
    expect(stratumName(id)).toBe(expected);
  });

  it.each([
    [0, 1],
    [2, 1],
    [1.5, 3],
    [-1, 3],
  ])("rarityToDepth(%d, %d) throws", (c, t) => {
    expect(() => rarityToDepth(c, t)).toThrow(RangeError);
  });

  it("uses integer arithmetic: a share that is 30 in decimal lands on the boundary", () => {
    expect(rarityToDepth(3, 10).stratum).toBe("topsoil");
  });

  it("exports FOG and STRATA structure", () => {
    expect(FOG).toEqual({ stratum: "fog", depth: 0 });
    expect(STRATA).toHaveLength(6);
  });
});
