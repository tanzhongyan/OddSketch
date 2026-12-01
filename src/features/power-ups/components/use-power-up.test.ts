import { describe, expect, it } from "vitest";
import { powerUpAppCodeOf, powerUpErrorMessage } from "./use-power-up";

describe("powerUpErrorMessage", () => {
  it("maps known contract app codes to plain user messages", () => {
    expect(powerUpErrorMessage({ data: { appCode: "insufficient_points" } })).toBe(
      "Not enough points to redeem that.",
    );
    expect(powerUpErrorMessage({ data: { appCode: "link_required" } })).toBe(
      "Link your account to use power-ups.",
    );
    expect(powerUpErrorMessage({ data: { appCode: "power_up_not_allowed" } })).toBe(
      "That power-up is not available right now.",
    );
    expect(powerUpErrorMessage({ data: { appCode: "power_up_limit" } })).toBe(
      "You already used a power-up here.",
    );
    expect(powerUpErrorMessage({ data: { appCode: "power_up_daily_limit" } })).toBe(
      "No power-ups left today.",
    );
    expect(powerUpErrorMessage({ data: { appCode: "round_closed" } })).toBe(
      "That round has already closed.",
    );
  });

  it("falls back for unknown or non-app errors", () => {
    expect(powerUpAppCodeOf(new Error("boom"))).toBeNull();
    expect(powerUpErrorMessage(new Error("boom"))).toBe(
      "Could not redeem that power-up. Try again.",
    );
    expect(powerUpErrorMessage(null)).toBe("Could not redeem that power-up. Try again.");
  });
});
