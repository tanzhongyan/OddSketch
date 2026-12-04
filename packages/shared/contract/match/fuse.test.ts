import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { defaultSettings } from "../room-settings";
import { FUSE_FLOOR_MS, fuseMs } from "./fuse";

describe("fuseMs", () => {
  it("starts at 45 s and shrinks 2 s per lap down to 15 s by default", () => {
    const settings = defaultSettings(["spk-witch"]);
    expect([0, 1, 5, 14, 15, 16, 40].map((lap) => fuseMs(settings, lap))).toEqual([
      45000, 43000, 35000, 17000, 15000, 15000, 15000,
    ]);
  });

  it("keeps a host's start fuse below the floor as it is", () => {
    expect(fuseMs({ fuseSeconds: 8, fuseShrinkSeconds: 0 }, 99)).toBe(8000);
    expect(fuseMs({ fuseSeconds: 10, fuseShrinkSeconds: 3 }, 5)).toBe(10000);
    expect(fuseMs({ fuseSeconds: 20, fuseShrinkSeconds: 3 }, 1)).toBe(17000);
    expect(fuseMs({ fuseSeconds: 20, fuseShrinkSeconds: 3 }, 2)).toBe(15000);
  });

  it("P2: never exceeds the start fuse, never below the floor or the start, never rises with the lap", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 8, max: 60 }),
        fc.integer({ min: 0, max: 3 }),
        fc.integer({ min: 0, max: 1000 }),
        (fuseSeconds, fuseShrinkSeconds, lap) => {
          const settings = { fuseSeconds, fuseShrinkSeconds };
          const now = fuseMs(settings, lap);
          expect(now).toBeLessThanOrEqual(fuseSeconds * 1000);
          expect(now).toBeGreaterThanOrEqual(Math.min(FUSE_FLOOR_MS, fuseSeconds * 1000));
          expect(fuseMs(settings, lap + 1)).toBeLessThanOrEqual(now);
        },
      ),
    );
  });
});
