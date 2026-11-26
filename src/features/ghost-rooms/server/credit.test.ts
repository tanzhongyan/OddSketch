import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  catalogueClassCount,
  DAILY_ROOM_CAP,
  isPlausibleStanding,
  planCredit,
  WIN_BONUS,
} from "./credit";

describe("credit plan and plausibility check", () => {
  it("planCredit allocates answer and win bonus up to remaining cap", () => {
    expect(planCredit({ points: 400, isWinner: true, earnedToday: 0 })).toEqual({
      answer: 400,
      win: 250,
    });

    expect(planCredit({ points: 400, isWinner: true, earnedToday: 2800 })).toEqual({
      answer: 200,
      win: 0,
    });

    expect(planCredit({ points: 400, isWinner: true, earnedToday: 3000 })).toEqual({
      answer: 0,
      win: 0,
    });

    expect(planCredit({ points: 50, isWinner: true, earnedToday: 2900 })).toEqual({
      answer: 50,
      win: 50,
    });

    expect(planCredit({ points: 400, isWinner: true, earnedToday: 3500 })).toEqual({
      answer: 0,
      win: 0,
    });

    expect(planCredit({ points: 100, isWinner: false, earnedToday: 0 })).toEqual({
      answer: 100,
      win: 0,
    });
  });

  it("isPlausibleStanding validates points and answer bounds", () => {
    expect(isPlausibleStanding({ points: 850, answers: 2 }, 300)).toBe(true);
    expect(isPlausibleStanding({ points: 851, answers: 2 }, 300)).toBe(false);

    expect(isPlausibleStanding({ points: 100, answers: 301 }, 300)).toBe(false);

    expect(isPlausibleStanding({ points: -1, answers: 0 }, 300)).toBe(false);
    expect(isPlausibleStanding({ points: 0, answers: -1 }, 300)).toBe(false);
    expect(isPlausibleStanding({ points: 100.5, answers: 1 }, 300)).toBe(false);
    expect(isPlausibleStanding({ points: 100, answers: 1.5 }, 300)).toBe(false);
  });

  it("catalogueClassCount counts a label shared by two themes once", () => {
    const mockThemes = [{ classes: ["cat", "dog", "bird"] }, { classes: ["dog", "fish"] }];
    expect(catalogueClassCount(mockThemes)).toBe(4);
  });

  it("property: planCredit never exceeds the cap for any earned and wanted", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10000 }),
        fc.boolean(),
        fc.integer({ min: 0, max: 10000 }),
        (points, isWinner, earnedToday) => {
          const res = planCredit({ points, isWinner, earnedToday });
          expect(res.answer).toBeGreaterThanOrEqual(0);
          expect(res.win).toBeGreaterThanOrEqual(0);
          expect(res.answer).toBeLessThanOrEqual(points);

          if (!isWinner) {
            expect(res.win).toBe(0);
          } else {
            expect(res.win).toBeLessThanOrEqual(WIN_BONUS);
          }

          const remaining = Math.max(0, DAILY_ROOM_CAP - earnedToday);
          expect(res.answer + res.win).toBeLessThanOrEqual(remaining);
          if (earnedToday < DAILY_ROOM_CAP) {
            expect(earnedToday + res.answer + res.win).toBeLessThanOrEqual(DAILY_ROOM_CAP);
          }
        },
      ),
    );
  });
});
