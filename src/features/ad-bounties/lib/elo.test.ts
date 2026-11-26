import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { applyVote, expectedScore, K, START_ELO } from "./elo";

describe("Elo", () => {
  it("starts at 1000 with K 32", () => {
    expect(START_ELO).toBe(1000);
    expect(K).toBe(32);
  });

  it("equal ratings 1000 v 1000 give 1016 and 984", () => {
    expect(applyVote(1000, 1000)).toEqual({ winner: 1016, loser: 984 });
  });

  it("a 1000 beating a 1400 gains 29", () => {
    expect(applyVote(1000, 1400)).toEqual({ winner: 1029, loser: 1371 });
  });

  it("a 1400 beating a 1000 gains 3", () => {
    expect(applyVote(1400, 1000)).toEqual({ winner: 1403, loser: 997 });
  });

  it("expectedScore of equal ratings is 0.5", () => {
    expect(expectedScore(1000, 1000)).toBe(0.5);
  });

  it("returns integers", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 4000 }), fc.integer({ min: 1, max: 4000 }), (a, b) => {
        const r = applyVote(a, b);
        expect(Number.isInteger(r.winner)).toBe(true);
        expect(Number.isInteger(r.loser)).toBe(true);
      }),
    );
  });

  // P1: Elo conserves the total and stays sane (6.2, 6.3, 6.4, 6.5)
  it("P1: each vote conserves the sum, returns integers, and the winner gain is between 0 and K in either order", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 4000 }), fc.integer({ min: 1, max: 4000 }), (a, b) => {
        const pairs: [number, number][] = [
          [a, b],
          [b, a],
        ];
        for (const [winnerRating, loserRating] of pairs) {
          const r = applyVote(winnerRating, loserRating);
          expect(Number.isInteger(r.winner)).toBe(true);
          expect(Number.isInteger(r.loser)).toBe(true);
          expect(r.winner + r.loser).toBe(winnerRating + loserRating);
          const gain = r.winner - winnerRating;
          expect(gain).toBeGreaterThanOrEqual(0);
          expect(gain).toBeLessThanOrEqual(K);
        }
      }),
    );
  });

  it("P1: after up to 500 votes among 2 to 12 ads, sum is 1000 n and each rating is within K per vote", () => {
    const sequenceArbitrary = fc.integer({ min: 2, max: 12 }).chain((n) =>
      fc.record({
        n: fc.constant(n),
        votes: fc.array(
          fc
            .tuple(
              fc.integer({ min: 0, max: n - 1 }),
              fc.integer({ min: 1, max: n - 1 }),
              fc.boolean(),
            )
            .map(([a, offset, aWins]) => ({
              a,
              b: (a + offset) % n,
              aWins,
            })),
          { maxLength: 500 },
        ),
      }),
    );

    fc.assert(
      fc.property(sequenceArbitrary, ({ n, votes }) => {
        const ratings = Array.from({ length: n }, () => START_ELO);
        const involved = Array.from({ length: n }, () => 0);
        for (const v of votes) {
          const [w, l] = v.aWins ? [v.a, v.b] : [v.b, v.a];
          const rw = ratings[w];
          const rl = ratings[l];
          if (rw === undefined || rl === undefined) {
            throw new Error("Invalid rating index");
          }
          const result = applyVote(rw, rl);
          ratings[w] = result.winner;
          ratings[l] = result.loser;
          const iw = involved[w] ?? 0;
          const il = involved[l] ?? 0;
          involved[w] = iw + 1;
          involved[l] = il + 1;
        }

        expect(ratings.reduce((s, r) => s + r, 0)).toBe(START_ELO * n);
        ratings.forEach((r, idx) => {
          expect(Number.isFinite(r)).toBe(true);
          expect(Number.isInteger(r)).toBe(true);
          expect(Math.abs(r - START_ELO)).toBeLessThanOrEqual(K * (involved[idx] ?? 0));
        });
      }),
    );
  });

  // P2: upset gain is monotonic (6.3)
  it("P2: for a <= b, a beating b gains at least what b beating a gains", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 4000 }), fc.integer({ min: 1, max: 4000 }), (x, y) => {
        const [a, b] = x <= y ? [x, y] : [y, x];
        const upset = applyVote(a, b).winner - a;
        const favourite = applyVote(b, a).winner - b;
        expect(upset).toBeGreaterThanOrEqual(favourite);
      }),
    );
  });
});
