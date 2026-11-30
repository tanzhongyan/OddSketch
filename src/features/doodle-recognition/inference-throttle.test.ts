import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createInferenceThrottle } from "./inference-throttle";

describe("createInferenceThrottle", () => {
  it("starts the first run at once", () => {
    expect(createInferenceThrottle(250).tryStart(1, 0)).toBe(true);
  });

  it("refuses while a run is pending, then after it for an unchanged version", () => {
    const t = createInferenceThrottle(250);
    t.tryStart(1, 0);
    expect(t.tryStart(2, 1000)).toBe(false);
    t.finish();
    expect(t.tryStart(1, 2000)).toBe(false);
    expect(t.tryStart(2, 2000)).toBe(true);
  });

  it("waits out the interval after the last start", () => {
    const t = createInferenceThrottle(250);
    t.tryStart(1, 0);
    t.finish();
    expect(t.tryStart(2, 249)).toBe(false);
    expect(t.tryStart(2, 250)).toBe(true);
  });

  it("never starts more than ceil(duration / interval) + 1 runs (P2)", () => {
    const step = fc.record({
      dt: fc.integer({ min: 0, max: 120 }),
      bump: fc.boolean(),
      settle: fc.boolean(),
    });
    fc.assert(
      fc.property(fc.array(step, { maxLength: 400 }), (steps) => {
        const t = createInferenceThrottle(250);
        let now = 0;
        let version = 0;
        let pending = false;
        let runs = 0;
        for (const s of steps) {
          now += s.dt;
          if (s.bump) version++;
          if (s.settle && pending) {
            t.finish();
            pending = false;
          }
          if (t.tryStart(version, now)) {
            expect(pending).toBe(false);
            pending = true;
            runs++;
          }
        }
        expect(runs).toBeLessThanOrEqual(Math.ceil(now / 250) + 1);
      }),
    );
  });
});
