import { THEMES } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import {
  buildThemeRows,
  filterThemesByQuery,
  groupScheduleByWeek,
  validateDailyOverride,
} from "./daily-helpers";

describe("daily schedule and themes view-models", () => {
  it("flags duplicate themes in override validation", () => {
    const ids = THEMES.slice(0, 7).map((t) => t.id);
    ids[1] = ids[0] ?? "";
    const errors = validateDailyOverride(ids);
    expect(errors.some((e) => e.includes("appears more than once"))).toBe(true);
  });

  it("filters themes by name or mood", () => {
    const spooky = filterThemesByQuery(THEMES, "spooky");
    expect(spooky.length).toBeGreaterThan(0);
    expect(
      spooky.every((t) => t.mood === "spooky" || t.prompt.toLowerCase().includes("spooky")),
    ).toBe(true);
  });

  it("groups schedule dates by UTC Monday week start", () => {
    const first7 = THEMES.slice(0, 7).map((t) => t.id);
    const groups = groupScheduleByWeek([
      { date: "2026-11-20", themeIds: first7, source: "rotation", played: true },
      { date: "2026-11-21", themeIds: first7, source: "rotation", played: false },
      { date: "2026-11-23", themeIds: first7, source: "rotation", played: false },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.weekStart).toBe("2026-11-16");
    expect(groups[1]?.weekStart).toBe("2026-11-23");
  });

  it("hides fail rate when a theme has fewer than 30 rounds", () => {
    const first = THEMES[0];
    const second = THEMES[1];
    if (!first || !second) throw new Error("Expected themes");
    const rows = buildThemeRows(
      [
        {
          themeId: first.id,
          rounds: 120,
          failRounds: 24,
          failRate: 0.2,
          timeoutShare: 0.05,
          classes: [],
        },
        {
          themeId: second.id,
          rounds: 15,
          failRounds: 5,
          failRate: 0.33,
          timeoutShare: 0.1,
          classes: [],
        },
      ],
      { mood: "all", use: "all", search: "", sort: "failRateDesc" },
    );
    const row1 = rows.find((r) => r.theme.id === first.id);
    const row2 = rows.find((r) => r.theme.id === second.id);
    expect(row1?.failRate).toBe(0.2);
    expect(row2?.failRate).toBeNull();
  });
});
