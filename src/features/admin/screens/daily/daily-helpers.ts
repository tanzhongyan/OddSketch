import {
  type Mood,
  type RouteOutput,
  type ScheduleDay,
  THEMES,
  type Theme,
  themeById,
  themeLabels,
} from "@repo/shared/contract";

export type ThemeFailRateRow = RouteOutput<"admin.themeFailRates">[number];

export const MIN_ROUNDS_FOR_RATE = 30;
const MAX_SHARED_CLASSES = 2;
const MAX_HARD_THEMES = 3;

export const DAILY_ELIGIBLE_THEMES: readonly Theme[] = THEMES.filter(
  (t) => t.use === "D" || t.use === "DG",
);

export const THEME_MOODS: readonly Mood[] = ["spooky", "cosy", "silly", "trivia", "shapes"];

/** Pure: checks daily-dig's override rules and returns human-readable errors naming themes and shared classes. */
export function validateDailyOverride(themeIds: readonly string[]): string[] {
  const errors: string[] = [];
  if (themeIds.length !== 7) {
    errors.push(`Pick 7 themes (currently ${themeIds.length}).`);
    return errors;
  }

  const resolved: Theme[] = [];
  for (const id of themeIds) {
    const theme = themeById(id);
    if (!theme) {
      errors.push(`Unknown theme: ${id}`);
    } else {
      resolved.push(theme);
    }
  }
  if (resolved.length !== 7) return errors;

  const labelSets = resolved.map((t) => new Set(themeLabels(t)));
  for (let i = 0; i < resolved.length; i += 1) {
    for (let j = i + 1; j < resolved.length; j += 1) {
      const a = resolved[i];
      const b = resolved[j];
      const setA = labelSets[i];
      const setB = labelSets[j];
      if (!a || !b || !setA || !setB) continue;
      if (a.id === b.id) {
        errors.push(`Theme "${a.prompt}" (${a.id}) appears more than once.`);
        continue;
      }
      const shared = [...setA].filter((label) => setB.has(label)).sort();
      if (shared.length > MAX_SHARED_CLASSES) {
        errors.push(
          `Themes "${a.prompt}" (${a.id}) and "${b.prompt}" (${b.id}) share ${shared.length} classes: ${shared.join(", ")}`,
        );
      }
    }
  }

  const hard = resolved.filter((t) => t.difficulty === "hard");
  if (hard.length > MAX_HARD_THEMES) {
    const names = hard.map((t) => `"${t.prompt}" (${t.id})`).join(", ");
    errors.push(`At most ${MAX_HARD_THEMES} hard themes allowed; got ${hard.length}: ${names}`);
  }

  return errors;
}

/** Pure: filters daily-eligible themes by prompt, id, or mood search text. */
export function filterThemesByQuery(themes: readonly Theme[], query: string): Theme[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...themes];
  return themes.filter(
    (t) =>
      t.prompt.toLowerCase().includes(q) ||
      t.id.toLowerCase().includes(q) ||
      t.mood.toLowerCase().includes(q),
  );
}

/** Pure: groups ScheduleDay items by Monday-start UTC week key (`YYYY-MM-DD`). */
export function groupScheduleByWeek(
  days: readonly ScheduleDay[],
): Array<{ weekStart: string; days: ScheduleDay[] }> {
  const map = new Map<string, ScheduleDay[]>();
  for (const day of days) {
    const d = new Date(`${day.date}T00:00:00.000Z`);
    const weekday = (d.getUTCDay() + 6) % 7; // Monday = 0
    const monday = new Date(d.getTime() - weekday * 86_400_000).toISOString().slice(0, 10);
    const list = map.get(monday) ?? [];
    list.push(day);
    map.set(monday, list);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, weekDays]) => ({ weekStart, days: weekDays }));
}

/** Pure: builds a 7-column calendar matrix (Monday..Sunday) for a YYYY-MM month. */
export function buildMonthGrid(
  month: string,
  daysByDate: ReadonlyMap<string, ScheduleDay>,
): Array<{ date: string; inMonth: boolean; day: ScheduleDay | null }> {
  const [yearStr, monthStr] = month.split("-");
  const year = Number(yearStr);
  const monthIdx = Number(monthStr) - 1;
  const first = new Date(Date.UTC(year, monthIdx, 1));
  const last = new Date(Date.UTC(year, monthIdx + 1, 0));
  const startPad = (first.getUTCDay() + 6) % 7;
  const totalDays = last.getUTCDate();
  const totalCells = Math.ceil((startPad + totalDays) / 7) * 7;

  const cells: Array<{ date: string; inMonth: boolean; day: ScheduleDay | null }> = [];
  for (let i = 0; i < totalCells; i += 1) {
    const dateObj = new Date(Date.UTC(year, monthIdx, 1 - startPad + i));
    const date = dateObj.toISOString().slice(0, 10);
    const inMonth = dateObj.getUTCMonth() === monthIdx;
    cells.push({ date, inMonth, day: daysByDate.get(date) ?? null });
  }
  return cells;
}

export interface MergedThemeRow {
  theme: Theme;
  rounds: number;
  failRounds: number;
  failRate: number | null;
  timeoutShare: number | null;
  confirmedByLabel: ReadonlyMap<string, number>;
}

export type ThemeSort = "failRateDesc" | "failRateAsc" | "nameAsc" | "nameDesc";

/** Pure: merges static prompt themes with live fail-rate metrics, filtering and sorting cleanly. */
export function buildThemeRows(
  rates: readonly ThemeFailRateRow[],
  options: {
    mood: Mood | "all";
    use: "all" | "D" | "DG";
    search: string;
    sort: ThemeSort;
  },
): MergedThemeRow[] {
  const rateById = new Map(rates.map((r) => [r.themeId, r]));
  const q = options.search.trim().toLowerCase();

  const merged: MergedThemeRow[] = THEMES.filter((theme) => {
    if (options.mood !== "all" && theme.mood !== options.mood) return false;
    if (options.use !== "all" && theme.use !== options.use) return false;
    if (
      q &&
      !theme.prompt.toLowerCase().includes(q) &&
      !theme.id.toLowerCase().includes(q) &&
      !theme.mood.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  }).map((theme) => {
    const stat = rateById.get(theme.id);
    const rounds = stat?.rounds ?? 0;
    const enough = rounds >= MIN_ROUNDS_FOR_RATE;
    return {
      theme,
      rounds,
      failRounds: stat?.failRounds ?? 0,
      failRate: enough && stat ? stat.failRate : null,
      timeoutShare: enough && stat ? stat.timeoutShare : null,
      confirmedByLabel: new Map((stat?.classes ?? []).map((c) => [c.label, c.confirmed])),
    };
  });

  merged.sort((a, b) => {
    switch (options.sort) {
      case "nameAsc":
        return a.theme.prompt.localeCompare(b.theme.prompt);
      case "nameDesc":
        return b.theme.prompt.localeCompare(a.theme.prompt);
      case "failRateAsc": {
        if (a.failRate === null && b.failRate === null) {
          return a.theme.prompt.localeCompare(b.theme.prompt);
        }
        if (a.failRate === null) return 1;
        if (b.failRate === null) return -1;
        return a.failRate - b.failRate || a.theme.prompt.localeCompare(b.theme.prompt);
      }
      default: {
        if (a.failRate === null && b.failRate === null) {
          return a.theme.prompt.localeCompare(b.theme.prompt);
        }
        if (a.failRate === null) return 1;
        if (b.failRate === null) return -1;
        return b.failRate - a.failRate || a.theme.prompt.localeCompare(b.theme.prompt);
      }
    }
  });

  return merged;
}
