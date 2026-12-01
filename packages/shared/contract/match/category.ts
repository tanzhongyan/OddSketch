import type { RoomTheme } from "./room-themes";

/** A theme stays in play while it has at least this many unused classes. */
export const ROOM_CATEGORY_MIN_UNUSED = 3;

/** Below this many classes a theme runs dry too fast for 3 or more players. */
export const ROOM_SMALL_THEME_CLASSES = 8;

/** Labels of `theme` that are not yet Tombstones, in rank order. */
export function unusedClasses(theme: RoomTheme, tombstones: readonly string[]): string[] {
  const used = new Set(tombstones);
  return theme.classes.map((c) => c.label).filter((label) => !used.has(label));
}

const playable = (theme: RoomTheme, tombstones: readonly string[]) =>
  unusedClasses(theme, tombstones).length >= ROOM_CATEGORY_MIN_UNUSED;

/**
 * A pool theme with enough unused classes, preferring one not used yet this match and never the
 * last used theme while another qualifies. Null when no theme qualifies.
 */
export function pickNextTheme(
  pool: readonly RoomTheme[],
  usedThemeIds: readonly string[],
  tombstones: readonly string[],
  random: () => number,
): RoomTheme | null {
  const open = pool.filter((theme) => playable(theme, tombstones));
  const last = usedThemeIds.at(-1);
  const fresh = open.filter((theme) => !usedThemeIds.includes(theme.id));
  const notLast = open.filter((theme) => theme.id !== last);
  const choices = fresh.length > 0 ? fresh : notLast.length > 0 ? notLast : open;
  if (choices.length === 0) return null;
  const index = Math.min(choices.length - 1, Math.floor(random() * choices.length));
  return choices[index] ?? null;
}

export type CategoryStep =
  | { kind: "keep"; theme: RoomTheme }
  | { kind: "category_change"; theme: RoomTheme }
  | { kind: "exhausted" };

/**
 * The theme for the next turn: the current one while it keeps enough unused classes, otherwise
 * another pool theme flagged `category_change`, or `exhausted` when none qualifies.
 */
export function nextCategory(
  state: { themeId: string | null; usedThemeIds: readonly string[]; tombstones: readonly string[] },
  pool: readonly RoomTheme[],
  random: () => number,
): CategoryStep {
  const current = pool.find((theme) => theme.id === state.themeId);
  if (current && playable(current, state.tombstones)) return { kind: "keep", theme: current };
  const theme = pickNextTheme(pool, state.usedThemeIds, state.tombstones, random);
  return theme ? { kind: "category_change", theme } : { kind: "exhausted" };
}

/** Why a match cannot start with this pool and player count, or null when it can. */
export function poolProblem(
  pool: readonly RoomTheme[],
  playerCount: number,
): "pool_too_small" | null {
  if (!pool.some((theme) => playable(theme, []))) return "pool_too_small";
  if (playerCount >= 3 && pool.every((theme) => theme.classes.length < ROOM_SMALL_THEME_CLASSES)) {
    return "pool_too_small";
  }
  return null;
}
