import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { nextHolder } from "./turn-order";

const order = ["a", "b", "c", "d"];

describe("nextHolder", () => {
  it("starts with the first living player and skips the dead", () => {
    expect(nextHolder(order, new Set(["b", "c"]), null)).toEqual({ holderId: "b", wrapped: false });
    expect(nextHolder(order, new Set(["a", "c"]), "a")).toEqual({ holderId: "c", wrapped: false });
    expect(nextHolder(order, new Set(["a", "c"]), "c")).toEqual({ holderId: "a", wrapped: true });
  });

  it("passes on from a holder who just went out", () => {
    expect(nextHolder(order, new Set(["a", "d"]), "b")).toEqual({ holderId: "d", wrapped: false });
    expect(nextHolder(order, new Set(["b"]), "d")).toEqual({ holderId: "b", wrapped: true });
  });

  it("returns null when nobody is living", () => {
    expect(nextHolder(order, new Set(), "a")).toBeNull();
  });

  it("P3: returns a living player, visits each living player once per lap, laps on the wrap", () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.integer({ min: 0, max: 99 }), { minLength: 1, maxLength: 8 }),
        fc.array(fc.boolean(), { minLength: 8, maxLength: 8 }),
        fc.integer({ min: 1, max: 30 }),
        (raw, alive, turns) => {
          const ids = raw.map((n) => `p${n}`);
          const living = new Set(ids.filter((_, i) => alive[i]));
          fc.pre(living.size > 0);
          const livingInOrder = ids.filter((id) => living.has(id));
          let current: string | null = null;
          let laps = 0;
          const seen: string[] = [];
          for (let turn = 0; turn < turns; turn++) {
            const next = nextHolder(ids, living, current);
            expect(next).not.toBeNull();
            if (!next) return;
            expect(living.has(next.holderId)).toBe(true);
            if (next.wrapped) laps += 1;
            seen.push(next.holderId);
            current = next.holderId;
          }
          expect(seen).toEqual(
            Array.from({ length: turns }, (_, i) => livingInOrder[i % livingInOrder.length]),
          );
          expect(laps).toBe(Math.floor((turns - 1) / livingInOrder.length));
        },
      ),
    );
  });
});
