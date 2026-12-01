import { TIER_METRES, type Tier } from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { LAYERS, layerOf } from "./layers";
import { buildShareCard, buildShareText, FAIL_SQUARE, TIER_SQUARE } from "./share";

const ALLOWED_SQUARES = new Set<string>([...Object.values(TIER_SQUARE), FAIL_SQUARE]);

const tierArb = fc.option(fc.constantFrom<Tier>(1, 2, 3, 4, 5, 6), { nil: null });
const roundsArb = fc.array(tierArb, { minLength: 7, maxLength: 7 }).map((tiers) =>
  tiers.map((tier) => ({
    tier,
    metres: tier === null ? 0 : TIER_METRES[tier],
  })),
);

function collectStrings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(collectStrings);
  if (value !== null && typeof value === "object") {
    return Object.values(value).flatMap(collectStrings);
  }
  return [];
}

describe("Property 6: the share text and card have a fixed shape and take no answer text", () => {
  const inputArb = fc.record({
    dayNumber: fc.integer({ min: 1, max: 10_000 }),
    date: fc.constantFrom("2026-12-04", "2027-01-15", "2028-02-29"),
    rounds: roundsArb,
    variant: fc.constantFrom<"light" | "dark">("light", "dark"),
    url: fc.webUrl(),
    accountName: fc.option(fc.string({ minLength: 1, maxLength: 32 }), { nil: undefined }),
  });

  it("buildShareText matches the exact one-line shape with 7 tier squares in round order", () => {
    fc.assert(
      fc.property(inputArb, ({ dayNumber, rounds }) => {
        const text = buildShareText({ dayNumber, rounds });
        const expectedTotal = rounds.reduce((sum, round) => sum + round.metres, 0);
        const match = /^OddSketch Daily Dig #(\d+) · (\d+) m · (.+)$/.exec(text);
        expect(match).not.toBeNull();
        expect(Number(match?.[1])).toBe(dayNumber);
        expect(Number(match?.[2])).toBe(expectedTotal);

        const strip = [...(match?.[3] ?? "")];
        expect(strip).toHaveLength(7);
        for (const sq of strip) {
          expect(ALLOWED_SQUARES.has(sq)).toBe(true);
        }
        const expectedStrip = rounds.map((r) =>
          r.tier === null ? FAIL_SQUARE : TIER_SQUARE[r.tier],
        );
        expect(strip).toEqual(expectedStrip);
      }),
      { numRuns: 300 },
    );
  });

  it("buildShareCard holds only the allowed strings and never leaks answer fields", () => {
    fc.assert(
      fc.property(inputArb, ({ dayNumber, date, rounds, variant, url, accountName }) => {
        const pollutedRounds = rounds.map((r, i) => ({
          ...r,
          label: `secret-label-${i}`,
          themeId: `secret-theme-${i}`,
          prompt: `secret-prompt-${i}`,
        }));
        const card = buildShareCard({
          dayNumber,
          date,
          rounds: pollutedRounds,
          variant,
          url,
          ...(accountName !== undefined ? { accountName } : {}),
        });
        const expectedTotal = rounds.reduce((sum, round) => sum + round.metres, 0);
        const expectedLayer =
          LAYERS.find((layer) => layer.id === layerOf(expectedTotal))?.name ?? "";

        const allowedStrings = new Set<string>([
          variant,
          `OddSketch Daily Dig #${dayNumber}`,
          date,
          expectedLayer,
          `Reached ${expectedLayer}`,
          url,
          ...(accountName !== undefined ? [accountName] : []),
        ]);

        const parsed: unknown = JSON.parse(JSON.stringify(card));
        for (const str of collectStrings(parsed)) {
          expect(allowedStrings.has(str)).toBe(true);
        }
      }),
      { numRuns: 300 },
    );
  });
});
