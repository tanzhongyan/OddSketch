import { describe, expect, it } from "vitest";
import { clampHandle } from "./handle";

describe("clampHandle", () => {
  it("trims surrounding spaces", () => {
    expect(clampHandle("  Ann  ")).toBe("Ann");
  });

  it("strips control characters", () => {
    expect(clampHandle("A\u0007nn\n")).toBe("Ann");
  });

  it("caps at 40 characters", () => {
    expect(clampHandle("a".repeat(60))).toBe("a".repeat(40));
  });

  it("falls back to Player under 3 characters", () => {
    expect(clampHandle("  ab ")).toBe("Player");
    expect(clampHandle("")).toBe("Player");
  });
});
