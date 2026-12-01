import type { UserId } from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { nextHolder } from "./turn-order";

describe("nextHolder", () => {
  it("returns the next living player", () => {
    const order: UserId[] = ["a", "b", "c"];
    const living = new Set<UserId>(["a", "b", "c"]);
    expect(nextHolder(order, living, "a")).toEqual({
      holderId: "b",
      wrapped: false,
    });
  });

  it("skips out players", () => {
    const order: UserId[] = ["a", "b", "c"];
    const living = new Set<UserId>(["a", "c"]);
    expect(nextHolder(order, living, "a")).toEqual({
      holderId: "c",
      wrapped: false,
    });
  });

  it("wraps from the last to the first living player and reports wrapped", () => {
    const order: UserId[] = ["a", "b", "c"];
    const living = new Set<UserId>(["a", "b", "c"]);
    expect(nextHolder(order, living, "c")).toEqual({
      holderId: "a",
      wrapped: true,
    });
  });

  it("works when the current holder just went out", () => {
    const order: UserId[] = ["a", "b", "c"];
    const living = new Set<UserId>(["a", "c"]);
    expect(nextHolder(order, living, "b")).toEqual({
      holderId: "c",
      wrapped: false,
    });
  });

  it("reports wrapped when landing on the first living player without crossing the end of order", () => {
    const order: UserId[] = ["a", "b", "c"];
    const living = new Set<UserId>(["b", "c"]);
    expect(nextHolder(order, living, "a")).toEqual({
      holderId: "b",
      wrapped: true,
    });
  });

  it("keeps wrapped false when landing on a non-first living player without crossing", () => {
    const order: UserId[] = ["a", "b", "c", "d"];
    const living = new Set<UserId>(["b", "d"]);
    expect(nextHolder(order, living, "c")).toEqual({
      holderId: "d",
      wrapped: false,
    });
  });

  it("one living player gets the ghost back and wrapped is true", () => {
    const order: UserId[] = ["a", "b", "c"];
    const living = new Set<UserId>(["b"]);
    expect(nextHolder(order, living, "b")).toEqual({
      holderId: "b",
      wrapped: true,
    });

    const singleOrder: UserId[] = ["a"];
    const singleLiving = new Set<UserId>(["a"]);
    expect(nextHolder(singleOrder, singleLiving, "a")).toEqual({
      holderId: "a",
      wrapped: true,
    });
  });
});

describe("turn order properties (P3)", () => {
  it("returns a living id and visits every living id in a cycle with exactly one wrap", () => {
    fc.assert(
      fc.property(
        fc
          .uniqueArray(fc.string({ minLength: 1, maxLength: 10 }), {
            minLength: 1,
            maxLength: 8,
          })
          .chain((order) =>
            fc.tuple(
              fc.constant(order),
              fc.subarray(order, { minLength: 1 }),
              fc.constantFrom(...order),
            ),
          ),
        ([order, livingArray, currentId]) => {
          const living = new Set(livingArray);

          // For any currentId in order, nextHolder returns a living id
          const next = nextHolder(order, living, currentId);
          expect(living.has(next.holderId)).toBe(true);

          // Starting from any living id and calling it living.size times visits
          // every living id exactly once, with exactly one wrapped === true in that cycle
          for (const startId of living) {
            const visited: string[] = [];
            let wrapCount = 0;
            let curr = startId;
            for (let step = 0; step < living.size; step++) {
              const res = nextHolder(order, living, curr);
              visited.push(res.holderId);
              if (res.wrapped) {
                wrapCount++;
              }
              curr = res.holderId;
            }
            expect(wrapCount).toBe(1);
            expect(visited.length).toBe(living.size);
            expect(new Set(visited)).toEqual(living);
            expect(curr).toBe(startId);
          }
        },
      ),
    );
  });
});
