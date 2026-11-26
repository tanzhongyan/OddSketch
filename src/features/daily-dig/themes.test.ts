import { describe, expect, it } from "vitest";
import { CLASS_NAMES } from "./fixtures/class-names";
import {
  CREDIT_LINE,
  EXCLUDED_CLASSES,
  HAUNTED_WEEK,
  ROTATION,
  roomEligible,
  THEMES,
  themeById,
  WILDCARDS,
} from "./themes";

const known = new Set(CLASS_NAMES);
const rotationAt = (i: number): string => ROTATION[i] ?? "";

describe("theme catalogue", () => {
  it("ships 65 themes with unique ids", () => {
    expect(THEMES).toHaveLength(65);
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(65);
  });

  it("every theme has 5 to 12 distinct, non-excluded, known classes", () => {
    const excluded = new Set(EXCLUDED_CLASSES);
    for (const t of THEMES) {
      expect(t.classes.length, t.id).toBeGreaterThanOrEqual(5);
      expect(t.classes.length, t.id).toBeLessThanOrEqual(12);
      expect(new Set(t.classes).size, t.id).toBe(t.classes.length);
      for (const c of t.classes) {
        expect(excluded.has(c), `${t.id} ${c}`).toBe(false);
        expect(known.has(c), `${t.id} ${c}`).toBe(true);
      }
    }
  });

  it("the exclude list has 17 classes", () => {
    expect(EXCLUDED_CLASSES).toHaveLength(17);
  });

  it("the rotation has 30 distinct known themes", () => {
    expect(ROTATION).toHaveLength(30);
    expect(new Set(ROTATION).size).toBe(30);
    for (const id of ROTATION) expect(themeById(id), id).toBeDefined();
  });

  it("no two consecutive rotation days share a mood, wrap included", () => {
    for (let i = 0; i < 30; i++) {
      const a = themeById(rotationAt(i));
      const b = themeById(rotationAt((i + 1) % 30));
      expect(a?.mood, `day ${i + 1}`).not.toBe(b?.mood);
    }
  });

  it("no two rotation themes with the same id prefix are less than 3 days apart, wrap included", () => {
    const prefix = (id: string) => id.split("-")[0];
    for (let i = 0; i < 30; i++) {
      for (let j = i + 1; j < 30; j++) {
        if (prefix(rotationAt(i)) !== prefix(rotationAt(j))) continue;
        const gap = Math.min(j - i, 30 - (j - i));
        expect(gap, `${ROTATION[i]} day ${i + 1} vs day ${j + 1}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("haunted themes are spooky and wildcards exist", () => {
    expect(HAUNTED_WEEK).toHaveLength(7);
    expect(HAUNTED_WEEK).toEqual([
      "spk-storm",
      "spk-wings",
      "spk-bones",
      "spk-crawl",
      "spk-witch",
      "spk-place",
      "spk-trick",
    ]);
    for (const id of HAUNTED_WEEK) expect(id.startsWith("spk-")).toBe(true);
    expect(WILDCARDS).toEqual(["bdy-limbs", "shp-shapes", "shp-wiggle", "veh-jam"]);
    for (const id of WILDCARDS) expect(themeById(id), id).toBeDefined();
  });

  it("roomEligible refuses fewer than 8 classes for 3 or more players only", () => {
    const first = THEMES[0];
    if (!first) throw new Error("THEMES is empty");
    const small = { ...first, classes: first.classes.slice(0, 7) };
    expect(roomEligible(small, 2)).toBe(true);
    expect(roomEligible(small, 3)).toBe(false);
    expect(roomEligible({ ...small, classes: [...small.classes, "belt"] }, 3)).toBe(true);
  });

  it("spk-storm, spk-witch and spk-trick are eligible for 8 players", () => {
    for (const id of ["spk-storm", "spk-witch", "spk-trick"]) {
      const t = themeById(id);
      expect(t && roomEligible(t, 8), id).toBe(true);
    }
  });

  it("carries the credit line exactly", () => {
    expect(CREDIT_LINE).toBe("Quick, Draw! data CC BY 4.0");
  });
});
