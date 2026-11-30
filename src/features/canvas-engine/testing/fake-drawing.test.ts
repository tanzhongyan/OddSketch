import { validateDrawing } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { REPLAY } from "../constants";
import { replayDurationMs } from "../replay";
import { makeFakeDrawing } from "./fake-drawing";

describe("makeFakeDrawing", () => {
  it("gives the same drawing for the same seed and different drawings for different seeds", () => {
    expect(makeFakeDrawing(7)).toEqual(makeFakeDrawing(7));
    expect(makeFakeDrawing(1)).not.toEqual(makeFakeDrawing(2));
  });

  it("produces valid drawings with 3 to 6 strokes and at least two colours for seeds 0 to 50", () => {
    for (let seed = 0; seed <= 50; seed++) {
      const d = makeFakeDrawing(seed);
      expect(validateDrawing(d).success).toBe(true);
      expect(d.length).toBeGreaterThanOrEqual(3);
      expect(d.length).toBeLessThanOrEqual(6);
      expect(new Set(d.map((s) => s.color)).size).toBeGreaterThanOrEqual(2);
    }
  });

  it("has a replay duration within the replay bounds for every seed", () => {
    for (let seed = 0; seed <= 50; seed++) {
      const ms = replayDurationMs(makeFakeDrawing(seed));
      expect(ms).toBeGreaterThanOrEqual(REPLAY.minMs);
      expect(ms).toBeLessThanOrEqual(REPLAY.maxMs);
    }
  });
});
