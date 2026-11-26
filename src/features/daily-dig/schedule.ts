import { HAUNTED_WEEK, ROTATION, themeById, WILDCARDS } from "./themes";

/** The Kiroween deadline day; the deploy-date constant (O1). Day 1 of the rotation. */
export const LAUNCH_DATE = "2026-12-04";

/** Yesterday's prompt still accepts submissions until this UTC hour today. */
export const YESTERDAY_GRACE_END_UTC_HOUR = 2;

const DAY_MS = 86_400_000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/** The UTC calendar date of `now` as `YYYY-MM-DD`. */
export function utcDate(now: Date): string {
  return `${pad(now.getUTCFullYear(), 4)}-${pad(now.getUTCMonth() + 1)}-${pad(now.getUTCDate())}`;
}

/** Milliseconds at 00:00 UTC of a strict `YYYY-MM-DD` real calendar date, or null. */
function toUtcMs(s: string): number | null {
  const m = DATE_RE.exec(s);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const ms = Date.UTC(year, month - 1, day);
  const back = new Date(ms);
  if (
    back.getUTCFullYear() !== year ||
    back.getUTCMonth() !== month - 1 ||
    back.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
}

function requireUtcMs(s: string): number {
  const ms = toUtcMs(s);
  if (ms === null) throw new RangeError(`Invalid date: ${s}`);
  return ms;
}

/** True for a strict `YYYY-MM-DD` string naming a real calendar date. */
export function isValidDateString(s: string): boolean {
  return toUtcMs(s) !== null;
}

/** `date` moved by whole UTC days. Throws `RangeError` on an invalid date. */
export function addDays(date: string, days: number): string {
  return utcDate(new Date(requireUtcMs(date) + days * DAY_MS));
}

/** 1 on the launch date, counting inclusive. Throws `RangeError` on an invalid date. */
export function dayNumber(date: string, launch: string = LAUNCH_DATE): number {
  return Math.round((requireUtcMs(date) - requireUtcMs(launch)) / DAY_MS) + 1;
}

/** Today's date at any time, or yesterday's before the grace hour. */
export function isSubmittableDate(date: string, now: Date): boolean {
  if (!isValidDateString(date)) return false;
  const today = utcDate(now);
  if (date === today) return true;
  return date === addDays(today, -1) && now.getUTCHours() < YESTERDAY_GRACE_END_UTC_HOUR;
}

/** The next 00:00:00.000 UTC strictly after `now`. */
export function nextPromptAt(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

export interface ScheduledPrompt {
  themeId: string;
  prompt: string;
  classes: string[];
  challenge: boolean;
}

/**
 * Deterministic prompt picker for a given UTC calendar date.
 * Precedence: Haunted week (Oct 25-31), then wildcard (third Thursday), then 30-day rotation.
 */
export function promptForDate(date: string, launch: string = LAUNCH_DATE): ScheduledPrompt {
  const ms = requireUtcMs(date);
  requireUtcMs(launch);

  const d = new Date(ms);
  const month = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const weekday = d.getUTCDay();

  let selectedThemeId: string | undefined;
  let challenge = false;

  if (month === 10 && day >= 25 && day <= 31) {
    selectedThemeId = HAUNTED_WEEK[day - 25];
    challenge = false;
  } else if (weekday === 4 && day >= 15 && day <= 21) {
    selectedThemeId = WILDCARDS[(month - 1) % 4];
    challenge = true;
  } else {
    const rotIndex = (((dayNumber(date, launch) - 1) % 30) + 30) % 30;
    selectedThemeId = ROTATION[rotIndex];
    challenge = false;
  }

  if (!selectedThemeId) {
    throw new Error(`No theme found for date: ${date}`);
  }

  const theme = themeById(selectedThemeId);
  if (!theme) {
    throw new Error(`Unknown theme id: ${selectedThemeId}`);
  }

  return {
    themeId: theme.id,
    prompt: theme.prompt,
    classes: [...theme.classes],
    challenge,
  };
}
