import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  CONSERVATIVE_SIGMAS,
  conservativeScore,
  type Rating,
  REPLAY_ORDERS,
  rateDuel,
  replayVotes,
  START_RATING,
} from "./ratings";

const finite = (r: Rating) => Number.isFinite(r.mu) && Number.isFinite(r.sigma) && r.sigma > 0;

const ratingArb = fc.record({
  mu: fc.double({ min: -50, max: 100, noNaN: true }),
  sigma: fc.double({ min: 0.01, max: 25 / 3, noNaN: true }),
});

const duelsArb = fc.integer({ min: 2, max: 40 }).chain((n) =>
  fc.record({
    n: fc.constant(n),
    duels: fc.array(
      fc.tuple(fc.nat({ max: n - 1 }), fc.nat({ max: n - 1 })).filter(([a, b]) => a !== b),
      { maxLength: 500 },
    ),
  }),
);

describe("constants", () => {
  it("start at the library default and score mu - 2 sigma over 10 replay orders", () => {
    expect(START_RATING.mu).toBe(25);
    expect(START_RATING.sigma).toBeCloseTo(25 / 3, 12);
    expect(CONSERVATIVE_SIGMAS).toBe(2);
    expect(REPLAY_ORDERS).toBe(10);
    expect(conservativeScore({ mu: 30, sigma: 2 })).toBe(26);
  });
});

describe("rateDuel", () => {
  it("lifts the winner and drops the loser from an even start", () => {
    const { winner, loser } = rateDuel(START_RATING, START_RATING);
    expect(winner.mu).toBeGreaterThan(25);
    expect(loser.mu).toBeLessThan(25);
    expect(winner.sigma).toBeLessThan(START_RATING.sigma);
  });

  it("P1: ratings stay finite with sigma above 0 over any duel sequence", () => {
    fc.assert(
      fc.property(duelsArb, ({ n, duels }) => {
        const ratings = Array.from({ length: n }, () => START_RATING);
        for (const [w, l] of duels) {
          const next = rateDuel(ratings[w] as Rating, ratings[l] as Rating);
          ratings[w] = next.winner;
          ratings[l] = next.loser;
        }
        return ratings.every(finite);
      }),
      { numRuns: 50 },
    );
  });

  it("P2: never lowers the winner's mu, raises the loser's, or grows a sigma", () => {
    fc.assert(
      fc.property(ratingArb, ratingArb, (w, l) => {
        const next = rateDuel(w, l);
        return (
          next.winner.mu >= w.mu &&
          next.loser.mu <= l.mu &&
          next.winner.sigma <= w.sigma &&
          next.loser.sigma <= l.sigma
        );
      }),
    );
  });
});

describe("replayVotes", () => {
  const ids = ["a", "b", "c"];

  it("leaves an entry with no votes at the start rating", () => {
    const out = replayVotes(ids, [{ id: 1, winnerId: "a", loserId: "b" }], "seed");
    expect(out.get("c")).toEqual(START_RATING);
    expect(out.get("a")?.mu).toBeGreaterThan(25);
    expect(out.get("b")?.mu).toBeLessThan(25);
  });

  it("ignores votes that name an entry outside the list", () => {
    const out = replayVotes(["a"], [{ id: 1, winnerId: "a", loserId: "zz" }], "seed");
    expect([...out.keys()]).toEqual(["a"]);
    expect(out.get("a")).toEqual(START_RATING);
  });

  it("P3: gives the same finite ratings whatever the input order", () => {
    fc.assert(
      fc.property(
        duelsArb.chain(({ n, duels }) =>
          fc.record({
            n: fc.constant(n),
            votes: fc.shuffledSubarray(
              duels.map(([w, l], index) => ({
                id: index + 1,
                winnerId: `e${w}`,
                loserId: `e${l}`,
              })),
              { minLength: duels.length, maxLength: duels.length },
            ),
            seed: fc.string(),
          }),
        ),
        ({ n, votes, seed }) => {
          const entryIds = Array.from({ length: n }, (_, i) => `e${i}`);
          const sorted = [...votes].sort((x, y) => x.id - y.id);
          const a = replayVotes(entryIds, votes, seed);
          const b = replayVotes([...entryIds].reverse(), sorted, seed);
          for (const id of entryIds) {
            const ra = a.get(id) as Rating;
            const rb = b.get(id) as Rating;
            if (!finite(ra) || ra.mu !== rb.mu || ra.sigma !== rb.sigma) return false;
          }
          return true;
        },
      ),
      { numRuns: 30 },
    );
  });
});
