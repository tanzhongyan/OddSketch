import { type Pool, seededRandom, type Theme, themeLabels } from "@repo/shared/contract";
import {
  addDays,
  DAY_MAX_HARD,
  DAY_MAX_SHARED_CLASSES,
  dayLayout,
  dayNumber,
  isValidDateString,
  ROTATION_MAX_SALT,
  ROTATION_MIN_GAP_DAYS,
  SCHEDULE_EPOCH,
  type ScheduledDay,
  type ScheduledSlot,
} from "~/features/daily-dig";

export interface RotationCheckResult {
  poolSizes: Record<Pool, number>;
  maxSalt: number;
  daysChecked: number;
  exceededMaxSalt: boolean;
  stuckAt?: string;
}

interface Stream {
  cycle: number;
  remaining: readonly Theme[];
  cycleStartDay: number;
}

type Streams = Record<Pool, Stream>;

class Stuck {
  constructor(
    readonly pool: Pool,
    readonly cycle: number,
    readonly fromDay: number,
  ) {}
}

/**
 * Stage f: runs the exact daily rotation algorithm from `SCHEDULE_EPOCH` through `until`
 * over the provided `themes` list and reports pool sizes and the largest salt needed.
 */
export function checkRotation(themes: readonly Theme[], until = "2040-12-31"): RotationCheckResult {
  if (!isValidDateString(until) || until < SCHEDULE_EPOCH) {
    throw new RangeError(`Invalid rotation end date: ${until}`);
  }

  const byPool: Record<Pool, readonly Theme[]> = {
    main: themes.filter((t) => t.pool === "main").sort((a, b) => (a.id < b.id ? -1 : 1)),
    spooky: themes.filter((t) => t.pool === "spooky").sort((a, b) => (a.id < b.id ? -1 : 1)),
    wildcard: themes.filter((t) => t.pool === "wildcard").sort((a, b) => (a.id < b.id ? -1 : 1)),
  };

  const poolSizes: Record<Pool, number> = {
    main: byPool.main.length,
    spooky: byPool.spooky.length,
    wildcard: byPool.wildcard.length,
  };

  const classSets = new Map<string, ReadonlySet<string>>(
    themes.map((theme) => [theme.id, new Set(themeLabels(theme))]),
  );

  const sharedCount = (a: Theme, b: Theme): number => {
    const setA = classSets.get(a.id);
    const setB = classSets.get(b.id);
    if (!setA || !setB) return 0;
    let n = 0;
    for (const label of setA) if (setB.has(label)) n += 1;
    return n;
  };

  const fitsDay = (picked: readonly Theme[], candidate: Theme): boolean => {
    if (picked.some((t) => t.id === candidate.id)) return false;
    if (picked.some((t) => sharedCount(t, candidate) > DAY_MAX_SHARED_CLASSES)) return false;
    const hard = picked.filter((t) => t.difficulty === "hard").length;
    if (candidate.difficulty === "hard" && hard >= DAY_MAX_HARD) return false;
    return true;
  };

  const salts = new Map<string, number>();
  const saltOf = (pool: Pool, cycle: number) => salts.get(`${pool}:${cycle}`) ?? 0;
  let maxSalt = 0;

  const cycleOrder = (pool: Pool, cycle: number): Theme[] => {
    const order = [...byPool[pool]];
    const rand = seededRandom(`${pool}:${cycle}:${saltOf(pool, cycle)}`);
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1));
      [order[i], order[j]] = [order[j] as Theme, order[i] as Theme];
    }
    return order;
  };

  const copyStreams = (s: Streams): Streams => ({
    main: { ...s.main },
    spooky: { ...s.spooky },
    wildcard: { ...s.wildcard },
  });

  const targetDays = dayNumber(until, SCHEDULE_EPOCH);
  const days: ScheduledDay[] = [];
  const snapshots: Streams[] = [];
  let streams: Streams = {
    main: { cycle: -1, remaining: [], cycleStartDay: -1 },
    spooky: { cycle: -1, remaining: [], cycleStartDay: -1 },
    wildcard: { cycle: -1, remaining: [], cycleStartDay: -1 },
  };

  const planDay = (dayIndex: number, working: Streams): ScheduledDay | Stuck => {
    const { pools, challenge } = dayLayout(addDays(SCHEDULE_EPOCH, dayIndex));
    const recent = new Set<string>();
    for (let d = Math.max(0, dayIndex - ROTATION_MIN_GAP_DAYS); d < dayIndex; d += 1) {
      for (const slot of days[d]?.slots ?? []) recent.add(slot.themeId);
    }

    const picked: Theme[] = [];
    const slots: (ScheduledSlot | undefined)[] = Array(pools.length);
    const fillOrder = [
      ...pools.flatMap((p, i) => (p === "main" ? [] : [i])),
      ...pools.flatMap((p, i) => (p === "main" ? [i] : [])),
    ];

    for (const round of fillOrder) {
      const pool = pools[round] as Pool;
      const stream = working[pool];
      if (stream.remaining.length === 0) {
        if (byPool[pool].length === 0) return new Stuck(pool, stream.cycle + 1, dayIndex);
        stream.cycle += 1;
        stream.remaining = cycleOrder(pool, stream.cycle);
        stream.cycleStartDay = dayIndex;
      }
      const at = stream.remaining.findIndex((t) => !recent.has(t.id) && fitsDay(picked, t));
      if (at < 0) return new Stuck(pool, stream.cycle, stream.cycleStartDay);
      const theme = stream.remaining[at] as Theme;
      stream.remaining = stream.remaining.filter((_, i) => i !== at);
      picked.push(theme);
      slots[round] = { themeId: theme.id, pool, cycle: stream.cycle };
    }
    return { challenge, slots: slots as ScheduledSlot[] };
  };

  let day = 0;
  while (day < targetDays) {
    snapshots[day] = copyStreams(streams);
    const working = copyStreams(streams);
    const planned = planDay(day, working);
    if (planned instanceof Stuck) {
      const key = `${planned.pool}:${planned.cycle}`;
      const nextSalt = saltOf(planned.pool, planned.cycle) + 1;
      if (nextSalt > ROTATION_MAX_SALT) {
        return {
          poolSizes,
          maxSalt: nextSalt,
          daysChecked: day,
          exceededMaxSalt: true,
          stuckAt: key,
        };
      }
      salts.set(key, nextSalt);
      if (nextSalt > maxSalt) maxSalt = nextSalt;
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

  return {
    poolSizes,
    maxSalt,
    daysChecked: targetDays,
    exceededMaxSalt: false,
  };
}
