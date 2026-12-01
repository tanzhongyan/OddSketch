import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { fnv1a32, seededRandom } from "./random";

describe("fnv1a32", () => {
  it("matches the published FNV-1a values", () => {
    expect(fnv1a32("")).toBe(0x811c9dc5);
    expect(fnv1a32("a")).toBe(0xe40c292c);
    expect(fnv1a32("foobar")).toBe(0xbf9cf968);
  });
});

describe("seededRandom", () => {
  it("repeats the same sequence for the same seed and differs between seeds", () => {
    const a = seededRandom("2026-12-10");
    const b = seededRandom("2026-12-10");
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(seededRandom("x")()).not.toBe(seededRandom("y")());
  });

  it("stays in [0, 1) for any seed", () => {
    fc.assert(
      fc.property(fc.string(), (seed) => {
        const next = seededRandom(seed);
        for (let i = 0; i < 20; i += 1) {
          const v = next();
          if (!(v >= 0 && v < 1)) return false;
        }
        return true;
      }),
    );
  });
});
