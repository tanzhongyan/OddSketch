import { THEMES } from "./prompt-data";

export type Pool = "main" | "spooky" | "wildcard";
export type Mood = "spooky" | "cosy" | "silly" | "trivia" | "shapes";
export type Difficulty = "easy" | "medium" | "hard";
/** 1 Crumb, 2 Pebble, 3 Nugget, 4 Crystal, 5 Relic, 6 Moonstone. */
export type Tier = 1 | 2 | 3 | 4 | 5 | 6;

export interface ThemeClass {
  label: string;
  tier: Tier;
}

export interface Theme {
  id: string;
  pool: Pool;
  mood: Mood;
  prompt: string;
  difficulty: Difficulty;
  /** `D` daily only; `DG` daily and a good Ghost Room turn. */
  use: "D" | "DG";
  /** In rank order: the class most people draw first comes first. */
  classes: readonly ThemeClass[];
}

export const TIER_NAMES: Readonly<Record<Tier, string>> = {
  1: "Crumb",
  2: "Pebble",
  3: "Nugget",
  4: "Crystal",
  5: "Relic",
  6: "Moonstone",
};

export const TIER_METRES: Readonly<Record<Tier, number>> = {
  1: 4,
  2: 8,
  3: 15,
  4: 28,
  5: 45,
  6: 70,
};

export const TIER_ROOM_BONUS: Readonly<Record<Tier, number>> = {
  1: 0,
  2: 40,
  3: 80,
  4: 120,
  5: 160,
  6: 200,
};

export const MOONSTONE: Tier = 6;

/** Fewest classes a theme may hold; also the floor of `tierForRank`. */
export const THEME_MIN_CLASSES = 5;
/** Themes with fewer classes than this stay out of rooms of 3 or more players. */
const ROOM_MIN_CLASSES = 8;

/** A room theme is picked only while it has this many classes nobody has buried yet. */
export const ROOM_CATEGORY_MIN_UNUSED = 3;
/** The offline pipeline drops a class whose share of recognised QuickDraw drawings is below this. */
export const CLASS_MIN_RECOGNISED_RATE = 0.8;

export const CREDIT_LINE = "Quick, Draw! data CC BY 4.0";

/** Model labels no theme lists. The CNN can still answer them; such an answer is off-theme. */
export const EXCLUDED_CLASSES: readonly string[] = [
  "animal_migration",
  "camouflage",
  "spreadsheet",
  "calendar",
  "passport",
  "postcard",
  "map",
  "power_outlet",
  "stitches",
  "hurricane",
  "cooler",
  "yoga",
  "hospital",
  "The_Great_Wall_of_China",
  "The_Mona_Lisa",
  "wheel",
  "face",
];

/** The fixed tier of a 1-based rank in a theme of `classCount` classes. Integer arithmetic only. */
export function tierForRank(rank: number, classCount: number): Tier {
  if (!Number.isInteger(classCount) || classCount < THEME_MIN_CLASSES) {
    throw new RangeError(`A theme needs at least ${THEME_MIN_CLASSES} classes, got ${classCount}`);
  }
  if (!Number.isInteger(rank) || rank < 1 || rank > classCount) {
    throw new RangeError(`Rank ${rank} is outside 1 to ${classCount}`);
  }
  const m = classCount - 1;
  const r = rank - 1;
  if (r === m) return 6;
  if (5 * r < m) return 1;
  if (5 * r < 2 * m) return 2;
  if (5 * r < 3 * m) return 3;
  if (5 * r < 4 * m) return 4;
  return 5;
}

const byId = new Map(THEMES.map((theme) => [theme.id, theme]));

export function themeById(id: string): Theme | undefined {
  return byId.get(id);
}

/** The stored tier of `label` in a theme, or null when the theme or the label is unknown. */
export function tierOf(themeId: string, label: string): Tier | null {
  return themeById(themeId)?.classes.find((c) => c.label === label)?.tier ?? null;
}

/** The labels of a theme in rank order. */
export function themeLabels(theme: Theme): string[] {
  return theme.classes.map((c) => c.label);
}

const pools = new Map<Pool, readonly Theme[]>();

/** The themes of one rotation pool, sorted by id. */
export function themesInPool(pool: Pool): readonly Theme[] {
  let themes = pools.get(pool);
  if (!themes) {
    themes = THEMES.filter((t) => t.pool === pool).sort((a, b) => (a.id < b.id ? -1 : 1));
    pools.set(pool, themes);
  }
  return themes;
}

/** A theme with fewer than 8 classes runs out of answers in a room of 3 or more. */
export function roomEligible(theme: { classes: readonly unknown[] }, playerCount: number): boolean {
  return playerCount < 3 || theme.classes.length >= ROOM_MIN_CLASSES;
}
