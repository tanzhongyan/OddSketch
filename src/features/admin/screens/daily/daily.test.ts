import { THEMES, type Theme, themeLabels } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import {
  buildMonthGrid,
  buildThemeRows,
  DAILY_ELIGIBLE_THEMES,
  filterThemesByQuery,
  groupScheduleByWeek,
  type ThemeFailRateRow,
  validateDailyOverride,
} from "./daily-helpers";

function sharedLabelCount(a: Theme, b: Theme): number {
  const labels = new Set(themeLabels(a));
  return themeLabels(b).filter((l) => labels.has(l)).length;
}

/** Picks 7 theme ids whose pairs share at most 2 labels and that have at most 3 hard themes. */
function pickValidSevenIds(): string[] {
  const chosen: Theme[] = [];
  for (const theme of THEMES) {
    if (chosen.length === 7) break;
    if (chosen.some((c) => sharedLabelCount(c, theme) > 2)) continue;
    if (theme.difficulty === "hard" && chosen.filter((c) => c.difficulty === "hard").length >= 3) {
      continue;
    }
    chosen.push(theme);
  }
  if (chosen.length !== 7) throw new Error("Could not pick 7 compatible themes");
  return chosen.map((t) => t.id);
}

const DAY = (date: string) => ({
  date,
  themeIds: [] as string[],
  source: "rotation" as const,
  played: false,
});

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

describe("validateDailyOverride limits", () => {
  it("asks for exactly 7 themes, short or long", () => {
    const ids = pickValidSevenIds();
    expect(validateDailyOverride(ids.slice(0, 6))).toEqual(["Pick 7 themes (currently 6)."]);
    expect(validateDailyOverride([...ids, "extra-theme"])).toEqual([
      "Pick 7 themes (currently 8).",
    ]);
    expect(validateDailyOverride([])).toEqual(["Pick 7 themes (currently 0)."]);
  });

  it("reports an unknown id and skips the pair checks", () => {
    const ids = pickValidSevenIds();
    ids[2] = "no-such-theme";
    expect(validateDailyOverride(ids)).toEqual(["Unknown theme: no-such-theme"]);
  });

  it("accepts a set of 7 themes that share at most 2 classes per pair and at most 3 hard ones", () => {
    expect(validateDailyOverride(pickValidSevenIds())).toEqual([]);
  });

  it("names the two themes and the shared classes when a pair shares more than 2", () => {
    const pair = (() => {
      for (const a of THEMES) {
        for (const b of THEMES) {
          if (a.id !== b.id && sharedLabelCount(a, b) > 2) return [a, b] as const;
        }
      }
      throw new Error("Fixture needs a theme pair sharing more than 2 classes");
    })();
    const [a, b] = pair;
    const others = THEMES.filter((t) => t.id !== a.id && t.id !== b.id).slice(0, 5);
    const ids = [a.id, b.id, ...others.map((t) => t.id)];
    const labelsA = new Set(themeLabels(a));
    const shared = themeLabels(b)
      .filter((l) => labelsA.has(l))
      .sort();
    expect(validateDailyOverride(ids)).toContain(
      `Themes "${a.prompt}" (${a.id}) and "${b.prompt}" (${b.id}) share ${shared.length} classes: ${shared.join(", ")}`,
    );
  });

  it("rejects a fourth hard theme and accepts exactly three", () => {
    const hard = THEMES.filter((t) => t.difficulty === "hard");
    const easy = THEMES.filter((t) => t.difficulty !== "hard");
    const four = hard.slice(0, 4);
    const fourIds = [...four, ...easy.slice(0, 3)].map((t) => t.id);
    const hardErrors = validateDailyOverride(fourIds).filter((e) => e.includes("hard themes"));
    expect(hardErrors).toEqual([
      `At most 3 hard themes allowed; got 4: ${four.map((t) => `"${t.prompt}" (${t.id})`).join(", ")}`,
    ]);

    const threeIds = [...hard.slice(0, 3), ...easy.slice(0, 4)].map((t) => t.id);
    expect(validateDailyOverride(threeIds).some((e) => e.includes("hard themes"))).toBe(false);
  });
});

describe("filterThemesByQuery", () => {
  it("returns a copy of every theme for an empty or blank query", () => {
    const all = filterThemesByQuery(THEMES, "   ");
    expect(all).toEqual([...THEMES]);
    expect(all).not.toBe(THEMES);
  });

  it("matches the theme id case-insensitively and returns nothing for no match", () => {
    const target = THEMES[5];
    if (!target) throw new Error("Expected a theme");
    expect(filterThemesByQuery(THEMES, target.id.toUpperCase())).toContainEqual(target);
    expect(filterThemesByQuery(THEMES, "zzz-no-such-theme")).toEqual([]);
  });
});

describe("groupScheduleByWeek edges", () => {
  it("returns no weeks for an empty schedule", () => {
    expect(groupScheduleByWeek([])).toEqual([]);
  });

  it("puts a Sunday in the Monday-start week that ends on it, and keeps input order within a week", () => {
    const groups = groupScheduleByWeek([
      DAY("2026-11-22"), // Sunday
      DAY("2026-11-16"), // Monday
      DAY("2026-11-18"), // Wednesday
    ]);
    expect(groups.map((g) => g.weekStart)).toEqual(["2026-11-16"]);
    expect(groups[0]?.days.map((d) => d.date)).toEqual(["2026-11-22", "2026-11-16", "2026-11-18"]);
  });
});

describe("buildMonthGrid", () => {
  it("pads November 2026 from Monday with October days and fills 6 weeks", () => {
    const cells = buildMonthGrid("2026-11", new Map());
    expect(cells).toHaveLength(42);
    expect(cells[0]).toEqual({ date: "2026-10-26", inMonth: false, day: null });
    expect(cells[6]).toEqual({ date: "2026-11-01", inMonth: true, day: null });
    expect(cells[41]).toEqual({ date: "2026-12-06", inMonth: false, day: null });
  });

  it("adds no padding when the month starts on a Monday and has exactly 4 weeks", () => {
    const cells = buildMonthGrid("2027-02", new Map());
    expect(cells).toHaveLength(28);
    expect(cells[0]).toEqual({ date: "2027-02-01", inMonth: true, day: null });
    expect(cells[27]?.date).toBe("2027-02-28");
  });

  it("attaches the scheduled day to its cell and leaves the others null", () => {
    const sunday = DAY("2026-11-22");
    const cells = buildMonthGrid("2026-11", new Map([[sunday.date, sunday]]));
    expect(cells[27]).toEqual({ date: "2026-11-22", inMonth: true, day: sunday });
    expect(cells.filter((c) => c.day !== null)).toHaveLength(1);
  });
});

describe("buildThemeRows sorting, filtering and thresholds", () => {
  const [a, b, c, d] = [THEMES[0], THEMES[1], THEMES[2], THEMES[3]];
  if (!a || !b || !c || !d) throw new Error("Expected four themes");
  const rates: ThemeFailRateRow[] = [
    {
      themeId: a.id,
      rounds: 40,
      failRounds: 20,
      failRate: 0.5,
      timeoutShare: 0.1,
      classes: [{ label: "x", confirmed: 3 }],
    },
    // exactly 30 rounds: the boundary is included
    { themeId: b.id, rounds: 30, failRounds: 3, failRate: 0.1, timeoutShare: 0.2, classes: [] },
    // 29 rounds: below the threshold, so rate and timeout share are hidden
    { themeId: c.id, rounds: 29, failRounds: 26, failRate: 0.9, timeoutShare: 0.9, classes: [] },
  ];
  const noOptions = { mood: "all", use: "all", search: "" } as const;
  const byPrompt = (x: Theme, y: Theme) => x.prompt.localeCompare(y.prompt);

  it("shows fail rate only at 30 or more rounds and maps class confirmations", () => {
    const rows = buildThemeRows(rates, { ...noOptions, sort: "nameAsc" });
    const rowA = rows.find((r) => r.theme.id === a.id);
    const rowB = rows.find((r) => r.theme.id === b.id);
    const rowC = rows.find((r) => r.theme.id === c.id);
    const rowD = rows.find((r) => r.theme.id === d.id);
    expect(rowA).toMatchObject({ rounds: 40, failRounds: 20, failRate: 0.5, timeoutShare: 0.1 });
    expect(rowA?.confirmedByLabel.get("x")).toBe(3);
    expect(rowB).toMatchObject({ failRate: 0.1, timeoutShare: 0.2 });
    expect(rowC).toMatchObject({ rounds: 29, failRounds: 26, failRate: null, timeoutShare: null });
    expect(rowD).toMatchObject({ rounds: 0, failRounds: 0, failRate: null, timeoutShare: null });
    expect(rowD?.confirmedByLabel.size).toBe(0);
  });

  it("sorts by fail rate descending with unknown rates last, ties by prompt", () => {
    const rows = buildThemeRows(rates, { ...noOptions, sort: "failRateDesc" });
    const unrated = THEMES.filter((t) => t !== a && t !== b)
      .sort(byPrompt)
      .map((t) => t.id);
    expect(rows.map((r) => r.theme.id)).toEqual([a.id, b.id, ...unrated]);
  });

  it("sorts by fail rate ascending with unknown rates still last", () => {
    const rows = buildThemeRows(rates, { ...noOptions, sort: "failRateAsc" });
    const unrated = THEMES.filter((t) => t !== a && t !== b)
      .sort(byPrompt)
      .map((t) => t.id);
    expect(rows.map((r) => r.theme.id)).toEqual([b.id, a.id, ...unrated]);
  });

  it("breaks equal fail rates by prompt in both rate directions", () => {
    const row = (themeId: string): ThemeFailRateRow => ({
      themeId,
      rounds: 40,
      failRounds: 20,
      failRate: 0.5,
      timeoutShare: 0,
      classes: [],
    });
    const tied = [row(a.id), row(b.id)];
    const expected = [a, b].sort(byPrompt).map((t) => t.id);
    expect(
      buildThemeRows(tied, { ...noOptions, sort: "failRateDesc" })
        .slice(0, 2)
        .map((r) => r.theme.id),
    ).toEqual(expected);
    expect(
      buildThemeRows(tied, { ...noOptions, sort: "failRateAsc" })
        .slice(0, 2)
        .map((r) => r.theme.id),
    ).toEqual(expected);
  });

  it("sorts by name in both directions", () => {
    const asc = buildThemeRows([], { ...noOptions, sort: "nameAsc" })
      .map((r) => r.theme.prompt)
      .slice(0, 4);
    expect(asc).toEqual(
      [...THEMES]
        .sort(byPrompt)
        .slice(0, 4)
        .map((t) => t.prompt),
    );
    const desc = buildThemeRows([], { ...noOptions, sort: "nameDesc" })
      .map((r) => r.theme.prompt)
      .slice(0, 4);
    expect(desc).toEqual(
      [...THEMES]
        .sort(byPrompt)
        .reverse()
        .slice(0, 4)
        .map((t) => t.prompt),
    );
  });

  it("filters by mood, use and search text", () => {
    const mood = a.mood;
    const byMood = buildThemeRows([], { mood, use: "all", search: "", sort: "nameAsc" });
    expect(byMood).toHaveLength(THEMES.filter((t) => t.mood === mood).length);
    expect(byMood.every((r) => r.theme.mood === mood)).toBe(true);

    const dailyOnly = buildThemeRows([], { ...noOptions, use: "D", sort: "nameAsc" });
    expect(dailyOnly).toHaveLength(THEMES.filter((t) => t.use === "D").length);
    expect(dailyOnly.every((r) => r.theme.use === "D")).toBe(true);

    const bothUses = buildThemeRows([], { ...noOptions, use: "DG", sort: "nameAsc" });
    expect(bothUses.every((r) => r.theme.use === "DG")).toBe(true);

    const bySearch = buildThemeRows([], {
      mood: "all",
      use: "all",
      search: `  ${a.id.toUpperCase()}  `,
      sort: "nameAsc",
    });
    expect(bySearch.map((r) => r.theme.id)).toContain(a.id);
    const q = a.id.toLowerCase();
    expect(
      bySearch.every(
        (r) =>
          r.theme.id.toLowerCase().includes(q) ||
          r.theme.prompt.toLowerCase().includes(q) ||
          r.theme.mood.toLowerCase().includes(q),
      ),
    ).toBe(true);
  });

  it("keeps the daily-eligible list to Daily and Daily-and-Ghost themes", () => {
    expect(DAILY_ELIGIBLE_THEMES.every((t) => t.use === "D" || t.use === "DG")).toBe(true);
    expect(DAILY_ELIGIBLE_THEMES).toHaveLength(
      THEMES.filter((t) => t.use === "D" || t.use === "DG").length,
    );
  });
});

describe("buildThemeRows puts rated themes before unrated ones in both rate directions", () => {
  // Every third theme gets 40 rounds and a rate from 0.0 to 0.9. The rest have no stats.
  const rates: ThemeFailRateRow[] = THEMES.filter((_, i) => i % 3 === 0).map((t, i) => ({
    themeId: t.id,
    rounds: 40,
    failRounds: 0,
    failRate: (i % 10) / 10,
    timeoutShare: 0,
    classes: [],
  }));
  const ratedCount = rates.length;
  const noOptions = { mood: "all", use: "all", search: "" } as const;

  it.each([["failRateAsc"], ["failRateDesc"]] as const)(
    "%s: every rated row comes first, in rate order, then unrated rows",
    (sort) => {
      const rows = buildThemeRows(rates, { ...noOptions, sort });
      const head = rows.slice(0, ratedCount);
      const tail = rows.slice(ratedCount);
      expect(head.every((r) => r.failRate !== null)).toBe(true);
      expect(tail.every((r) => r.failRate === null)).toBe(true);
      const rateSeq = head.map((r) => r.failRate ?? NaN);
      const sorted = [...rateSeq].sort((x, y) => (sort === "failRateAsc" ? x - y : y - x));
      expect(rateSeq).toEqual(sorted);
    },
  );
});
