import { describe, expect, it, vi } from "vitest";
import { dayLayout, SCHEDULE_EPOCH, scheduleForDate, validDay } from "./rotation";
import { addDays } from "./schedule";

const EASY_DAY = [
  "ani-barn",
  "fud-fast",
  "tls-shed",
  "nat-camp",
  "mus-band",
  "wea-winter",
  "plc-west",
];

describe("dayLayout", () => {
  it("puts spooky themes in rounds 6 and 7 of the spooky week", () => {
    expect(dayLayout("2026-10-27")).toEqual({
      pools: ["main", "main", "main", "main", "main", "spooky", "spooky"],
      challenge: false,
    });
  });

  it("puts a wildcard in round 7 of a third Thursday and marks a challenge", () => {
    expect(dayLayout("2026-12-17")).toEqual({
      pools: ["main", "main", "main", "main", "main", "main", "wildcard"],
      challenge: true,
    });
    expect(dayLayout("2026-10-15").challenge).toBe(true);
  });

  it("gives a Thursday in the spooky week no wildcard", () => {
    const { pools, challenge } = dayLayout("2026-10-29");
    expect(pools).not.toContain("wildcard");
    expect(challenge).toBe(false);
  });

  it("uses only main themes on other days, including the second and fourth Thursday", () => {
    for (const date of ["2026-12-10", "2026-12-24", "2026-12-18", "2026-10-24"]) {
      expect(dayLayout(date)).toEqual({ pools: Array(7).fill("main"), challenge: false });
    }
  });
});

describe("validDay", () => {
  it("accepts seven distinct themes with few shared classes", () => {
    expect(validDay(EASY_DAY)).toEqual({ ok: true });
  });

  it("refuses six themes", () => {
    expect(validDay(EASY_DAY.slice(1))).toEqual({ ok: false, reason: "count" });
  });

  it("refuses an unknown id", () => {
    expect(validDay(["nope", ...EASY_DAY.slice(1)])).toEqual({ ok: false, reason: "unknown" });
  });

  it("refuses a duplicate", () => {
    expect(validDay([EASY_DAY[1] as string, ...EASY_DAY.slice(1)])).toEqual({
      ok: false,
      reason: "duplicate",
    });
  });

  it("refuses two themes that share 3 classes", () => {
    // ani-pets and ani-safari share cat, lion and tiger.
    expect(validDay(["ani-pets", "ani-safari", ...EASY_DAY.slice(2)])).toEqual({
      ok: false,
      reason: "shared_classes",
    });
  });

  it("refuses four hard themes", () => {
    expect(
      validDay(["mus-strings", "tec-screen", "tls-diy", "wea-wash", ...EASY_DAY.slice(4)]),
    ).toEqual({ ok: false, reason: "too_hard" });
  });
});

describe("scheduleForDate", () => {
  it.each(["2025-12-31", "2026-02-30", "", "2026-1-01"])("throws RangeError for %j", (date) => {
    expect(() => scheduleForDate(date)).toThrow(RangeError);
  });

  it("gives seven slots on the epoch, all from main", () => {
    const day = scheduleForDate(SCHEDULE_EPOCH);
    expect(day.slots).toHaveLength(7);
    expect(day.slots.every((s) => s.pool === "main" && s.cycle === 0)).toBe(true);
  });

  it("fills the special slots from their pools", () => {
    expect(
      scheduleForDate("2026-10-27")
        .slots.map((s) => s.pool)
        .slice(5),
    ).toEqual(["spooky", "spooky"]);
    const challenge = scheduleForDate("2026-12-17");
    expect(challenge.challenge).toBe(true);
    expect(challenge.slots[6]?.pool).toBe("wildcard");
  });

  it("never shares a theme between two consecutive dates in 2026 and 2027", () => {
    for (let i = 0; i < 730; i += 1) {
      const today = scheduleForDate(addDays(SCHEDULE_EPOCH, i)).slots.map((s) => s.themeId);
      const next = new Set(
        scheduleForDate(addDays(SCHEDULE_EPOCH, i + 1)).slots.map((s) => s.themeId),
      );
      expect(today.filter((id) => next.has(id))).toEqual([]);
    }
  });

  it("gives every scheduled day that passes validDay", () => {
    for (const date of ["2026-01-01", "2026-10-31", "2026-12-17", "2031-06-19"]) {
      expect(validDay(scheduleForDate(date).slots.map((s) => s.themeId))).toEqual({ ok: true });
    }
  });

  it("gives the same result from a warm and a cleared cache", async () => {
    const warm = scheduleForDate("2027-03-14");
    vi.resetModules();
    const fresh = await import("./rotation");
    expect(fresh.scheduleForDate("2027-03-14")).toEqual(warm);
  });
});
