import { routeFixtures } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { summarizeRevenueByCurrency } from "./revenue-view";

describe("revenue screen helpers", () => {
  it("sums integer minor units per currency without floats", () => {
    const totals = summarizeRevenueByCurrency([
      ...routeFixtures["admin.analytics.revenue"],
      {
        month: "2026-11",
        tier: "sgd-5",
        currency: "SGD",
        paidCount: 3,
        paidMinor: 1500,
        refundedCount: 0,
        refundedMinor: 0,
        disputedCount: 1,
        disputedMinor: 500,
        netMinor: 1500,
      },
    ]);
    expect(totals).toEqual([
      {
        currency: "SGD",
        paidCount: 7,
        paidMinor: 7500,
        refundedCount: 1,
        refundedMinor: 1500,
        disputedCount: 1,
        disputedMinor: 500,
        netMinor: 6000,
      },
    ]);
  });

  it("returns an empty array when there are no orders", () => {
    expect(summarizeRevenueByCurrency([])).toEqual([]);
  });
});
