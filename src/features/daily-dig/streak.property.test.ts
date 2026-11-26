import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addDays } from "./schedule";
import { currentStreak } from "./streak";

const BASE_DATE = "2026-12-01";

function naiveStreak(dates: readonly string[], today: string): number {
  const set = new Set(dates);
  let start: string | null = null;
  if (set.has(today)) {
    start = today;
  } else {
    const yesterday = addDays(today, -1);
    if (set.has(yesterday)) {
      start = yesterday;
    }
  }
  if (start === null) return 0;
  let count = 0;
  let cur = start;
  while (set.has(cur)) {
    count++;
    cur = addDays(cur, -1);
  }
  return count;
}

const offsetArb = fc.integer({ min: -60, max: 60 });
const dateListArb = fc
  .uniqueArray(offsetArb, { minLength: 0, maxLength: 50 })
  .map((offsets) => offsets.map((off) => addDays(BASE_DATE, off)));
const todayArb = offsetArb.map((off) => addDays(BASE_DATE, off));

describe("Property 3: streak is the run ending today or yesterday", () => {
  it("matches the naive reference and is 0 when neither today nor yesterday is present", () => {
    fc.assert(
      fc.property(dateListArb, todayArb, (dates, today) => {
        const result = currentStreak(dates, today);
        const expected = naiveStreak(dates, today);
        expect(result).toBe(expected);

        const set = new Set(dates);
        if (!set.has(today) && !set.has(addDays(today, -1))) {
          expect(result).toBe(0);
        }
      }),
      { numRuns: 200 },
    );
  });

  it("is invariant under shuffle and duplicates", () => {
    fc.assert(
      fc.property(dateListArb, todayArb, (dates, today) => {
        const shuffled = [...dates].reverse();
        const withDuplicates = [...dates, ...dates];
        const base = currentStreak(dates, today);
        expect(currentStreak(shuffled, today)).toBe(base);
        expect(currentStreak(withDuplicates, today)).toBe(base);
      }),
      { numRuns: 100 },
    );
  });

  it("never decreases when a date <= today is added", () => {
    fc.assert(
      fc.property(
        dateListArb,
        offsetArb,
        fc.integer({ min: -60, max: 0 }),
        (dates, todayOffset, delta) => {
          const today = addDays(BASE_DATE, todayOffset);
          const extraDate = addDays(today, delta); // extraDate <= today
          const initial = currentStreak(dates, today);
          const augmented = currentStreak([...dates, extraDate], today);
          expect(augmented).toBeGreaterThanOrEqual(initial);
        },
      ),
      { numRuns: 150 },
    );
  });
});
