import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { pickWinners, type RankableEntry, rankEntries } from "./ranking";
import { conservativeScore } from "./ratings";

const MIN = 10;
const at = (ms: number) => new Date(ms);
const entry = (id: string, mu: number, sigma: number, duels = MIN, created = 0): RankableEntry => ({
  id,
  mu,
  sigma,
  duels,
  createdAt: at(created),
});
const ids = (list: readonly RankableEntry[]) => list.map((e) => e.id);

const entryArb = fc.record({
  id: fc.uuid(),
  mu: fc.integer({ min: 20, max: 30 }),
  sigma: fc.constantFrom(1, 2, 3),
  duels: fc.integer({ min: 0, max: 15 }),
  createdAt: fc.integer({ min: 0, max: 3 }).map(at),
});
const poolArb = fc.uniqueArray(entryArb, { selector: (e) => e.id, maxLength: 20 });

describe("rankEntries", () => {
  it("orders by mu - 2 sigma, so a steady drawing beats a lucky one", () => {
    const ranked = rankEntries([entry("lucky", 32, 5), entry("steady", 28, 1)], MIN);
    expect(ids(ranked)).toEqual(["steady", "lucky"]);
  });

  it("breaks a score tie by earlier submit, then lower id", () => {
    const ranked = rankEntries(
      [entry("z", 25, 1, MIN, 1), entry("m", 25, 1, MIN, 5), entry("a", 25, 1, MIN, 5)],
      MIN,
    );
    expect(ids(ranked)).toEqual(["z", "a", "m"]);
  });

  it("leaves out a drawing below the minimum, even with 3 wins and no loss", () => {
    const ranked = rankEntries([entry("short", 40, 1, 3), entry("full", 20, 3)], MIN);
    expect(ids(ranked)).toEqual(["full"]);
  });

  it("P4: keeps only entries at the minimum, in one total order for any permutation, without mutating", () => {
    fc.assert(
      fc.property(poolArb, fc.integer({ min: 0, max: 1000 }), (pool, salt) => {
        const before = JSON.stringify(pool);
        const ranked = rankEntries(pool, MIN);
        expect(JSON.stringify(pool)).toBe(before);
        expect(ranked.every((e) => e.duels >= MIN)).toBe(true);
        expect(ranked.length).toBe(pool.filter((e) => e.duels >= MIN).length);
        for (let i = 1; i < ranked.length; i += 1) {
          const a = ranked[i - 1] as RankableEntry;
          const b = ranked[i] as RankableEntry;
          const cmp =
            conservativeScore(b) - conservativeScore(a) ||
            a.createdAt.getTime() - b.createdAt.getTime() ||
            (a.id < b.id ? -1 : 1);
          expect(cmp).toBeLessThan(0);
        }
        const shuffled = [...pool].sort((x, y) => (x.id + salt < y.id + salt ? 1 : -1));
        expect(ids(rankEntries(shuffled, MIN))).toEqual(ids(ranked));
      }),
    );
  });
});

describe("pickWinners", () => {
  const places = [
    { place: 1, cosmeticId: "espresso-auger", points: 300 },
    { place: 2, cosmeticId: "espresso-auger", points: null },
    { place: 3, cosmeticId: "espresso-auger", points: null },
  ];

  it("pins up to the slot count and pays only places with a ranked drawing", () => {
    const ranked = [entry("a", 30, 1), entry("b", 28, 1)];
    const { pinned, placed } = pickWinners(ranked, 6, places);
    expect(ids(pinned)).toEqual(["a", "b"]);
    expect(placed.map((p) => [p.entry.id, p.place, p.points])).toEqual([
      ["a", 1, 300],
      ["b", 2, null],
    ]);
  });

  it("pins nothing and pays nothing with an empty ranking", () => {
    expect(pickWinners([], 3, places)).toEqual({ pinned: [], placed: [] });
  });

  it("matches each prize by place number even if places are unsorted", () => {
    const ranked = [entry("a", 30, 1), entry("b", 28, 1), entry("c", 26, 1)];
    const unsorted = [
      { place: 3, cosmeticId: "c3", points: 100 },
      { place: 1, cosmeticId: "c1", points: 300 },
    ];
    const { placed } = pickWinners(ranked, 3, unsorted);
    expect(placed.map((p) => [p.entry.id, p.place, p.cosmeticId, p.points])).toEqual([
      ["c", 3, "c3", 100],
      ["a", 1, "c1", 300],
    ]);
  });

  it("P5: pins the first min(slots, n) and gives place k to entry k only when it exists", () => {
    fc.assert(
      fc.property(
        poolArb.map((pool) => rankEntries(pool, 0)),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 3 }),
        (ranked, slots, count) => {
          const list = places.slice(0, count);
          const { pinned, placed } = pickWinners(ranked, slots, list);
          expect(ids(pinned)).toEqual(ids(ranked.slice(0, Math.min(slots, ranked.length))));
          expect(placed.length).toBe(Math.min(count, pinned.length));
          placed.forEach((p, index) => {
            expect(p.place).toBe(index + 1);
            expect(p.entry).toBe(ranked[index]);
            expect(p.cosmeticId).toBe(list[index]?.cosmeticId);
          });
        },
      ),
    );
  });
});
