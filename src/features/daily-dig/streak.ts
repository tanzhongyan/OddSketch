import { addDays } from "./schedule";

export const STREAK_BONUS = 50;

/**
 * Counts the consecutive days with a ranked submission ending today or yesterday.
 * Input order and duplicates do not matter. Dates after today are ignored.
 */
export function currentStreak(dates: readonly string[], today: string): number {
  const set = new Set(dates);
  let cursor: string | null = null;
  if (set.has(today)) {
    cursor = today;
  } else {
    const yesterday = addDays(today, -1);
    if (set.has(yesterday)) {
      cursor = yesterday;
    }
  }

  if (cursor === null) return 0;

  let streak = 0;
  while (set.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/**
 * Bonus points awarded when streak is a positive multiple of 7.
 */
export function streakBonusFor(streak: number): number {
  return streak > 0 && streak % 7 === 0 ? STREAK_BONUS : 0;
}
