import { describe, expect, it } from "vitest";

describe("points feature barrel", () => {
  it("the barrel exports the ledger functions", async () => {
    const barrel = await import("./index");
    expect(barrel.earnPoints).toBeTypeOf("function");
    expect(barrel.spendPoints).toBeTypeOf("function");
    expect(barrel.balanceOf).toBeTypeOf("function");
    expect(barrel.LEDGER_REASONS).toContain("shop_purchase");
    expect(barrel.pointsEarnedOn).toBeTypeOf("function");
    expect(barrel.earnPlayPoints).toBeTypeOf("function");
  });
});
