import { themeById, themeLabels } from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addDays, dayNumber, promptForDate } from "./schedule";

const START_DATE = "2026-01-01";
const END_DATE = "2035-12-31";
const TOTAL_DAYS = dayNumber(END_DATE, START_DATE);

const dateOffsetArb = fc
  .integer({ min: 0, max: TOTAL_DAYS - 1 })
  .map((offset) => addDays(START_DATE, offset));

const monthRunArb = fc
  .record({
    year: fc.integer({ min: 2026, max: 2035 }),
    month: fc.integer({ min: 1, max: 12 }),
    dayA: fc.integer({ min: 1, max: 31 }),
    dayB: fc.integer({ min: 1, max: 31 }),
  })
  .map(({ year, month, dayA, dayB }) => {
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const clampedA = Math.min(dayA, daysInMonth);
    const clampedB = Math.min(dayB, daysInMonth);
    const start = Math.min(clampedA, clampedB);
    const end = Math.max(clampedA, clampedB);
    const dates: string[] = [];
    for (let d = start; d <= end; d++) {
      dates.push(
        `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
      );
    }
    return dates;
  });

describe("Property 2: the schedule is deterministic, fair and sparse in wildcards", () => {
  it("for any date 2026-2035: deterministic, 5-12 classes matching theme, and Haunted week starts with spk-", () => {
    fc.assert(
      fc.property(dateOffsetArb, (date) => {
        const p1 = promptForDate(date);
        const p2 = promptForDate(date);
        expect(p1).toEqual(p2);

        expect(p1.classes.length).toBeGreaterThanOrEqual(5);
        expect(p1.classes.length).toBeLessThanOrEqual(12);

        const theme = themeById(p1.themeId);
        expect(theme).toBeDefined();
        if (theme) {
          expect(p1.classes).toEqual(themeLabels(theme));
        }

        const parts = date.split("-");
        const month = parts[1];
        const day = Number(parts[2]);
        if (month === "10" && day >= 25 && day <= 31) {
          expect(p1.themeId.startsWith("spk-")).toBe(true);
        }
      }),
      { numRuns: 200 },
    );
  });

  it("for any run of consecutive dates in one calendar month: at most one challenge, and all challenges are third Thursdays", () => {
    fc.assert(
      fc.property(monthRunArb, (dates) => {
        const challengeDates = dates.filter((d) => promptForDate(d).challenge);
        expect(challengeDates.length).toBeLessThanOrEqual(1);

        for (const cDate of challengeDates) {
          const parts = cDate.split("-");
          const year = Number(parts[0]);
          const month = Number(parts[1]);
          const day = Number(parts[2]);
          const d = new Date(Date.UTC(year, month - 1, day));
          expect(d.getUTCDay()).toBe(4);
          expect(day).toBeGreaterThanOrEqual(15);
          expect(day).toBeLessThanOrEqual(21);
        }
      }),
      { numRuns: 200 },
    );
  });
});
