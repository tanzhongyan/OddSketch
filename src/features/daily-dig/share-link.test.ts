import { describe, expect, it } from "vitest";
import { MAX_TOTAL_METRES } from "./layers";
import { dailyShareUrl, parseSharedDepth } from "./share-link";

describe("dailyShareUrl", () => {
  it("carries the total depth in whole metres", () => {
    expect(dailyShareUrl(187)).toBe("/daily?depth=187");
  });

  it("clamps to zero and the deepest possible run", () => {
    expect(dailyShareUrl(-3)).toBe("/daily?depth=0");
    expect(dailyShareUrl(MAX_TOTAL_METRES + 50)).toBe(`/daily?depth=${MAX_TOTAL_METRES}`);
  });
});

describe("parseSharedDepth", () => {
  it("reads the depth and names its layer", () => {
    expect(parseSharedDepth("187")).toEqual({
      metres: 187,
      layerName: "Clay Cellar",
      layerIndex: 4,
    });
    expect(parseSharedDepth("0")).toMatchObject({ layerName: "Sunny Lawn", layerIndex: 0 });
  });

  it("clamps a depth past the deepest run to the core", () => {
    expect(parseSharedDepth("9999")).toEqual({
      metres: MAX_TOTAL_METRES,
      layerName: "Candy Core",
      layerIndex: 8,
    });
  });

  it.each([undefined, "", "abc", "-5", "1.5", "1e3", "12345", " 12", ["12", "40"], 12])(
    "rejects %j",
    (raw) => {
      expect(parseSharedDepth(raw)).toBeNull();
    },
  );
});
