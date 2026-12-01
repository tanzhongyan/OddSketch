import { seededRandom } from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { canonicalPair, duelSides, pairKey, pickDuel } from "./pairing";

type Pool = { id: string; playerId: string; votes: number; elo: number }[];

const ad = (id: string, playerId: string, votes = 0, elo = 1000) => ({ id, playerId, votes, elo });
const noRandom = () => 0;
const none = new Set<string>();

describe("pair keys", () => {
  it("canonicalPair puts the lower id first in either order", () => {
    expect(canonicalPair("b", "a")).toEqual({ low: "a", high: "b" });
    expect(canonicalPair("a", "b")).toEqual({ low: "a", high: "b" });
  });

  it("pairKey is the same for both orders", () => {
    expect(pairKey("x", "y")).toBe("x:y");
    expect(pairKey("y", "x")).toBe("x:y");
  });

  // P6: pair keys are order-free (5.2, 5.3)
  it("P6: canonicalPair and pairKey ignore argument order and put the lower id first", () => {
    fc.assert(
      fc.property(fc.uuid(), fc.uuid(), (a, b) => {
        fc.pre(a !== b);
        expect(canonicalPair(a, b)).toEqual(canonicalPair(b, a));
        const { low, high } = canonicalPair(a, b);
        expect(low < high).toBe(true);
        expect(pairKey(a, b)).toBe(pairKey(b, a));
      }),
    );
  });
});

describe("duelSides", () => {
  it("P8: gives the same sides in either argument order, each drawing once", () => {
    fc.assert(
      fc.property(fc.uuid(), fc.uuid(), fc.uuid(), (voter, a, b) => {
        fc.pre(a !== b);
        const sides = duelSides(voter, a, b);
        expect(duelSides(voter, b, a)).toEqual(sides);
        expect([sides.left, sides.right].sort()).toEqual([a, b].sort());
      }),
    );
  });

  it("P8: puts the lower id on the left for 45% to 55% of 10 000 pairs", () => {
    const random = seededRandom("duel-sides");
    const hex = (n: number) =>
      Array.from({ length: n }, () => Math.floor(random() * 16).toString(16)).join("");
    const id = () => `${hex(8)}-${hex(4)}-4${hex(3)}-8${hex(3)}-${hex(12)}`;
    let lowLeft = 0;
    for (let i = 0; i < 10_000; i += 1) {
      const [a, b] = [id(), id()];
      if (duelSides(id(), a, b).left === canonicalPair(a, b).low) lowLeft += 1;
    }
    expect(lowLeft).toBeGreaterThanOrEqual(4500);
    expect(lowLeft).toBeLessThanOrEqual(5500);
  });
});

describe("pickDuel", () => {
  const input = (ads: Pool, voterId = "voter", voted = none, skip = none, random = noRandom) => ({
    ads,
    voterId,
    voted,
    skip,
    random,
  });

  it("returns null for 0 ads, 1 ad, and 2 ads where one is the voter's own", () => {
    expect(pickDuel(input([]))).toBeNull();
    expect(pickDuel(input([ad("a", "p1")]))).toBeNull();
    expect(pickDuel(input([ad("a", "voter"), ad("b", "p2")]))).toBeNull();
  });

  it("never offers the voter's own ad", () => {
    const ads = [ad("mine", "voter"), ad("a", "p1"), ad("b", "p2")];
    const duel = pickDuel(input(ads));
    expect(duel).not.toBeNull();
    expect([duel?.left, duel?.right]).not.toContain("mine");
  });

  it("never offers a voted pair, in either order", () => {
    const ads = [ad("a", "p1"), ad("b", "p2")];
    expect(pickDuel(input(ads, "voter", new Set([pairKey("a", "b")])))).toBeNull();
  });

  it("starts from the ad with the fewest votes", () => {
    const ads = [ad("busy1", "p1", 5), ad("fresh", "p2", 0), ad("busy2", "p3", 5)];
    const duel = pickDuel(input(ads));
    expect([duel?.left, duel?.right]).toContain("fresh");
  });

  it("pairs it with the closest-rated eligible opponent", () => {
    const ads = [ad("x", "p1", 0, 1000), ad("y", "p2", 0, 1100), ad("z", "p3", 0, 1020)];
    const duel = pickDuel(input(ads));
    expect([duel?.left, duel?.right].sort()).toEqual(["x", "z"]);
  });

  it("avoids a skipped pair while another pair exists", () => {
    const ads = [ad("x", "p1", 0, 1000), ad("y", "p2", 1, 1010), ad("z", "p3", 1, 1020)];
    const duel = pickDuel(input(ads, "voter", none, new Set([pairKey("x", "y")])));
    expect([duel?.left, duel?.right].sort()).toEqual(["x", "z"]);
  });

  it("returns a skipped pair when it is the only eligible pair", () => {
    const ads = [ad("x", "p1"), ad("y", "p2")];
    const duel = pickDuel(input(ads, "voter", none, new Set([pairKey("x", "y")])));
    expect([duel?.left, duel?.right].sort()).toEqual(["x", "y"]);
  });

  it("random decides left and right order only, never eligibility", () => {
    const ads = [ad("x", "p1"), ad("y", "p2")];
    const low = pickDuel(input(ads, "voter", none, none, () => 0));
    const high = pickDuel(input(ads, "voter", none, none, () => 0.99));
    expect([low?.left, low?.right].sort()).toEqual(["x", "y"]);
    expect([high?.left, high?.right].sort()).toEqual(["x", "y"]);
  });

  // P5: duels respect eligibility (4.4, 4.5, 4.8)
  it("P5: a duel is two different ads, neither the voter's, never a voted pair; a skipped pair only when all eligible pairs are skipped", () => {
    const row = fc.record({
      id: fc.constantFrom("a", "b", "c", "d", "e", "f"),
      playerId: fc.constantFrom("voter", "p1", "p2", "p3"),
      votes: fc.integer({ min: 0, max: 3 }),
      elo: fc.integer({ min: 900, max: 1100 }),
    });
    fc.assert(
      fc.property(
        fc.uniqueArray(row, { selector: (x) => x.id, minLength: 0, maxLength: 6 }),
        fc.subarray(["a:b", "a:c", "b:c", "a:d", "b:d", "c:d", "e:f"]),
        fc.subarray(["a:b", "a:c", "b:c", "a:d", "b:d", "c:d", "e:f"]),
        fc.double({ min: 0, max: 0.999999, noNaN: true }),
        (ads, voted, skipped, r) => {
          const voters = new Set(voted);
          const skip = new Set(skipped);
          const duel = pickDuel({
            ads,
            voterId: "voter",
            voted: voters,
            skip,
            random: () => r,
          });
          const eligible = (a: Pool[number], b: Pool[number]) =>
            a.id !== b.id &&
            a.playerId !== "voter" &&
            b.playerId !== "voter" &&
            !voters.has(pairKey(a.id, b.id));
          const pairs: [Pool[number], Pool[number]][] = [];
          for (const a of ads)
            for (const b of ads) if (a.id < b.id && eligible(a, b)) pairs.push([a, b]);
          if (duel === null) {
            expect(pairs.length).toBe(0);
            return;
          }
          expect(duel.left).not.toBe(duel.right);
          const left = ads.find((x) => x.id === duel.left);
          const right = ads.find((x) => x.id === duel.right);
          expect(left && right && eligible(left, right)).toBeTruthy();
          const allSkipped = pairs.every(([a, b]) => skip.has(pairKey(a.id, b.id)));
          if (!allSkipped) expect(skip.has(pairKey(duel.left, duel.right))).toBe(false);
        },
      ),
    );
  });
});
