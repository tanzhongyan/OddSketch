import type { PowerUpOffer, PowerUpsUseOutput } from "@repo/shared/contract";
import { describe, expect, it, vi } from "vitest";
import { createRedeemCallbacks, powerUpAppCodeOf, powerUpErrorMessage } from "./use-power-up";

const PEEK_OFFER: PowerUpOffer = {
  id: "peek",
  name: "Peek",
  effect: "See 6 doodles",
  modes: ["ranked", "practice", "room"],
  pricePoints: 150,
  held: 0,
  freeToday: 0,
};

const USED_OUTPUT: PowerUpsUseOutput = {
  balance: 100,
  held: 0,
  paidWith: "points",
  proof: null,
};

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

describe("createRedeemCallbacks", () => {
  it("applies, dismisses, and invalidates when the in-flight redeem is still active", () => {
    const invalidateList = vi.fn();
    const dismiss = vi.fn();
    const onApplied = vi.fn();
    const setError = vi.fn();

    const cbs = createRedeemCallbacks({
      offer: PEEK_OFFER,
      idempotencyKey: "k-1",
      isCurrent: (k) => k === "k-1",
      invalidateList,
      dismiss,
      onApplied,
      setError,
    });

    cbs.onSuccess(USED_OUTPUT);

    expect(invalidateList).toHaveBeenCalledTimes(1);
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(onApplied).toHaveBeenCalledWith({
      powerUpId: "peek",
      roundMs: 30_000,
      result: USED_OUTPUT,
      message: "Redeemed Peek",
    });
    expect(setError).not.toHaveBeenCalled();
  });

  it("ignores stale success after dismiss() without suppressing powerups.list invalidation", () => {
    let activeKey: string | null = "k-1";
    const invalidateList = vi.fn();
    const dismiss = vi.fn();
    const onApplied = vi.fn();
    const setError = vi.fn();

    const cbs = createRedeemCallbacks({
      offer: PEEK_OFFER,
      idempotencyKey: "k-1",
      isCurrent: (k) => activeKey === k,
      invalidateList,
      dismiss,
      onApplied,
      setError,
    });

    activeKey = null; // e.g., dismiss() on fuse pop, or reopened dialog with "k-2"
    cbs.onSuccess(USED_OUTPUT);

    expect(invalidateList).toHaveBeenCalledTimes(1);
    expect(dismiss).not.toHaveBeenCalled();
    expect(onApplied).not.toHaveBeenCalled();
  });

  it("ignores stale error after dismiss() and invalidates list only on known app errors", () => {
    let activeKey: string | null = "k-1";
    const invalidateList = vi.fn();
    const dismiss = vi.fn();
    const onApplied = vi.fn();
    const setError = vi.fn();

    const cbs = createRedeemCallbacks({
      offer: PEEK_OFFER,
      idempotencyKey: "k-1",
      isCurrent: (k) => activeKey === k,
      invalidateList,
      dismiss,
      onApplied,
      setError,
    });

    activeKey = "k-2";
    cbs.onError({ data: { appCode: "round_closed" } });
    expect(invalidateList).toHaveBeenCalledTimes(1);
    expect(setError).not.toHaveBeenCalled();

    activeKey = "k-1";
    cbs.onError(new Error("network"));
    expect(invalidateList).toHaveBeenCalledTimes(1);
    expect(setError).toHaveBeenCalledWith("Could not redeem that power-up. Try again.");
  });
});
