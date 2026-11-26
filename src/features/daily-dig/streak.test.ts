import { describe, expect, it } from "vitest";
import { currentStreak, STREAK_BONUS, streakBonusFor } from "./streak";

describe("streak", () => {
  const d = ["2026-12-01", "2026-12-02", "2026-12-03"];
  it("counts a run ending today", () => {
    expect(currentStreak(d, "2026-12-03")).toBe(3);
  });
  it("a run ending yesterday still counts", () => {
    expect(currentStreak(d, "2026-12-04")).toBe(3);
  });
  it("a gap of a day resets to 0", () => {
    expect(currentStreak(d, "2026-12-05")).toBe(0);
  });
  it("no dates is 0", () => {
    expect(currentStreak([], "2026-12-05")).toBe(0);
  });
  it("a gap inside the set ends the run", () => {
    expect(currentStreak(["2026-12-01", "2026-12-03", "2026-12-04"], "2026-12-04")).toBe(2);
  });
  it("order does not matter", () => {
    expect(currentStreak([...d].reverse(), "2026-12-03")).toBe(3);
  });
  it("holds across a month end, a year end and a leap day", () => {
    expect(currentStreak(["2026-01-31", "2026-02-01"], "2026-02-01")).toBe(2);
    expect(currentStreak(["2026-12-31", "2027-01-01"], "2027-01-01")).toBe(2);
    expect(currentStreak(["2028-02-28", "2028-02-29", "2028-03-01"], "2028-03-01")).toBe(3);
  });
  it("a date after today is ignored", () => {
    expect(currentStreak(["2026-12-04"], "2026-12-03")).toBe(0);
  });
  it.each([
    [0, 0],
    [6, 0],
    [7, 50],
    [8, 0],
    [14, 50],
    [21, 50],
  ])("streakBonusFor(%i) is %i", (s, b) => {
    expect(streakBonusFor(s)).toBe(b);
  });
  it("exports STREAK_BONUS = 50", () => {
    expect(STREAK_BONUS).toBe(50);
  });
});
