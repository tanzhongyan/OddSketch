import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Tier } from "../prompt-tiers";
import { addPoints, applyTurnResult, type HeartsState } from "./hearts";

const player = (over: Partial<HeartsState> = {}): HeartsState => ({
  hearts: 2,
  points: 0,
  answers: 0,
  out: false,
  ...over,
});
const settings = { healPoints: 300, maxLives: 3 };

describe("applyTurnResult", () => {
  it("scores 100 plus the tier bonus and counts the answer", () => {
    expect(applyTurnResult(player(), { outcome: "confirmed", tier: 6 }, settings)).toEqual(
      player({ points: 300, answers: 1, hearts: 3 }),
    );
    expect(applyTurnResult(player(), { outcome: "confirmed", tier: 1 }, settings)).toEqual(
      player({ points: 100, answers: 1 }),
    );
  });

  it("takes a heart for a burnt fuse and puts the last heart out", () => {
    expect(applyTurnResult(player(), { outcome: "timed_out" }, settings)).toEqual(
      player({ hearts: 1 }),
    );
    expect(applyTurnResult(player({ hearts: 1 }), { outcome: "timed_out" }, settings)).toEqual(
      player({ hearts: 0, out: true }),
    );
  });
});

describe("addPoints", () => {
  it("heals once per crossed multiple, keeps progress at full hearts and never heals with null", () => {
    expect(addPoints(player({ points: 250 }), 100, settings).hearts).toBe(3);
    expect(addPoints(player({ hearts: 3, points: 250 }), 400, settings)).toEqual(
      player({ hearts: 3, points: 650 }),
    );
    expect(addPoints(player({ hearts: 1, points: 0 }), 700, settings).hearts).toBe(3);
    expect(addPoints(player(), 900, { healPoints: null, maxLives: 5 }).hearts).toBe(2);
  });

  it("never heals a player who is out", () => {
    expect(addPoints(player({ hearts: 0, out: true }), 900, settings).hearts).toBe(0);
  });
});

describe("P8 and P10", () => {
  const tier = fc.constantFrom<Tier>(1, 2, 3, 4, 5, 6);
  const event = fc.oneof(
    tier.map((t) => ({ kind: "answer" as const, tier: t })),
    fc.constant({ kind: "burn" as const }),
    fc.integer({ min: 0, max: 500 }).map((amount) => ({ kind: "points" as const, amount })),
  );

  it("P8: an answer pays 100 plus a bonus that never falls as the tier rises", () => {
    fc.assert(
      fc.property(tier, tier, (a, b) => {
        const gain = (t: Tier) =>
          applyTurnResult(player(), { outcome: "confirmed", tier: t }, settings).points;
        expect(gain(a) - 100).toBeGreaterThanOrEqual(0);
        if (a <= b) expect(gain(a)).toBeLessThanOrEqual(gain(b));
      }),
    );
  });

  it("P10: hearts stay between 0 and maxLives under any event sequence", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5 }),
        fc.integer({ min: 0, max: 4 }),
        fc.option(fc.integer({ min: 100, max: 1000 })),
        fc.array(event, { maxLength: 40 }),
        (startingLives, extra, healPoints, events) => {
          const rules = { healPoints, maxLives: Math.min(5, startingLives + extra) };
          let p = player({ hearts: startingLives });
          for (const e of events) {
            p =
              e.kind === "answer"
                ? applyTurnResult(p, { outcome: "confirmed", tier: e.tier }, rules)
                : e.kind === "burn"
                  ? applyTurnResult(p, { outcome: "timed_out" }, rules)
                  : addPoints(p, e.amount, rules);
            expect(p.hearts).toBeGreaterThanOrEqual(0);
            expect(p.hearts).toBeLessThanOrEqual(rules.maxLives);
            if (p.hearts === 0) expect(p.out).toBe(true);
          }
        },
      ),
    );
  });
});
