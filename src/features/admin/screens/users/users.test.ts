import { describe, expect, it } from "vitest";
import {
  adjustPointsConfirmCopy,
  userActionRestriction,
  validatePointsDelta,
} from "./users-helpers";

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

  it("words the points confirm with the signed amount and the player", () => {
    const grant = adjustPointsConfirmCopy("Moody Teapot 4821", 50);
    expect(grant.title).toBe("Add 50 points?");
    expect(grant.confirmLabel).toBe("Add 50 points");
    expect(grant.targetName).toBe("Moody Teapot 4821");
    expect(grant.destructive).toBe(false);
    const take = adjustPointsConfirmCopy("Moody Teapot 4821", -1200);
    expect(take.title).toBe("Remove 1,200 points?");
    expect(take.confirmLabel).toBe("Remove 1,200 points");
    expect(take.destructive).toBe(true);
  });
});
