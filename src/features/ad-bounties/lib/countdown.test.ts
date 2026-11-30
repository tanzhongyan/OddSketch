import { describe, expect, it } from "vitest";
import { formatCountdown } from "./countdown";

describe("formatCountdown", () => {
  it.each([
    [0, "0s"],
    [-5000, "0s"],
    [1, "1s"],
    [12_000, "12s"],
    [65_000, "1m 05s"],
    [3_720_000, "1h 02m"],
    [90_000_000, "1d 1h"],
  ])("formats %d ms as %s", (ms, text) => {
    expect(formatCountdown(ms)).toBe(text);
  });
});
