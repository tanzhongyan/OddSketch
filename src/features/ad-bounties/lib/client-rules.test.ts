import { describe, expect, it } from "vitest";
import { appendSkipKey, castOutcome, formatPrizes, slotSizeForRank } from "./client-rules";

describe("client-rules", () => {
  it("appendSkipKey keeps the 20 newest keys", () => {
    let keys: readonly string[] = [];
    for (let i = 1; i <= 21; i++) {
      keys = appendSkipKey(keys, `k${i}`);
    }
    expect(keys).toHaveLength(20);
    expect(keys[0]).toBe("k2");
    expect(keys[19]).toBe("k21");
  });

  it("appendSkipKey moves a repeated key to the end without a duplicate", () => {
    const initial = ["k1", "k2", "k3"];
    const result = appendSkipKey(initial, "k2");
    expect(result).toEqual(["k1", "k3", "k2"]);
  });

  it("appendSkipKey does not mutate its input", () => {
    const initial = Object.freeze(["k1", "k2"]);
    const result = appendSkipKey(initial, "k3");
    expect(result).toEqual(["k1", "k2", "k3"]);
    expect(initial).toEqual(["k1", "k2"]);
  });

  it.each([
    [undefined, "next"],
    ["CONFLICT", "next"],
    ["BAD_REQUEST", "error"],
    ["FORBIDDEN", "error"],
  ] as const)("castOutcome(%s) is %s", (errorCode, expected) => {
    expect(castOutcome(errorCode)).toBe(expected);
  });

  it.each([
    [1, "2x2"],
    [2, "2x1"],
    [3, "2x1"],
    [4, "1x1"],
    [12, "1x1"],
  ] as const)("slotSizeForRank(%i) is %s", (rank, expected) => {
    expect(slotSizeForRank(rank)).toBe(expected);
  });

  it("formatPrizes lists entry points and cosmetic places in order", () => {
    const catalogue = [
      { id: "espresso-auger", name: "Espresso Auger" },
      { id: "spoke-pick", name: "Spoke Pick" },
    ];
    expect(
      formatPrizes(
        {
          entryPoints: 50,
          places: [
            { place: 3, cosmeticId: "espresso-auger", points: null },
            { place: 1, cosmeticId: "espresso-auger", points: 300 },
            { place: 2, cosmeticId: "spoke-pick", points: 150 },
          ],
        },
        catalogue,
      ),
    ).toEqual([
      "50 points for every approved drawing",
      "1st: Espresso Auger + 300 points",
      "2nd: Spoke Pick + 150 points",
      "3rd: Espresso Auger",
    ]);
  });

  it("formatPrizes omits entry points at zero and falls back to the cosmetic id when unknown", () => {
    expect(
      formatPrizes(
        {
          entryPoints: 0,
          places: [{ place: 1, cosmeticId: "mystery-hat", points: 1 }],
        },
        [],
      ),
    ).toEqual(["1st: mystery-hat + 1 point"]);
  });
});
