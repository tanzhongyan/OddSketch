export const DAILY_ROOM_CAP = 3000;
export const WIN_BONUS = 250;

export function planCredit(args: { points: number; isWinner: boolean; earnedToday: number }): {
  answer: number;
  win: number;
} {
  const remaining = Math.max(0, DAILY_ROOM_CAP - args.earnedToday);
  const answer = Math.min(args.points, remaining);
  const win = args.isWinner ? Math.min(WIN_BONUS, remaining - answer) : 0;
  return { answer, win };
}

export function catalogueClassCount(themes: readonly { classes: readonly string[] }[]): number {
  const classes = new Set<string>();
  for (const theme of themes) {
    for (const c of theme.classes) {
      classes.add(c);
    }
  }
  return classes.size;
}

export function isPlausibleStanding(
  s: { points: number; answers: number },
  maxAnswers: number,
): boolean {
  if (!Number.isInteger(s.points) || s.points < 0) {
    return false;
  }
  if (!Number.isInteger(s.answers) || s.answers < 0 || s.answers > maxAnswers) {
    return false;
  }
  return s.points <= 300 * s.answers + WIN_BONUS;
}
