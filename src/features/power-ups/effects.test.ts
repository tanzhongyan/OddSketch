import { EXTRA_TIME_MS, type PowerUpOffer, type ThemeClass } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { costOf, DAILY_ROUND_MS, hintRows, peekClassOf, roundMsAfter } from "./effects";

const SAMPLE_CLASSES: readonly ThemeClass[] = [
  { label: "cat", tier: 1 },
  { label: "dog", tier: 2 },
  { label: "owl", tier: 4 },
  { label: "bat", tier: 4 },
  { label: "dragon", tier: 6 },
  { label: "spider", tier: 6 },
];

describe("peekClassOf", () => {
  it("picks the highest-tier class and breaks ties by earlier theme order", () => {
    expect(peekClassOf(SAMPLE_CLASSES)).toBe("dragon");
  });

  it("skips tombstoned classes and falls back to the next highest untombstoned tier", () => {
    expect(peekClassOf(SAMPLE_CLASSES, new Set(["dragon"]))).toBe("spider");
    expect(peekClassOf(SAMPLE_CLASSES, new Set(["dragon", "spider"]))).toBe("owl");
    expect(peekClassOf(SAMPLE_CLASSES, new Set(["dragon", "spider", "owl"]))).toBe("bat");
  });

  it("returns null when no class is left", () => {
    expect(peekClassOf([])).toBeNull();
    expect(peekClassOf(SAMPLE_CLASSES, new Set(SAMPLE_CLASSES.map((c) => c.label)))).toBeNull();
  });
});

describe("hintRows", () => {
  it("lists every class deepest first with tier name, metres, and tombstone status", () => {
    const rows = hintRows(SAMPLE_CLASSES, new Set(["dragon", "cat"]));
    expect(rows).toEqual([
      { label: "dragon", tier: 6, tierName: "Moonstone", metres: 70, used: true },
      { label: "spider", tier: 6, tierName: "Moonstone", metres: 70, used: false },
      { label: "owl", tier: 4, tierName: "Crystal", metres: 28, used: false },
      { label: "bat", tier: 4, tierName: "Crystal", metres: 28, used: false },
      { label: "dog", tier: 2, tierName: "Pebble", metres: 8, used: false },
      { label: "cat", tier: 1, tierName: "Crumb", metres: 4, used: true },
    ]);
  });

  it("does not mutate the input array", () => {
    const input = [...SAMPLE_CLASSES];
    hintRows(input);
    expect(input).toEqual(SAMPLE_CLASSES);
  });
});

describe("roundMsAfter", () => {
  it("returns ROUND_MS + EXTRA_TIME_MS for extra_time and ROUND_MS for others", () => {
    expect(roundMsAfter("extra_time")).toBe(DAILY_ROUND_MS + EXTRA_TIME_MS);
    expect(roundMsAfter("peek")).toBe(DAILY_ROUND_MS);
    expect(roundMsAfter("hint")).toBe(DAILY_ROUND_MS);
  });
});

describe("costOf", () => {
  const baseOffer: PowerUpOffer = {
    id: "peek",
    name: "Peek",
    effect: "See how real people drew the deepest answer.",
    modes: ["ranked", "practice", "room"],
    pricePoints: 150,
    held: 0,
    freeToday: 0,
  };

  it("picks free first, then held, then points", () => {
    expect(costOf({ ...baseOffer, freeToday: 2, held: 3 })).toEqual({ kind: "free" });
    expect(costOf({ ...baseOffer, freeToday: 0, held: 3 })).toEqual({ kind: "held", held: 3 });
    expect(costOf({ ...baseOffer, freeToday: 0, held: 0 })).toEqual({
      kind: "points",
      price: 150,
    });
  });
});
