import { describe, expect, it } from "vitest";
import { classifySubmitError, planRetry, retryDelayMs } from "./submit-outcome";

describe("submit outcome classification and retry delay", () => {
  it("a fetch TypeError is offline", () => {
    expect(classifySubmitError(new TypeError("Failed to fetch"))).toEqual({
      kind: "offline",
    });
  });

  it("INTERNAL_SERVER_ERROR is offline (retry later)", () => {
    expect(classifySubmitError({ data: { code: "INTERNAL_SERVER_ERROR" } })).toEqual({
      kind: "offline",
    });
  });

  it("BAD_REQUEST is rejected", () => {
    expect(classifySubmitError({ data: { code: "BAD_REQUEST" } })).toEqual({
      kind: "rejected",
    });
  });

  it("UNAUTHORIZED asks for sign-in", () => {
    expect(classifySubmitError({ data: { code: "UNAUTHORIZED" } })).toEqual({
      kind: "sign-in",
    });
  });

  it("TOO_MANY_REQUESTS waits retryAfterSeconds", () => {
    expect(
      classifySubmitError({
        data: { code: "TOO_MANY_REQUESTS", retryAfterSeconds: 7 },
      }),
    ).toEqual({ kind: "rate-limited", waitMs: 7000 });
  });

  it("a missing, zero, negative, NaN or huge retryAfterSeconds falls back to 5 s and is capped at 60 s", () => {
    expect(retryDelayMs(undefined)).toBe(5000);
    expect(retryDelayMs(0)).toBe(5000);
    expect(retryDelayMs(-3)).toBe(5000);
    expect(retryDelayMs(Number.NaN)).toBe(5000);
    expect(retryDelayMs(600)).toBe(60000);
  });

  it("null and non-objects are offline", () => {
    expect(classifySubmitError(null)).toEqual({ kind: "offline" });
    expect(classifySubmitError("x")).toEqual({ kind: "offline" });
  });

  it("planRetry: rate-limited resends after waitMs and keeps the pending entry", () => {
    expect(planRetry({ kind: "rate-limited", waitMs: 7000 }, { signInRetried: false })).toEqual({
      action: "resend-after",
      ms: 7000,
    });
  });

  it("planRetry: sign-in signs in and resends once, then gives up as rejected", () => {
    expect(planRetry({ kind: "sign-in" }, { signInRetried: false })).toEqual({
      action: "sign-in-then-resend",
    });
    expect(planRetry({ kind: "sign-in" }, { signInRetried: true })).toEqual({ action: "discard" });
  });

  it("planRetry: offline waits for the online event, rejected discards", () => {
    expect(planRetry({ kind: "offline" }, { signInRetried: false })).toEqual({
      action: "wait-online",
    });
    expect(planRetry({ kind: "rejected" }, { signInRetried: false })).toEqual({
      action: "discard",
    });
  });
});
