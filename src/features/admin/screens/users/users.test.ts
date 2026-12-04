import { afterEach, describe, expect, it, vi } from "vitest";
import {
  adjustPointsConfirmCopy,
  newIdempotencyKey,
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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("userActionRestriction edges", () => {
  it("lets an empty viewer id through the self check and still blocks admin targets", () => {
    expect(userActionRestriction("", null, "")).toBeNull();
    expect(userActionRestriction("u-2", "staff", "")).toContain("another admin");
  });

  it("reports the self restriction first, even when the target is also an admin", () => {
    expect(userActionRestriction("u-1", "super_admin", "u-1")).toBe(
      "You cannot adjust points or ban your own account.",
    );
  });
});

describe("validatePointsDelta edges", () => {
  it("trims spaces and accepts the exact ±5,000 limits", () => {
    expect(validatePointsDelta("  50  ")).toEqual({ ok: true, delta: 50 });
    expect(validatePointsDelta("5000")).toEqual({ ok: true, delta: 5000 });
    expect(validatePointsDelta("-5000")).toEqual({ ok: true, delta: -5000 });
  });

  it("rejects a plus sign, exponent, empty text and a negative zero as not a whole number or zero", () => {
    expect(validatePointsDelta("+5")).toEqual({
      ok: false,
      error: "Enter a whole number (positive or negative).",
    });
    expect(validatePointsDelta("1e3")).toMatchObject({ ok: false });
    expect(validatePointsDelta("")).toMatchObject({ ok: false });
    expect(validatePointsDelta("-0")).toEqual({
      ok: false,
      error: "Adjustment must be a non-zero whole number.",
    });
  });

  it("rejects a value past the safe integer range with the non-zero message", () => {
    expect(validatePointsDelta("99999999999999999999")).toEqual({
      ok: false,
      error: "Adjustment must be a non-zero whole number.",
    });
  });

  it("names both bounds when the delta is outside ±5,000", () => {
    expect(validatePointsDelta("5001")).toEqual({
      ok: false,
      error: "Adjustment must be between -5,000 and +5,000.",
    });
    expect(validatePointsDelta("-5001")).toMatchObject({ ok: false });
  });
});

describe("newIdempotencyKey", () => {
  it("returns a UUID v4 from crypto.randomUUID when the platform has it", () => {
    expect(newIdempotencyKey()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    vi.stubGlobal("crypto", { randomUUID: () => "11111111-2222-4333-8444-555555555555" });
    expect(newIdempotencyKey()).toBe("11111111-2222-4333-8444-555555555555");
  });

  it("falls back to a fixed v4-shaped key when randomUUID is missing", () => {
    vi.stubGlobal("crypto", {});
    expect(newIdempotencyKey()).toBe("00000000-0000-4000-8000-000000000000");
  });
});

describe("adjustPointsConfirmCopy", () => {
  it("words a deduction as a removal and flags it destructive", () => {
    expect(adjustPointsConfirmCopy("Moody Teapot 4821", -200)).toEqual({
      title: "Remove 200 points?",
      confirmLabel: "Remove 200 points",
      targetName: "Moody Teapot 4821",
      description:
        "Removes 200 points from this player's balance and writes an audit row. It cannot be undone except by another adjustment.",
      destructive: true,
    });
  });

  it("formats large amounts with thousands separators and does not flag a grant as destructive", () => {
    const copy = adjustPointsConfirmCopy("Moody Teapot 4821", 5000);
    expect(copy.title).toBe("Add 5,000 points?");
    expect(copy.destructive).toBe(false);
  });
});
