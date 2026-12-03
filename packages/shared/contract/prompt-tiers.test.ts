import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CLASS_NAMES } from "./model-labels";
import { THEMES } from "./prompt-data";
import {
  CLASS_MIN_RECOGNISED_RATE,
  CREDIT_LINE,
  EXCLUDED_CLASSES,
  ROOM_CATEGORY_MIN_UNUSED,
  roomEligible,
  type Theme,
  TIER_METRES,
  TIER_ROOM_BONUS,
  type Tier,
  themeById,
  themeLabels,
  themesInPool,
  tierForRank,
  tierOf,
} from "./prompt-tiers";

const tiersFor = (n: number) => Array.from({ length: n }, (_, i) => tierForRank(i + 1, n));

describe("tier tables", () => {
  it("holds the six depths and room bonuses", () => {
    expect(Object.values(TIER_METRES)).toEqual([4, 8, 15, 28, 45, 70]);
    expect(Object.values(TIER_ROOM_BONUS)).toEqual([0, 40, 80, 120, 160, 200]);
  });

  it("holds the room and pipeline thresholds", () => {
    expect(ROOM_CATEGORY_MIN_UNUSED).toBe(3);
    expect(CLASS_MIN_RECOGNISED_RATE).toBe(0.8);
  });

  it("exports the credit line", () => {
    expect(CREDIT_LINE).toBe("Quick, Draw! data CC BY 4.0");
  });
});

describe("tierForRank", () => {
  it("gives the worked examples", () => {
    expect(tiersFor(5)).toEqual([1, 2, 3, 4, 6]);
    expect(tiersFor(8)).toEqual([1, 1, 2, 3, 3, 4, 5, 6]);
    expect(tiersFor(12)).toEqual([1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6]);
  });

  it.each([
    [0, 8],
    [9, 8],
    [1.5, 8],
    [1, 4],
    [Number.NaN, 8],
  ])("throws for rank %s of %s", (rank, n) => {
    expect(() => tierForRank(rank, n)).toThrow(RangeError);
  });
});

describe("prompt data", () => {
  const known = new Set(CLASS_NAMES);
  const excluded = new Set(EXCLUDED_CLASSES);

  it("has unique theme ids", () => {
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
  });

  it("holds 120 themes: 100 main, 16 spooky and 4 wildcard", () => {
    expect(THEMES).toHaveLength(120);
    expect(themesInPool("main")).toHaveLength(100);
    expect(themesInPool("spooky")).toHaveLength(16);
    expect(themesInPool("wildcard").map((t) => t.id)).toEqual([
      "bdy-limbs",
      "shp-shapes",
      "shp-wiggle",
      "veh-jam",
    ]);
  });

  it("sorts each pool by id", () => {
    const ids = themesInPool("main").map((t) => t.id);
    expect(ids).toEqual([...ids].sort());
  });

  it.each(THEMES.map((t) => [t.id, t] as const))(
    "%s has 5 to 12 distinct, usable classes",
    (_, theme) => {
      const labels = themeLabels(theme);
      expect(labels.length).toBeGreaterThanOrEqual(5);
      expect(labels.length).toBeLessThanOrEqual(12);
      expect(new Set(labels).size).toBe(labels.length);
      for (const label of labels) {
        expect(known.has(label), label).toBe(true);
        expect(excluded.has(label), label).toBe(false);
      }
    },
  );

  it("excludes 17 known classes and places every one of the other 328 in a theme", () => {
    expect(EXCLUDED_CLASSES).toHaveLength(17);
    for (const label of EXCLUDED_CLASSES) expect(known.has(label), label).toBe(true);
    const used = new Set(THEMES.flatMap(themeLabels));
    const usable = CLASS_NAMES.filter((c) => !excluded.has(c));
    expect(usable).toHaveLength(328);
    expect(usable.filter((c) => !used.has(c))).toEqual([]);
  });

  it("stores the tier of the rule at every rank: Crumb first, Moonstone last, never falling", () => {
    for (const theme of THEMES) {
      const tiers = theme.classes.map((c) => c.tier);
      expect(tiers, theme.id).toEqual(tiersFor(tiers.length));
      expect(tiers[0]).toBe(1);
      expect(tiers.at(-1)).toBe(6);
    }
  });

  it("gives one class different tiers in two themes", () => {
    const seen = new Map<string, Set<Tier>>();
    for (const theme of THEMES) {
      for (const c of theme.classes)
        seen.set(c.label, (seen.get(c.label) ?? new Set()).add(c.tier));
    }
    expect([...seen.values()].some((tiers) => tiers.size > 1)).toBe(true);
  });
});

describe("lookups", () => {
  it("tierOf reads the stored tier and is null for an unknown theme or label", () => {
    expect(tierOf("spk-storm", "lightning")).toBe(1);
    expect(tierOf("spk-storm", "tree")).toBe(4);
    expect(tierOf("spk-storm", "cat")).toBeNull();
    expect(tierOf("no-such-theme", "moon")).toBeNull();
  });

  it("themeById finds a theme and is undefined for an unknown id", () => {
    expect(themeById("ani-barn")?.prompt).toBe("Down on the farm");
    expect(themeById("nope")).toBeUndefined();
  });

  it("roomEligible refuses a 7-class theme for 3 players and allows it for 2", () => {
    const seven = themeById("fud-fast") as Theme;
    expect(seven.classes).toHaveLength(7);
    expect(roomEligible(seven, 3)).toBe(false);
    expect(roomEligible(seven, 2)).toBe(true);
    expect(roomEligible(themeById("ani-barn") as Theme, 8)).toBe(true);
  });
});

describe("purity", () => {
  it.each(["prompt-tiers.ts", "prompt-data.ts"])("%s reads no file, database or clock", (file) => {
    const source = readFileSync(path.join(import.meta.dirname, file), "utf8");
    expect(source).not.toMatch(/node:fs|drizzle-orm|Date\.now|new Date\(/);
  });
});
