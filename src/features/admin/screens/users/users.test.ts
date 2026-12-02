import { describe, expect, it } from "vitest";
import { userActionRestriction, validatePointsDelta } from "./users-helpers";

describe("admin users helpers", () => {
  it("explains self and admin target restrictions", () => {
    expect(userActionRestriction("u-1", null, "u-1")).toContain("your own account");
    expect(userActionRestriction("u-2", "staff", "u-1")).toContain("another admin");
    expect(userActionRestriction("u-2", "super_admin", "u-1")).toContain("another admin");
    expect(userActionRestriction("u-2", null, "u-1")).toBeNull();
  });

  it("validates non-zero whole points delta within ±5,000", () => {
    expect(validatePointsDelta("0")).toEqual({
      ok: false,
      error: "Adjustment must be a non-zero whole number.",
    });
    expect(validatePointsDelta("5001").ok).toBe(false);
    expect(validatePointsDelta("-5001").ok).toBe(false);
    expect(validatePointsDelta("12.5").ok).toBe(false);
    expect(validatePointsDelta("50")).toEqual({ ok: true, delta: 50 });
    expect(validatePointsDelta("-200")).toEqual({ ok: true, delta: -200 });
  });
});
