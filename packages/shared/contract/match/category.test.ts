import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ROOM_CATEGORY_MIN_UNUSED } from "../prompt-tiers";
import { nextCategory, pickNextTheme, poolProblem, unusedClasses } from "./category";
import type { RoomTheme } from "./room-themes";

const theme = (id: string, labels: string[]): RoomTheme => ({
  id,
  prompt: `Prompt ${id}`,
  classes: labels.map((label) => ({ label, tier: 1 })),
});

const garden = theme("garden", ["flower", "bush", "snail", "tree", "rake"]);
const kitchen = theme("kitchen", ["cup", "fork", "spoon", "knife", "tree"]);
const big = theme("big", ["a", "b", "c", "d", "e", "f", "g", "h"]);
const first = () => 0;

describe("unusedClasses", () => {
  it("drops tombstones, from any theme, in rank order", () => {
    expect(unusedClasses(garden, ["tree", "bush", "cup"])).toEqual(["flower", "snail", "rake"]);
  });
});

describe("pickNextTheme", () => {
  it("prefers a theme not used this match and never offers one under the minimum", () => {
    expect(ROOM_CATEGORY_MIN_UNUSED).toBe(3);
    expect(pickNextTheme([garden, kitchen], ["garden"], [], first)?.id).toBe("kitchen");
    expect(pickNextTheme([garden, kitchen], [], ["cup", "fork", "spoon"], first)?.id).toBe(
      "garden",
    );
  });

  it("does not repeat the last theme while another qualifies, and reuses one only when it must", () => {
    expect(pickNextTheme([garden, kitchen], ["garden", "kitchen"], [], first)?.id).toBe("garden");
    expect(pickNextTheme([garden, kitchen], ["kitchen", "garden"], [], first)?.id).toBe("kitchen");
    expect(pickNextTheme([garden], ["garden"], [], first)?.id).toBe("garden");
  });

  it("returns null when no theme qualifies", () => {
    expect(pickNextTheme([garden], [], ["flower", "bush", "snail"], first)).toBeNull();
    expect(pickNextTheme([], [], [], first)).toBeNull();
  });
});

describe("nextCategory", () => {
  it("keeps the current theme while it has enough unused classes", () => {
    const state = { themeId: "garden", usedThemeIds: ["garden"], tombstones: ["flower", "bush"] };
    expect(nextCategory(state, [garden, kitchen], first)).toEqual({ kind: "keep", theme: garden });
  });

  it("moves on with category_change when the current theme runs low", () => {
    const state = {
      themeId: "garden",
      usedThemeIds: ["garden"],
      tombstones: ["flower", "bush", "snail"],
    };
    expect(nextCategory(state, [garden, kitchen], first)).toEqual({
      kind: "category_change",
      theme: kitchen,
    });
  });

  it("picks a first theme and reports exhaustion without throwing", () => {
    expect(
      nextCategory({ themeId: null, usedThemeIds: [], tombstones: [] }, [garden], first),
    ).toEqual({ kind: "category_change", theme: garden });
    const dry = {
      themeId: "garden",
      usedThemeIds: ["garden"],
      tombstones: garden.classes.map((c) => c.label),
    };
    expect(nextCategory(dry, [garden], first)).toEqual({ kind: "exhausted" });
  });

  it("P7: offers a pool theme with enough unused classes and no tombstone, or exhaustion", () => {
    const labels = fc.uniqueArray(fc.constantFrom(..."abcdefghijkl".split("")), {
      minLength: 5,
      maxLength: 12,
    });
    fc.assert(
      fc.property(
        fc.array(labels, { minLength: 1, maxLength: 5 }),
        fc.uniqueArray(fc.constantFrom(..."abcdefghijkl".split("")), { maxLength: 12 }),
        fc.option(fc.nat(4)),
        fc.double({ min: 0, max: 0.999_999, noNaN: true }),
        (lists, tombstones, currentIndex, r) => {
          const pool = lists.map((list, i) => theme(`t${i}`, list));
          const themeId = currentIndex === null ? null : (pool[currentIndex]?.id ?? null);
          const step = nextCategory(
            { themeId, usedThemeIds: themeId ? [themeId] : [], tombstones },
            pool,
            () => r,
          );
          const qualifies = (t: RoomTheme) =>
            unusedClasses(t, tombstones).length >= ROOM_CATEGORY_MIN_UNUSED;
          if (step.kind === "exhausted") {
            expect(pool.some(qualifies)).toBe(false);
            return;
          }
          expect(pool).toContain(step.theme);
          expect(qualifies(step.theme)).toBe(true);
          expect(unusedClasses(step.theme, tombstones).some((l) => tombstones.includes(l))).toBe(
            false,
          );
        },
      ),
    );
  });
});

describe("poolProblem", () => {
  it("refuses a pool with no playable theme, and small themes only for 3 or more players", () => {
    expect(poolProblem([garden], 2)).toBeNull();
    expect(poolProblem([garden], 3)).toBe("pool_too_small");
    expect(poolProblem([garden, big], 3)).toBeNull();
    expect(poolProblem([], 2)).toBe("pool_too_small");
  });
});
