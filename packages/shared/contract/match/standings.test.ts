import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { evaluateEnd, type RankedPlayer, rankStandings } from "./standings";

const p = (id: string, over: Partial<RankedPlayer> = {}): RankedPlayer => ({
  id,
  handle: id.toUpperCase(),
  points: 0,
  answers: 0,
  hearts: 2,
  joinedAt: 0,
  linked: true,
  out: false,
  ...over,
});

describe("rankStandings", () => {
  it("orders by points, answers, earliest join, then id, with unique places", () => {
    const table = rankStandings([
      p("d", { points: 100, answers: 1, joinedAt: 5 }),
      p("c", { points: 100, answers: 1, joinedAt: 5 }),
      p("b", { points: 100, answers: 2 }),
      p("a", { points: 300 }),
      p("e", { points: 100, answers: 1, joinedAt: 1 }),
    ]);
    expect(table.map((s) => [s.playerId, s.place])).toEqual([
      ["a", 1],
      ["b", 2],
      ["e", 3],
      ["c", 4],
      ["d", 5],
    ]);
  });
});

describe("evaluateEnd", () => {
  const open = { maxPoints: null };

  it("keeps going with two or more players holding hearts", () => {
    expect(evaluateEnd([p("a"), p("b")], open, false)).toEqual({ ended: false });
  });

  it("ends last_standing with the one player left", () => {
    const end = evaluateEnd([p("a"), p("b", { hearts: 0, out: true })], open, false);
    expect(end).toMatchObject({ ended: true, reason: "last_standing", winnerId: "a" });
  });

  it("ends nobody_left with no winner when everyone is out", () => {
    const out = { hearts: 0, out: true };
    expect(evaluateEnd([p("a", out), p("b", out)], open, false)).toMatchObject({
      ended: true,
      reason: "nobody_left",
      winnerId: null,
    });
  });

  it("ends max_points with the player at the cap, before any other reason", () => {
    const end = evaluateEnd(
      [p("a", { points: 520 }), p("b", { hearts: 0, out: true })],
      { maxPoints: 500 },
      true,
    );
    expect(end).toMatchObject({ reason: "max_points", winnerId: "a" });
  });

  it("ends pool_exhausted with the leader by points, then hearts, then join", () => {
    const end = evaluateEnd(
      [p("a", { points: 200, hearts: 1, answers: 3 }), p("b", { points: 200, hearts: 2 })],
      open,
      true,
    );
    expect(end).toMatchObject({ reason: "pool_exhausted", winnerId: "b" });
  });

  it("P5: ends exactly when at most one player holds hearts, the cap is reached or the pool is dry", () => {
    const player = fc.record({
      points: fc.integer({ min: 0, max: 6000 }),
      answers: fc.integer({ min: 0, max: 30 }),
      hearts: fc.integer({ min: 0, max: 5 }),
      joinedAt: fc.integer({ min: 0, max: 100 }),
    });
    fc.assert(
      fc.property(
        fc.array(player, { minLength: 2, maxLength: 8 }),
        fc.option(fc.integer({ min: 500, max: 5000 })),
        fc.boolean(),
        (raw, maxPoints, dry) => {
          const players = raw.map((r, i) => p(`p${i}`, { ...r, out: r.hearts === 0 }));
          const living = players.filter((x) => x.hearts > 0);
          const capped = maxPoints !== null && players.some((x) => x.points >= maxPoints);
          const end = evaluateEnd(players, { maxPoints }, dry);
          expect(end.ended).toBe(capped || living.length <= 1 || dry);
          if (!end.ended) return;
          expect(end.standings.map((s) => s.place)).toEqual(players.map((_, i) => i + 1));
          if (end.reason === "max_points") expect(capped).toBe(true);
          if (end.reason === "last_standing") expect(end.winnerId).toBe(living[0]?.id);
          if (end.reason === "nobody_left") expect(end.winnerId).toBeNull();
        },
      ),
    );
  });
});
