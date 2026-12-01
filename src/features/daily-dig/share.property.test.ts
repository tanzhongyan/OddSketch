import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { site } from "~/shared/config/site";
import { type StratumId, stratumName } from "./rarity";
import { buildShareText } from "./share";

const STRATA_ORDER: readonly StratumId[] = [
  "lawn",
  "topsoil",
  "grave-row",
  "catacombs",
  "fossil",
  "core",
];

const EMOJI_MAP: Record<StratumId, string> = {
  lawn: "🟩",
  topsoil: "🟫",
  "grave-row": "🟫",
  catacombs: "⬛",
  fossil: "🦴",
  core: "🔥",
  fog: "🌫",
};

describe("Property 4: the share card has a fixed shape and takes no answer text", () => {
  const stratumArb = fc.constantFrom<StratumId>(
    "lawn",
    "topsoil",
    "grave-row",
    "catacombs",
    "fossil",
    "core",
    "fog",
  );

  const cardArb = fc.record({
    dayNumber: fc.integer({ min: 1, max: 10000 }),
    depth: fc.integer({ min: 0, max: 1000 }),
    stratum: stratumArb,
    url: fc.option(fc.webUrl(), { nil: undefined }),
  });

  it("returns exactly three lines with expected shape, emoji strip, and url", () => {
    fc.assert(
      fc.property(cardArb, ({ dayNumber, depth, stratum, url }) => {
        const text = buildShareText({ dayNumber, depth, stratum }, url);
        const lines = text.split("\n");
        expect(lines).toHaveLength(3);

        const expectedLine1 = `OddSketch #${dayNumber} ⛏ ${depth} m — ${stratumName(stratum)}`;
        expect(lines[0]).toBe(expectedLine1);
        expect(lines[0]).toMatch(/^OddSketch #\d+ ⛏ \d+ m — .+$/);

        if (stratum === "fog") {
          expect(lines[1]).toBe("🌫");
        } else {
          const idx = STRATA_ORDER.indexOf(stratum);
          const expectedStrip = STRATA_ORDER.slice(0, idx + 1)
            .map((s) => EMOJI_MAP[s])
            .join("");
          expect(lines[1]).toBe(expectedStrip);
        }

        expect(lines[2]).toBe(url ?? site.host);
      }),
      { numRuns: 1000 },
    );
  });
});
