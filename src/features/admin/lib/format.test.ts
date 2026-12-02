import { describe, expect, it } from "vitest";
import {
  defaultDateRange,
  extractErrorInfo,
  formatCountOrNoData,
  formatMoney,
  formatPercent,
  formatPoints,
  formatUtcTimestamp,
  shiftUtcDate,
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
