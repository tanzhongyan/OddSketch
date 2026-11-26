import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { pickPinned, rankAds } from "./ranking";

type Ad = { id: string; elo: number; createdAt: Date; votes: number };

const at = (ms: number) => new Date(ms);

describe("rankAds", () => {
  it("orders by Elo descending", () => {
    const ads = [
      { id: "a", elo: 1000, createdAt: at(1) },
      { id: "b", elo: 1200, createdAt: at(2) },
      { id: "c", elo: 900, createdAt: at(3) },
    ];
    expect(rankAds(ads).map((a) => a.id)).toEqual(["b", "a", "c"]);
  });

  it("breaks an Elo tie by earlier createdAt, then by id", () => {
    const ads = [
      { id: "z", elo: 1000, createdAt: at(1) },
      { id: "m", elo: 1000, createdAt: at(5) },
      { id: "a", elo: 1000, createdAt: at(5) },
    ];
    expect(rankAds(ads).map((a) => a.id)).toEqual(["z", "a", "m"]);
  });

  it("does not mutate its input", () => {
    const ads = [
      { id: "a", elo: 900, createdAt: at(1) },
      { id: "b", elo: 1100, createdAt: at(2) },
    ];
    const before = ads.map((a) => a.id);
    rankAds(ads);
    expect(ads.map((a) => a.id)).toEqual(before);
  });

  // P3: ranking is total and repeatable (6.6)
  it("P3: any input order gives the same sequence, sorted by Elo, time, then id", () => {
    const ad = fc.record({
      id: fc.constantFrom("a", "b", "c", "d", "e", "f"),
      elo: fc.integer({ min: 990, max: 1010 }),
      createdAt: fc.integer({ min: 0, max: 3 }).map(at),
    });
    fc.assert(
      fc.property(
        fc.uniqueArray(ad, { selector: (x) => x.id, minLength: 0, maxLength: 6 }),
        (ads) => {
          const ranked = rankAds(ads).map((a) => a.id);
          const reversed = rankAds([...ads].reverse()).map((a) => a.id);
          expect(reversed).toEqual(ranked);
          const sorted = [...ads].sort(
            (x, y) =>
              y.elo - x.elo ||
              x.createdAt.getTime() - y.createdAt.getTime() ||
              (x.id < y.id ? -1 : x.id > y.id ? 1 : 0),
          );
          expect(ranked).toEqual(sorted.map((a) => a.id));
        },
      ),
    );
  });
});

describe("pickPinned", () => {
  const ad = (id: string, elo: number, votes: number): Ad => ({
    id,
    elo,
    votes,
    createdAt: at(1),
  });

  it("pickPinned returns all ads, voted or not, when there are fewer than slots", () => {
    const ads = [ad("a", 1000, 0), ad("b", 1000, 2)];
    expect(pickPinned(ads, 3).map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("pickPinned never returns a zero-vote ad when ads are at least slots", () => {
    const ads = [ad("top", 1300, 0), ad("b", 1100, 1), ad("c", 1050, 1), ad("d", 900, 1)];
    expect(pickPinned(ads, 3).map((x) => x.id)).toEqual(["b", "c", "d"]);
  });

  it("pickPinned leaves a slot empty when too few ads have votes", () => {
    const ads = [ad("a", 1200, 1), ad("b", 1100, 4), ad("c", 1000, 0), ad("d", 900, 0)];
    expect(pickPinned(ads, 3).map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("pickPinned of an empty list is empty", () => {
    expect(pickPinned([], 3)).toEqual([]);
  });

  // P4: pinning takes exactly the top slots (7.1, 7.2)
  it("P4: pins min(slots, voted) voted ads in rank order, or every ad when there are fewer than slots", () => {
    const row = fc.record({
      id: fc.constantFrom("a", "b", "c", "d", "e", "f", "g", "h"),
      elo: fc.integer({ min: 990, max: 1010 }),
      votes: fc.integer({ min: 0, max: 3 }),
      createdAt: fc.integer({ min: 0, max: 3 }).map(at),
    });
    fc.assert(
      fc.property(
        fc.uniqueArray(row, { selector: (x) => x.id, minLength: 0, maxLength: 8 }),
        fc.integer({ min: 1, max: 12 }),
        (ads, slots) => {
          const picked = pickPinned(ads, slots);
          if (ads.length < slots) {
            expect(picked.map((x) => x.id).sort()).toEqual(ads.map((x) => x.id).sort());
            return;
          }
          const voted = rankAds(ads.filter((x) => x.votes >= 1));
          expect(picked.length).toBe(Math.min(slots, voted.length));
          expect(picked.every((x) => x.votes >= 1)).toBe(true);
          expect(new Set(picked.map((x) => x.id)).size).toBe(picked.length);
          expect(picked.map((x) => x.id)).toEqual(voted.slice(0, picked.length).map((x) => x.id));
        },
      ),
    );
  });
});
