import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { electHost } from "./host";

describe("electHost", () => {
  it("picks the earliest join, then the lower id, and null for nobody", () => {
    expect(
      electHost([
        { id: "b", joinedAt: 2 },
        { id: "c", joinedAt: 1 },
        { id: "a", joinedAt: 2 },
      ]),
    ).toBe("c");
    expect(
      electHost([
        { id: "b", joinedAt: 1 },
        { id: "a", joinedAt: 1 },
      ]),
    ).toBe("a");
    expect(electHost([])).toBeNull();
  });

  it("P4: any order of the same players elects the minimum (joinedAt, id)", () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(
          fc.record({ id: fc.string({ minLength: 1, maxLength: 4 }), joinedAt: fc.nat(5) }),
          {
            minLength: 1,
            maxLength: 8,
            selector: (x) => x.id,
          },
        ),
        fc.nat(),
        (players, seed) => {
          const expected = [...players].sort(
            (a, b) => a.joinedAt - b.joinedAt || (a.id < b.id ? -1 : 1),
          )[0]?.id;
          const shuffled = [...players].sort(
            (a, b) => ((a.id.charCodeAt(0) * seed) % 7) - ((b.id.charCodeAt(0) * seed) % 7),
          );
          expect(electHost(shuffled)).toBe(expected);
        },
      ),
    );
  });
});
