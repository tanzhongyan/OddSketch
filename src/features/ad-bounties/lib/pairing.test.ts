import { seededRandom } from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { canonicalPair, duelSides, pairKey, pickDuel } from "./pairing";

type Entry = { id: string; playerId: string; duels: number; mu: number; sigma: number };

const entry = (id: string, playerId: string, duels = 0, mu = 25, sigma = 25 / 3): Entry => ({
  id,
  playerId,
  duels,
  mu,
  sigma,
});
const none = new Set<string>();
const MIN = 10;

describe("pair keys", () => {
  it("canonicalPair puts the lower id first in either order", () => {
    expect(canonicalPair("b", "a")).toEqual({ low: "a", high: "b" });
    expect(canonicalPair("a", "b")).toEqual({ low: "a", high: "b" });
  });

  it("pairKey is the same for both orders", () => {
    expect(pairKey("x", "y")).toBe("x:y");
    expect(pairKey("y", "x")).toBe("x:y");
  });

  it("P10: canonicalPair and pairKey ignore argument order and put the lower id first", () => {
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
  const pick = (
    entries: Entry[],
    options: { voted?: Set<string>; skip?: Set<string>; random?: () => number } = {},
  ) =>
    pickDuel({
      entries,
      voterId: "voter",
      voted: options.voted ?? none,
      skip: options.skip ?? none,
      minDuels: MIN,
      random: options.random ?? (() => 0),
    });
  const pair = (duel: { left: string; right: string } | null) =>
    duel === null ? null : [duel.left, duel.right].sort();

  it("returns null with no allowed pair", () => {
    expect(pick([])).toBeNull();
    expect(pick([entry("a", "p1")])).toBeNull();
    expect(pick([entry("a", "voter"), entry("b", "p2")])).toBeNull();
  });

  it("never offers the voter's own drawing", () => {
    const duel = pick([entry("mine", "voter"), entry("a", "p1"), entry("b", "p2")]);
    expect(pair(duel)).toEqual(["a", "b"]);
  });

  it("never offers a voted pair, in either order", () => {
    const entries = [entry("a", "p1"), entry("b", "p2")];
    expect(pick(entries, { voted: new Set([pairKey("b", "a")]) })).toBeNull();
  });

  it("answers null when every drawing below the minimum is the voter's own", () => {
    const entries = [entry("mine", "voter", 2), entry("a", "p1", MIN), entry("b", "p2", MIN)];
    expect(pick(entries)).toBeNull();
  });

  it("prefers a pair of two drawings below the minimum over a mixed pair", () => {
    const entries = [entry("full", "p1", MIN, 25, 1), entry("x", "p2", 3), entry("y", "p3", 8)];
    expect(pair(pick(entries))).toEqual(["x", "y"]);
  });

  it("holds a late drawing in every duel until it reaches the minimum", () => {
    const entries = [
      entry("a", "p1", 20),
      entry("b", "p2", 20),
      entry("c", "p3", 20),
      entry("late", "p4", 0),
    ];
    expect(pick(entries)?.left === "late" || pick(entries)?.right === "late").toBe(true);
  });

  it("starts from drawings the voter has not judged, then fewest duels", () => {
    const entries = [
      entry("seen", "p1", 11),
      entry("fresh", "p2", 30),
      entry("busy", "p3", 40),
      entry("other", "p4", 12),
    ];
    const voted = new Set([pairKey("seen", "other")]);
    const duel = pick(entries, { voted });
    expect([duel?.left, duel?.right]).toContain("fresh");
  });

  it("breaks a duel-count tie by highest sigma", () => {
    const entries = [
      entry("sure", "p1", 12, 25, 2),
      entry("unsure", "p2", 12, 25, 6),
      entry("mid", "p3", 12, 25, 4),
    ];
    expect(pair(pick(entries))).toEqual(["mid", "unsure"]);
  });

  it("pairs the first drawing with the closest mu among equal opponents", () => {
    const entries = [
      entry("first", "p1", 11, 25, 5),
      entry("far", "p2", 12, 40, 3),
      entry("near", "p3", 12, 26, 3),
    ];
    expect(pair(pick(entries))).toEqual(["first", "near"]);
  });

  it("avoids a skipped pair while another exists, and offers it when it is the only one", () => {
    const entries = [entry("x", "p1", 0), entry("y", "p2", 1), entry("z", "p3", 1)];
    const skip = new Set([pairKey("x", "y")]);
    expect(pair(pick(entries, { skip }))).toEqual(["x", "z"]);
    const two = [entry("x", "p1"), entry("y", "p2")];
    expect(pair(pick(two, { skip }))).toEqual(["x", "y"]);
  });

  it("places the pair by duelSides", () => {
    const duel = pick([entry("x", "p1"), entry("y", "p2")]);
    expect(duel).toEqual(duelSides("voter", "x", "y"));
  });

  const ids = ["a", "b", "c", "d", "e", "f"];
  const keys = ids.flatMap((a, i) => ids.slice(i + 1).map((b) => pairKey(a, b)));
  const poolArb = fc.record({
    entries: fc.uniqueArray(
      fc.record({
        id: fc.constantFrom(...ids),
        playerId: fc.constantFrom("voter", "p1", "p2", "p3"),
        duels: fc.integer({ min: 0, max: 14 }),
        mu: fc.double({ min: 0, max: 50, noNaN: true }),
        sigma: fc.double({ min: 0.1, max: 25 / 3, noNaN: true }),
      }),
      { selector: (x) => x.id, maxLength: 6 },
    ),
    voted: fc.subarray(keys),
    skip: fc.subarray(keys),
    r: fc.double({ min: 0, max: 0.999999, noNaN: true }),
  });

  it("P6: returns null or two different eligible drawings with an unvoted key; a skipped pair only when no other is allowed", () => {
    fc.assert(
      fc.property(poolArb, ({ entries, voted, skip, r }) => {
        const votedSet = new Set(voted);
        const skipSet = new Set(skip);
        const duel = pick(entries, { voted: votedSet, skip: skipSet, random: () => r });
        const allowed = (a: Entry, b: Entry) =>
          a.id !== b.id &&
          a.playerId !== "voter" &&
          b.playerId !== "voter" &&
          !votedSet.has(pairKey(a.id, b.id));
        if (duel === null) return true;
        const left = entries.find((x) => x.id === duel.left);
        const right = entries.find((x) => x.id === duel.right);
        if (!left || !right || !allowed(left, right)) return false;
        if (!skipSet.has(pairKey(left.id, right.id))) return true;
        const below = entries.some((x) => x.duels < MIN);
        const pairs = entries.flatMap((a) =>
          entries.filter((b) => a.id < b.id && allowed(a, b)).map((b) => [a, b] as const),
        );
        const phase = below ? pairs.filter(([a, b]) => a.duels < MIN || b.duels < MIN) : pairs;
        return phase.every(([a, b]) => skipSet.has(pairKey(a.id, b.id)));
      }),
    );
  });

  it("P7: while any drawing is below the minimum, every duel holds one", () => {
    fc.assert(
      fc.property(poolArb, ({ entries, voted, skip, r }) => {
        const duel = pick(entries, { voted: new Set(voted), skip: new Set(skip), random: () => r });
        if (duel === null || !entries.some((x) => x.duels < MIN)) return true;
        return [duel.left, duel.right].some(
          (id) => (entries.find((x) => x.id === id)?.duels ?? MIN) < MIN,
        );
      }),
    );
  });
});
