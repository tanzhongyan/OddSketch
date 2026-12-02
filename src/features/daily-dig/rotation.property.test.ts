import { type Pool, themeById, themesInPool } from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import {
  dayLayout,
  ROTATION_HORIZON,
  ROTATION_MIN_GAP_DAYS,
  SCHEDULE_EPOCH,
  scheduleForDate,
  validDay,
} from "./rotation";
import { addDays, dayNumber } from "./schedule";

const LAST_DATE = ROTATION_HORIZON;
const SPAN = dayNumber(LAST_DATE, SCHEDULE_EPOCH);
const dateArb = fc.integer({ min: 0, max: SPAN - 1 }).map((i) => addDays(SCHEDULE_EPOCH, i));

describe("Property 2: the rotation is deterministic", { timeout: 30_000 }, () => {
  it("gives equal results on two calls for any date to 2040", () => {
    fc.assert(
      fc.property(dateArb, (date) => {
        expect(scheduleForDate(date)).toEqual(scheduleForDate(date));
      }),
    );
  });

  it("gives a fresh module instance the warm cache's result", async () => {
    const dates = fc.sample(dateArb, { numRuns: 4, seed: 42 });
    const warm = dates.map(scheduleForDate);
    vi.resetModules();
    const fresh = await import("./rotation");
    expect(dates.map(fresh.scheduleForDate)).toEqual(warm);
  });

  it("gives a date the same themes whichever dates the process asked for before", async () => {
    // Asking day by day, then for the last date, once rewound and rewrote early days (2026-01-15 first).
    vi.resetModules();
    const ordered = await import("./rotation");
    const early = Array.from({ length: 120 }, (_, i) => addDays(SCHEDULE_EPOCH, i));
    const asked = early.map(ordered.scheduleForDate).map((day) => structuredClone(day));
    ordered.scheduleForDate(LAST_DATE);
    expect(early.map(ordered.scheduleForDate)).toEqual(asked);

    vi.resetModules();
    const lastFirst = await import("./rotation");
    lastFirst.scheduleForDate(LAST_DATE);
    expect(early.map(lastFirst.scheduleForDate)).toEqual(asked);
  });

  it("has no rotation past ROTATION_HORIZON", () => {
    expect(scheduleForDate(ROTATION_HORIZON).slots).toHaveLength(7);
    expect(() => scheduleForDate(addDays(ROTATION_HORIZON, 1))).toThrow(RangeError);
  });
});

describe("Property 3: every day is valid", { timeout: 30_000 }, () => {
  it("has 7 distinct known themes that pass validDay, each from its slot's pool", () => {
    fc.assert(
      fc.property(dateArb, (date) => {
        const { slots, challenge } = scheduleForDate(date);
        const layout = dayLayout(date);
        const ids = slots.map((s) => s.themeId);
        expect(new Set(ids).size).toBe(7);
        expect(validDay(ids)).toEqual({ ok: true });
        expect(challenge).toBe(layout.challenge);
        slots.forEach((slot, i) => {
          expect(slot.pool).toBe(layout.pools[i]);
          expect(themeById(slot.themeId)?.pool).toBe(slot.pool);
        });
      }),
      { numRuns: 300 },
    );
  });
});

describe("Property 4: no repeat within a cycle", { timeout: 30_000 }, () => {
  it("holds for every pool over every date from the epoch to 2040", () => {
    const uses: Record<Pool, { day: number; cycle: number; themeId: string }[]> = {
      main: [],
      spooky: [],
      wildcard: [],
    };
    for (let day = 0; day < SPAN; day += 1) {
      for (const slot of scheduleForDate(addDays(SCHEDULE_EPOCH, day)).slots) {
        uses[slot.pool].push({ day, cycle: slot.cycle, themeId: slot.themeId });
      }
    }

    for (const pool of ["main", "spooky", "wildcard"] as const) {
      const list = uses[pool];
      const size = themesInPool(pool).length;
      expect(list.length).toBeGreaterThan(size);

      for (let i = 1; i < list.length; i += 1) {
        expect((list[i] as { cycle: number }).cycle).toBeGreaterThanOrEqual(
          (list[i - 1] as { cycle: number }).cycle,
        );
      }

      const lastCycle = (list.at(-1) as { cycle: number }).cycle;
      for (let c = 0; c < lastCycle; c += 1) {
        const inCycle = list.filter((u) => u.cycle === c);
        expect(new Set(inCycle.map((u) => u.themeId)).size, `${pool} cycle ${c}`).toBe(size);
        expect(inCycle).toHaveLength(size);
        const nextStart = Math.min(...list.filter((u) => u.cycle === c + 1).map((u) => u.day));
        expect(Math.max(...inCycle.map((u) => u.day))).toBeLessThanOrEqual(nextStart);
      }

      const lastDay = new Map<string, number>();
      for (const use of list) {
        const before = lastDay.get(use.themeId);
        if (before !== undefined) {
          expect(use.day - before, `${pool} ${use.themeId}`).toBeGreaterThan(ROTATION_MIN_GAP_DAYS);
        }
        lastDay.set(use.themeId, use.day);
      }
    }
  });
});
