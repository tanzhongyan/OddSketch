import {
  type Pool,
  seededRandom,
  type Theme,
  themeById,
  themeLabels,
  themesInPool,
} from "@repo/shared/contract";
import { addDays, dayNumber, isValidDateString } from "./schedule";

export const SCHEDULE_EPOCH = "2026-01-01";
export const DAY_MAX_SHARED_CLASSES = 2;
export const DAY_MAX_HARD = 3;
export const ROTATION_MIN_GAP_DAYS = 7;
export const ROTATION_MAX_SALT = 20;

const ROUNDS = 7;

export interface ScheduledSlot {
  themeId: string;
  pool: Pool;
  cycle: number;
}

export interface ScheduledDay {
  challenge: boolean;
  /** Seven slots in round order. */
  slots: readonly ScheduledSlot[];
}

export type ValidDayResult =
  | { ok: true }
  | { ok: false; reason: "count" | "unknown" | "duplicate" | "shared_classes" | "too_hard" };

/** The pool of each round on a date, and whether the date is a challenge day. */
export function dayLayout(date: string): { pools: readonly Pool[]; challenge: boolean } {
  if (!isValidDateString(date)) throw new RangeError(`Invalid date: ${date}`);
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  const pools: Pool[] = Array(ROUNDS).fill("main");
  if (month === 10 && day >= 25) {
    pools[5] = "spooky";
    pools[6] = "spooky";
    return { pools, challenge: false };
  }
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  if (weekday === 4 && day >= 15 && day <= 21) {
    pools[6] = "wildcard";
    return { pools, challenge: true };
  }
  return { pools, challenge: false };
}

const classSets = new Map<string, ReadonlySet<string>>();
function classSet(theme: Theme): ReadonlySet<string> {
  let set = classSets.get(theme.id);
  if (!set) {
    set = new Set(themeLabels(theme));
    classSets.set(theme.id, set);
  }
  return set;
}

function sharedClasses(a: Theme, b: Theme): number {
  const bs = classSet(b);
  let n = 0;
  for (const label of classSet(a)) if (bs.has(label)) n += 1;
  return n;
}

/** The reason a candidate cannot join the themes already picked for a day, or null when it fits. */
function misfit(picked: readonly Theme[], candidate: Theme): ValidDayResult | null {
  if (picked.some((t) => t.id === candidate.id)) return { ok: false, reason: "duplicate" };
  if (picked.some((t) => sharedClasses(t, candidate) > DAY_MAX_SHARED_CLASSES)) {
    return { ok: false, reason: "shared_classes" };
  }
  const hard = picked.filter((t) => t.difficulty === "hard").length;
  if (candidate.difficulty === "hard" && hard >= DAY_MAX_HARD) {
    return { ok: false, reason: "too_hard" };
  }
  return null;
}

/** The day rules without the gap rule: 7 known, distinct themes, few shared classes, few hard ones. */
export function validDay(themeIds: readonly string[]): ValidDayResult {
  if (themeIds.length !== ROUNDS) return { ok: false, reason: "count" };
  const themes: Theme[] = [];
  for (const id of themeIds) {
    const theme = themeById(id);
    if (!theme) return { ok: false, reason: "unknown" };
    themes.push(theme);
  }
  const picked: Theme[] = [];
  for (const theme of themes) {
    const bad = misfit(picked, theme);
    if (bad) return bad;
    picked.push(theme);
  }
  return { ok: true };
}

interface Stream {
  cycle: number;
  remaining: readonly Theme[];
  /** Day index of the first slot of the current cycle; -1 before any slot. */
  cycleStartDay: number;
}

type Streams = Record<Pool, Stream>;

class SaltExhausted extends Error {}

const salts = new Map<string, number>();
const saltOf = (pool: Pool, cycle: number) => salts.get(`${pool}:${cycle}`) ?? 0;

function cycleOrder(pool: Pool, cycle: number): Theme[] {
  const order = [...themesInPool(pool)];
  const rand = seededRandom(`${pool}:${cycle}:${saltOf(pool, cycle)}`);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j] as Theme, order[i] as Theme];
  }
  return order;
}

const days: ScheduledDay[] = [];
/** The stream states at the start of each computed day. */
const snapshots: Streams[] = [];

function freshStreams(): Streams {
  return {
    main: { cycle: -1, remaining: [], cycleStartDay: -1 },
    spooky: { cycle: -1, remaining: [], cycleStartDay: -1 },
    wildcard: { cycle: -1, remaining: [], cycleStartDay: -1 },
  };
}

function copyStreams(s: Streams): Streams {
  return { main: { ...s.main }, spooky: { ...s.spooky }, wildcard: { ...s.wildcard } };
}

/** A slot that cannot be filled: the pool and the day its current cycle started. */
class Stuck {
  constructor(
    readonly pool: Pool,
    readonly cycle: number,
    readonly fromDay: number,
  ) {}
}

function recentThemeIds(dayIndex: number): Set<string> {
  const ids = new Set<string>();
  for (let d = Math.max(0, dayIndex - ROTATION_MIN_GAP_DAYS); d < dayIndex; d += 1) {
    for (const slot of days[d]?.slots ?? []) ids.add(slot.themeId);
  }
  return ids;
}

function planDay(dayIndex: number, streams: Streams): ScheduledDay | Stuck {
  const { pools, challenge } = dayLayout(addDays(SCHEDULE_EPOCH, dayIndex));
  const recent = recentThemeIds(dayIndex);
  const picked: Theme[] = [];
  const slots: (ScheduledSlot | undefined)[] = Array(ROUNDS);
  const fillOrder = [
    ...pools.flatMap((p, i) => (p === "main" ? [] : [i])),
    ...pools.flatMap((p, i) => (p === "main" ? [i] : [])),
  ];

  for (const round of fillOrder) {
    const pool = pools[round] as Pool;
    const stream = streams[pool];
    if (stream.remaining.length === 0) {
      stream.cycle += 1;
      stream.remaining = cycleOrder(pool, stream.cycle);
      stream.cycleStartDay = dayIndex;
    }
    const at = stream.remaining.findIndex((t) => !recent.has(t.id) && !misfit(picked, t));
    if (at < 0) return new Stuck(pool, stream.cycle, stream.cycleStartDay);
    const theme = stream.remaining[at] as Theme;
    stream.remaining = stream.remaining.filter((_, i) => i !== at);
    picked.push(theme);
    slots[round] = { themeId: theme.id, pool, cycle: stream.cycle };
  }
  return { challenge, slots: slots as ScheduledSlot[] };
}

function extendTo(target: number): void {
  let day = days.length;
  let streams = day === 0 ? freshStreams() : copyStreams(snapshots[day] as Streams);
  while (day <= target) {
    snapshots[day] = copyStreams(streams);
    const working = copyStreams(streams);
    const planned = planDay(day, working);
    if (planned instanceof Stuck) {
      const key = `${planned.pool}:${planned.cycle}`;
      const salt = saltOf(planned.pool, planned.cycle) + 1;
      if (salt > ROTATION_MAX_SALT) throw new SaltExhausted(`Rotation stuck in ${key}`);
      salts.set(key, salt);
      day = planned.fromDay;
      days.length = day;
      streams = copyStreams(snapshots[day] as Streams);
      snapshots.length = day;
      continue;
    }
    days[day] = planned;
    streams = working;
    day += 1;
  }
  snapshots[day] = copyStreams(streams);
}

/**
 * The last date with a rotation. A stuck day rewinds to the start of its cycle, which can rewrite
 * days already computed, so a day's themes depend on how far the schedule has been computed. Every
 * process therefore computes to this one fixed date before answering, and nothing past it.
 */
export const ROTATION_HORIZON = "2040-12-31";

/** The seven themes of a UTC date: pure, the same everywhere, memoised. */
export function scheduleForDate(date: string): ScheduledDay {
  if (!isValidDateString(date) || date < SCHEDULE_EPOCH || date > ROTATION_HORIZON) {
    throw new RangeError(`No rotation for ${date}`);
  }
  if (days.length === 0) extendTo(dayNumber(ROTATION_HORIZON, SCHEDULE_EPOCH) - 1);
  return days[dayNumber(date, SCHEDULE_EPOCH) - 1] as ScheduledDay;
}
