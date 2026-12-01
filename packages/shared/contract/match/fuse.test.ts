import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { FUSE_FLOOR_MS, fuseMs } from "./fuse";

describe("fuseMs", () => {
  it("shrinks by the setting per lap down to 6 s", () => {
    const settings = { fuseSeconds: 15, fuseShrinkSeconds: 1 };
    expect([0, 1, 5, 9, 10, 40].map((lap) => fuseMs(settings, lap))).toEqual([
      15000, 14000, 10000, 6000, 6000, 6000,
    ]);
    expect(fuseMs({ fuseSeconds: 8, fuseShrinkSeconds: 0 }, 99)).toBe(8000);
  });

  it("P2: never exceeds the start fuse, never below 6 s, never rises with the lap", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 8, max: 30 }),
        fc.integer({ min: 0, max: 3 }),
        fc.integer({ min: 0, max: 1000 }),
        (fuseSeconds, fuseShrinkSeconds, lap) => {
          const settings = { fuseSeconds, fuseShrinkSeconds };
          const now = fuseMs(settings, lap);
          expect(now).toBeLessThanOrEqual(fuseSeconds * 1000);
          expect(now).toBeGreaterThanOrEqual(FUSE_FLOOR_MS);
          expect(fuseMs(settings, lap + 1)).toBeLessThanOrEqual(now);
        },
      ),
    );
  });
});
