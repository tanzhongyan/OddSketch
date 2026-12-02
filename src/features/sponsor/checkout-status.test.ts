import { describe, expect, it } from "vitest";
import { CHECKOUT_POLL_MAX, checkoutBanner, nextPollMs } from "./checkout-status";

describe("nextPollMs", () => {
  it("keeps polling a pending order and stops on a final answer or the cap", () => {
    expect(nextPollMs("pending", 1)).toBeGreaterThan(0);
    expect(nextPollMs(undefined, 0)).toBeGreaterThan(0);
    expect(nextPollMs("paid", 2)).toBe(false);
    expect(nextPollMs("failed", 2)).toBe(false);
    expect(nextPollMs("pending", CHECKOUT_POLL_MAX)).toBe(false);
  });
});

describe("nextPollMs with errors", () => {
  it("stops after CHECKOUT_POLL_MAX reads even when every read errored", () => {
    // The page passes dataUpdateCount + errorUpdateCount, so failed reads count toward the cap.
    expect(nextPollMs(undefined, CHECKOUT_POLL_MAX - 1)).toBeGreaterThan(0);
    expect(nextPollMs(undefined, CHECKOUT_POLL_MAX)).toBe(false);
  });
});

describe("checkoutBanner", () => {
  it("shows nothing without a session id, so the query string alone never says paid", () => {
    expect(checkoutBanner({ sessionId: null, status: "paid", errored: false, polls: 0 })).toBe(
      "none",
    );
  });

  it("follows the server's answer for the session", () => {
    const base = { sessionId: "cs_1", errored: false, polls: 1 };
    expect(checkoutBanner({ ...base, status: undefined })).toBe("checking");
    expect(checkoutBanner({ ...base, status: "pending" })).toBe("checking");
    expect(checkoutBanner({ ...base, status: "paid" })).toBe("paid");
    expect(checkoutBanner({ ...base, status: "failed" })).toBe("failed");
  });

  it("gives up honestly when the read fails or stays pending", () => {
    expect(checkoutBanner({ sessionId: "cs_1", status: undefined, errored: true, polls: 1 })).toBe(
      "unconfirmed",
    );
    expect(
      checkoutBanner({
        sessionId: "cs_1",
        status: "pending",
        errored: false,
        polls: CHECKOUT_POLL_MAX,
      }),
    ).toBe("unconfirmed");
  });
});
