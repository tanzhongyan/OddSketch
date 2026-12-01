import type { Tier } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import {
  CORE_METRES,
  LAYERS,
  layerById,
  layerOf,
  MAX_TOTAL_METRES,
  roundDepth,
  totalDepth,
} from "./layers";

describe("layers", () => {
  it.each([
    [0, "sunny-lawn"],
    [9, "sunny-lawn"],
    [10, "wormy-soil"],
    [39, "wormy-soil"],
    [40, "root-tangle"],
    [79, "root-tangle"],
    [80, "junk-drawer"],
    [129, "junk-drawer"],
    [130, "clay-cellar"],
    [189, "clay-cellar"],
    [190, "bone-attic"],
    [249, "bone-attic"],
    [250, "gem-pocket"],
    [309, "gem-pocket"],
    [310, "gold-vein"],
    [399, "gold-vein"],
    [400, "candy-core"],
    [490, "candy-core"],
  ])("layerOf(%i) is %s", (m, id) => {
    expect(layerOf(m)).toBe(id);
  });

  it("LAYERS has nine rows in order with the spec names", () => {
    expect(LAYERS.map((l) => l.name)).toEqual([
      "Sunny Lawn",
      "Wormy Soil",
      "Root Tangle",
      "Junk Drawer",
      "Clay Cellar",
      "Bone Attic",
      "Gem Pocket",
      "Gold Vein",
      "Candy Core",
    ]);
    expect(LAYERS.map((l) => l.fromMetres)).toEqual([0, 10, 40, 80, 130, 190, 250, 310, 400]);
    expect(CORE_METRES).toBe(400);
  });

  it("layerById finds the row of an id", () => {
    expect(layerById("bone-attic").name).toBe("Bone Attic");
  });

  it.each([
    [1, 4],
    [2, 8],
    [3, 15],
    [4, 28],
    [5, 45],
    [6, 70],
    [null, 0],
  ])("roundDepth(%s) is %i", (t, m) => {
    expect(roundDepth(t as Tier | null)).toBe(m);
  });

  it("seven Moonstones total 490 m, the maximum, and land in Candy Core", () => {
    expect(totalDepth(Array(7).fill(70))).toBe(MAX_TOTAL_METRES);
    expect(MAX_TOTAL_METRES).toBe(490);
    expect(layerOf(490)).toBe("candy-core");
  });

  it("seven fail rounds total 0 m in Sunny Lawn", () => {
    expect(layerOf(totalDepth(Array(7).fill(0)))).toBe("sunny-lawn");
  });

  it.each([-1, 1.5, Number.NaN])("layerOf(%d) throws", (m) => {
    expect(() => layerOf(m)).toThrow(RangeError);
  });

  it("totalDepth throws on 8 depths and on a negative depth", () => {
    expect(() => totalDepth(Array(8).fill(4))).toThrow(RangeError);
    expect(() => totalDepth([4, -1])).toThrow(RangeError);
  });
});
