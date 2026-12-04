import { afterEach, describe, expect, it, vi } from "vitest";
import {
  defaultDateRange,
  extractErrorInfo,
  formatCountOrNoData,
  formatMoney,
  formatPercent,
  formatPoints,
  formatUtcTimestamp,
  shiftUtcDate,
  utcToday,
  validateDateRange,
} from "./format";

describe("admin formatting and date helpers", () => {
  it("formats integer minor units with currency code", () => {
    expect(formatMoney(1500, "SGD")).toBe("SGD 15.00");
    expect(formatMoney(0, "usd")).toBe("USD 0.00");
    expect(formatMoney(-450, "SGD")).toBe("-SGD 4.50");
    expect(formatMoney(123456, "SGD")).toBe("SGD 1,234.56");
  });

  it("formats points and nullable counts/rates", () => {
    expect(formatPoints(4200)).toBe("4,200");
    expect(formatCountOrNoData(null)).toBe("No data");
    expect(formatCountOrNoData(42)).toBe("42");
    expect(formatPercent(null)).toBe("No data");
    expect(formatPercent(0.255)).toBe("25.5%");
  });

  it("formats UTC timestamps and computes date ranges", () => {
    expect(formatUtcTimestamp("2026-11-20T09:05:00.000Z")).toBe("2026-11-20 09:05 UTC");
    expect(shiftUtcDate("2026-11-20", -6)).toBe("2026-11-14");
    expect(defaultDateRange("2026-11-30", 30)).toEqual({
      from: "2026-11-01",
      to: "2026-11-30",
    });
  });

  it("validates 90-day cap and ordering", () => {
    expect(validateDateRange("2026-11-01", "2026-11-30")).toBeNull();
    expect(validateDateRange("2026-11-30", "2026-11-01")).toContain("before the start date");
    expect(validateDateRange("2026-01-01", "2026-05-01")).toContain("90 days");
  });

  it("extracts requestId and code from tRPC errors", () => {
    expect(
      extractErrorInfo({
        message: "Failed to load",
        data: { code: "INTERNAL_SERVER_ERROR", requestId: "req-99" },
      }),
    ).toEqual({
      message: "Failed to load",
      code: "INTERNAL_SERVER_ERROR",
      requestId: "req-99",
    });
  });
});

describe("admin formatting edge cases", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("formats zero, negative, sub-unit and very large money without float drift", () => {
    expect(formatMoney(0, "SGD")).toBe("SGD 0.00");
    expect(formatMoney(-1, "SGD")).toBe("-SGD 0.01");
    expect(formatMoney(5, "sgd")).toBe("SGD 0.05");
    expect(formatMoney(Number.MAX_SAFE_INTEGER, "SGD")).toBe("SGD 90,071,992,547,409.91");
    expect(formatMoney(1.9, "SGD")).toBe("SGD 0.01");
  });

  it("formats points and counts by truncating toward zero", () => {
    expect(formatPoints(0)).toBe("0");
    expect(formatPoints(-7.9)).toBe("-7");
    expect(formatCountOrNoData(-3.9)).toBe("-3");
    expect(formatCountOrNoData(0)).toBe("0");
    expect(formatCountOrNoData(Number.NaN)).toBe("No data");
  });

  it("formats rates at the edges and treats non-finite values as no data", () => {
    expect(formatPercent(0)).toBe("0.0%");
    expect(formatPercent(1.5)).toBe("150.0%");
    expect(formatPercent(Number.NaN)).toBe("No data");
    expect(formatPercent(Number.POSITIVE_INFINITY)).toBe("No data");
  });

  it("formats timestamps and returns invalid input unchanged", () => {
    expect(formatUtcTimestamp("2028-02-29T00:00:00.000Z")).toBe("2028-02-29 00:00 UTC");
    expect(formatUtcTimestamp("2026-12-31T23:59:59Z")).toBe("2026-12-31 23:59 UTC");
    expect(formatUtcTimestamp("not a date")).toBe("not a date");
  });

  it("uses the UTC calendar day for today", () => {
    expect(utcToday(new Date("2026-12-04T23:59:59.000Z"))).toBe("2026-12-04");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-01T00:00:00.000Z"));
    expect(utcToday()).toBe("2026-03-01");
  });

  it("shifts dates across month, year and leap-day boundaries", () => {
    expect(shiftUtcDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftUtcDate("2024-02-28", 1)).toBe("2024-02-29");
    expect(shiftUtcDate("2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftUtcDate("not-a-date", 1)).toBe("not-a-date");
  });

  it("builds default ranges of one day and of 30 days", () => {
    expect(defaultDateRange("2026-01-10", 1)).toEqual({ from: "2026-01-10", to: "2026-01-10" });
    expect(defaultDateRange("2026-12-04")).toEqual({ from: "2026-11-05", to: "2026-12-04" });
  });

  it("validates date shape, same-day ranges and the exact 90-day boundary", () => {
    expect(validateDateRange("2026-1-1", "2026-01-02")).toContain("valid YYYY-MM-DD");
    expect(validateDateRange("2026-01-02", "2026-01-02")).toBeNull();
    expect(validateDateRange("2026-01-01", "2026-04-01")).toBeNull();
    expect(validateDateRange("2026-01-01", "2026-04-02")).toContain("90 days");
    expect(validateDateRange("2026-01-01", "2026-01-09", 7)).toContain("7 days");
  });

  it("falls back to a generic message and null ids for odd error shapes", () => {
    expect(extractErrorInfo(null)).toEqual({
      message: "Something went wrong.",
      requestId: null,
      code: null,
    });
    expect(extractErrorInfo("boom")).toEqual({
      message: "Something went wrong.",
      requestId: null,
      code: null,
    });
    expect(extractErrorInfo({ message: "" })).toEqual({
      message: "Something went wrong.",
      requestId: null,
      code: null,
    });
    expect(extractErrorInfo({ message: "x", data: { code: 500, requestId: 7 } })).toEqual({
      message: "x",
      requestId: null,
      code: null,
    });
  });
});
