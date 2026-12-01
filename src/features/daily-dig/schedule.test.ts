import { themeById, themeLabels } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import {
  addDays,
  dayNumber,
  isSubmittableDate,
  isValidDateString,
  LAUNCH_DATE,
  nextPromptAt,
  promptForDate,
  ROTATION,
  utcDate,
  WILDCARDS,
  YESTERDAY_GRACE_END_UTC_HOUR,
} from "./schedule";

describe("UTC date helpers", () => {
  it("utcDate uses UTC", () => {
    expect(utcDate(new Date("2026-12-01T23:59:59.999Z"))).toBe("2026-12-01");
    expect(utcDate(new Date("2026-12-02T00:00:00.000Z"))).toBe("2026-12-02");
  });

  it("LAUNCH_DATE is the Kiroween deadline day", () => {
    expect(LAUNCH_DATE).toBe("2026-12-04");
  });

  it("the yesterday grace window ends at 02:00 UTC", () => {
    expect(YESTERDAY_GRACE_END_UTC_HOUR).toBe(2);
  });

  it("addDays crosses month, year and leap-day ends", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-12-02", -3)).toBe("2026-11-29");
  });

  it("dayNumber is 1 on the launch date and counts inclusive", () => {
    expect(dayNumber("2026-12-04", "2026-12-04")).toBe(1);
    expect(dayNumber("2026-12-15", "2026-12-04")).toBe(12);
  });

  it("dayNumber crosses a leap day", () => {
    expect(dayNumber("2028-03-01", "2028-02-28")).toBe(3);
  });

  it("isSubmittableDate: today at any time", () => {
    expect(isSubmittableDate("2026-12-02", new Date("2026-12-02T23:59:59Z"))).toBe(true);
  });

  it("yesterday is accepted at 01:59:59 UTC", () => {
    expect(isSubmittableDate("2026-12-01", new Date("2026-12-02T01:59:59.000Z"))).toBe(true);
  });

  it("yesterday is rejected at 02:00:00 UTC", () => {
    expect(isSubmittableDate("2026-12-01", new Date("2026-12-02T02:00:00.000Z"))).toBe(false);
  });

  it("tomorrow and two days ago are rejected", () => {
    const now = new Date("2026-12-02T00:30:00Z");
    expect(isSubmittableDate("2026-12-03", now)).toBe(false);
    expect(isSubmittableDate("2026-11-30", now)).toBe(false);
  });

  it("yesterday works across a month end", () => {
    expect(isSubmittableDate("2026-11-30", new Date("2026-12-01T01:59:59Z"))).toBe(true);
  });

  it.each(["", "2026-12-01x", "2026-02-30", "26-12-01", "2026-13-01"])(
    "isValidDateString rejects %j",
    (s) => {
      expect(isValidDateString(s)).toBe(false);
      expect(isSubmittableDate(s, new Date("2026-12-02T00:00:00Z"))).toBe(false);
    },
  );

  it("isValidDateString accepts a real leap day", () => {
    expect(isValidDateString("2028-02-29")).toBe(true);
  });

  it("nextPromptAt is the next 00:00 UTC", () => {
    expect(nextPromptAt(new Date("2026-12-01T23:59:59Z")).toISOString()).toBe(
      "2026-12-02T00:00:00.000Z",
    );
    expect(nextPromptAt(new Date("2026-12-02T00:00:00Z")).toISOString()).toBe(
      "2026-12-03T00:00:00.000Z",
    );
  });
});

describe("prompt schedule", () => {
  it("launch day uses the first rotation theme", () => {
    expect(promptForDate("2026-12-04", "2026-12-04").themeId).toBe(ROTATION[0]);
  });

  it("the rotation repeats every 30 days", () => {
    expect(promptForDate("2027-01-03", "2026-12-04").themeId).toBe(ROTATION[0]);
  });

  it("dates before launch still map to a theme (positive modulo)", () => {
    expect(promptForDate("2026-12-03", "2026-12-04").themeId).toBe(ROTATION[29]);
  });

  it("25 to 31 October use the haunted week in order, any year", () => {
    expect(promptForDate("2027-10-25", "2026-12-04").themeId).toBe("spk-storm");
    expect(promptForDate("2027-10-31", "2026-12-04").themeId).toBe("spk-trick");
    expect(promptForDate("2027-10-24", "2026-12-04").challenge).toBe(false);
  });

  it("the third Thursday is a challenge with the month's wildcard", () => {
    const thirdThu = promptForDate("2026-12-17", "2026-12-04");
    expect(thirdThu.themeId).toBe(WILDCARDS[11 % 4]);
    expect(thirdThu.challenge).toBe(true);

    const secondThu = promptForDate("2026-12-10", "2026-12-04");
    expect(secondThu.challenge).toBe(false);
    expect(secondThu.themeId).not.toBe(WILDCARDS[11 % 4]);

    const fourthThu = promptForDate("2026-12-24", "2026-12-04");
    expect(fourthThu.challenge).toBe(false);
    expect(fourthThu.themeId).not.toBe(WILDCARDS[11 % 4]);
  });

  it("a prompt carries its theme's text and classes", () => {
    const p = promptForDate("2026-12-04", "2026-12-04");
    const t = themeById(p.themeId);
    expect(t).toBeDefined();
    if (t) {
      expect(p.prompt).toBe(t.prompt);
      expect(p.classes).toEqual(themeLabels(t));
    }
  });

  it("the same date gives the same prompt twice", () => {
    expect(promptForDate("2026-12-04")).toEqual(promptForDate("2026-12-04"));
    expect(promptForDate("2026-12-17")).toEqual(promptForDate("2026-12-17"));
  });

  it("throws on an invalid date", () => {
    expect(() => promptForDate("2026-02-30")).toThrow(RangeError);
  });
});
