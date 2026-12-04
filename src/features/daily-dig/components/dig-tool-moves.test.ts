import { describe, expect, it } from "vitest";
import type { MoveStyle } from "./dig-fx";
import { hitKeyframes, MOVES, STRIKE_FRAME } from "./dig-tool-moves";
import { DIG_BLOCK_MS, HIT_STOP_MS, SWING_MS } from "./motion";

const STYLES: MoveStyle[] = ["scoop", "pick", "drill", "hammer", "truck"];

// The strike frame: where the tool meets the dig face on each hit.
const EXPECTED_STRIKE: Record<MoveStyle, number> = {
  scoop: 1,
  pick: 1,
  drill: 1,
  hammer: 2,
  truck: 2,
};

describe("hitKeyframes", () => {
  it.each(STYLES)("uses the strike frame for %s", (style) => {
    expect(STRIKE_FRAME[style]).toBe(EXPECTED_STRIKE[style]);
  });

  it.each(STYLES)("holds the strike pose for the hit-stop, then carries on for %s", (style) => {
    const frames = hitKeyframes(style);
    const strike = MOVES[style][STRIKE_FRAME[style]];
    const hold = HIT_STOP_MS / (HIT_STOP_MS + SWING_MS);
    expect(frames[0]).toEqual({ ...strike, offset: 0 });
    expect(frames[1]).toEqual({ ...strike, offset: hold });
    expect(frames.length).toBe(MOVES[style].length - STRIKE_FRAME[style] + 1);
  });

  it("finishes the hit-stop plus swing inside one dig block", () => {
    expect(HIT_STOP_MS + SWING_MS).toBeLessThan(DIG_BLOCK_MS);
  });
});
