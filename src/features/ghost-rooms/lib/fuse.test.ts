import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { createFuseTimer, fuseMs } from "./fuse";

const settings = (startFuseS: number, fuseShrinkS: number) => ({ startFuseS, fuseShrinkS });

describe("fuseMs", () => {
  it("lap 0 is the start fuse in ms", () => {
    expect(fuseMs(settings(15, 1), 0)).toBe(15000);
  });

  it("shrinks by fuseShrinkS per lap", () => {
    expect(fuseMs(settings(15, 1), 3)).toBe(12000);
  });

  it("floors at 6 seconds", () => {
    expect(fuseMs(settings(15, 1), 20)).toBe(6000);
  });

  it("8 minus 3 floors to 6 seconds", () => {
    expect(fuseMs(settings(8, 3), 1)).toBe(6000);
  });
});

describe("fuseMs properties (P2)", () => {
  it("stays between 6 s and the start fuse, and never grows with the lap", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 8, max: 30 }),
        fc.integer({ min: 0, max: 3 }),
        fc.integer({ min: 0, max: 1000 }),
        (startFuseS, fuseShrinkS, lap) => {
          const s = settings(startFuseS, fuseShrinkS);
          const now = fuseMs(s, lap);
          expect(now / 1000).toBeLessThanOrEqual(startFuseS);
          expect(now).toBeGreaterThanOrEqual(6000);
          expect(fuseMs(s, lap + 1)).toBeLessThanOrEqual(now);
        },
      ),
    );
  });
});

describe("createFuseTimer", () => {
  it("counts down on the injected clock only", () => {
    const times = [1000, 4000];
    const timer = createFuseTimer(() => times.shift() ?? 0);
    timer.start(15000);
    expect(timer.remainingMs()).toBe(12000);
  });

  it("start with elapsed 5000 leaves 10000", () => {
    const timer = createFuseTimer(() => 0);
    timer.start(15000, 5000);
    expect(timer.remainingMs()).toBe(10000);
  });

  it("never goes below 0", () => {
    let t = 0;
    const timer = createFuseTimer(() => t);
    timer.start(1000);
    t = 99999;
    expect(timer.remainingMs()).toBe(0);
  });

  it("is 0 when stopped", () => {
    const timer = createFuseTimer(() => 0);
    timer.start(1000);
    timer.stop();
    expect(timer.remainingMs()).toBe(0);
  });

  it("never reads Date.now", () => {
    const spy = vi.spyOn(Date, "now");
    const timer = createFuseTimer(() => 0);
    timer.start(1000);
    timer.remainingMs();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
