import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { sampleResult } from "./fixtures";
import { MAX_TOTAL_METRES, TIER_METRES, TIERS, type Tier } from "./model";
import {
  bestRound,
  buildRunShareText,
  cumulativeDepths,
  formatCountdown,
  resultAnnouncement,
  seededRandom,
  shaftLabel,
  toShareRounds,
} from "./view";

const tierOrNull = fc.constantFrom<Tier | null>(null, ...TIERS);
const runArb = fc.array(tierOrNull, { minLength: 7, maxLength: 7 });
const toRounds = (tiers: (Tier | null)[]) =>
  tiers.map((tier, i) => ({ round: i + 1, tier, metres: tier ? TIER_METRES[tier] : 0 }));

describe("share text", () => {
  it("is one line with the day, the total and one square per round", () => {
    const rounds = toRounds(["crumb", "pebble", null, "crystal", "nugget", "crumb", "pebble"]);
    expect(buildRunShareText({ dayNumber: 14, rounds })).toBe(
      "Daily Dig #14 · 67 m · 🟫⬜⬛🟦🟨🟫⬜",
    );
  });

  it("holds for any run: one line, seven squares, total within the maximum", () => {
    fc.assert(
      fc.property(runArb, (tiers) => {
        const text = buildRunShareText({ dayNumber: 1, rounds: toRounds(tiers) });
        expect(text).not.toContain("\n");
        expect([...(text.split(" · ")[2] ?? "")]).toHaveLength(7);
        const total = Number(/· (\d+) m ·/.exec(text)?.[1]);
        expect(total).toBeLessThanOrEqual(MAX_TOTAL_METRES);
      }),
    );
  });

  it("drops anything but the round, tier and metres", () => {
    const rounds = toShareRounds([{ round: 1, tier: "crumb", metres: 4, label: "cat" } as never]);
    expect(rounds[0]).toEqual({ round: 1, tier: "crumb", metres: 4 });
  });
});

describe("depths", () => {
  it("never decreases and a failed round stays at the previous depth", () => {
    fc.assert(
      fc.property(runArb, (tiers) => {
        const depths = cumulativeDepths(toRounds(tiers));
        depths.forEach((d, i) => {
          if (i > 0) expect(d).toBeGreaterThanOrEqual(depths[i - 1] ?? 0);
          if (tiers[i] === null && i > 0) expect(d).toBe(depths[i - 1]);
        });
      }),
    );
  });

  it("finds the best round, earliest on a tie, or none", () => {
    expect(bestRound(toRounds([null, "pebble", "relic", "relic"]))?.round).toBe(3);
    expect(bestRound(toRounds([null, null]))).toBeNull();
  });
});

describe("text helpers", () => {
  it("announces a result once in plain words", () => {
    expect(resultAnnouncement(sampleResult(1, "pebble", {}, 4))).toBe(
      "Pebble, 8 metres, total 12, Wormy Soil",
    );
    expect(resultAnnouncement(sampleResult(1, null))).toBe("Nothing dug up");
  });

  it("names the layer and depth for the shaft", () => {
    expect(shaftLabel(275)).toBe("Dug to 275 metres, Gem Pocket");
  });

  it("formats a countdown and never goes negative", () => {
    expect(formatCountdown(3 * 3600_000 + 5 * 60_000 + 9_000, 0)).toBe("3h 05m 09s");
    expect(formatCountdown(0, 5000)).toBe("0h 00m 00s");
  });

  it("repeats the same sequence for the same seed", () => {
    const a = seededRandom("2026-12-10");
    const b = seededRandom("2026-12-10");
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(seededRandom("x")()).not.toBe(seededRandom("y")());
  });
});
