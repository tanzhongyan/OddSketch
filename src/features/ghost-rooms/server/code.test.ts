import { describe, expect, it, vi } from "vitest";
import { generateRoomCode, pickFreeCode } from "./code";

describe("code generation", () => {
  it("returns a 4-letter upper-case code", async () => {
    const code = await pickFreeCode(async () => true);
    expect(code).toBeDefined();
    expect(code).toMatch(/^[A-Z]{4}$/);
    expect(generateRoomCode()).toMatch(/^[A-Z]{4}$/);
  });

  it("draws from crypto, never Math.random", () => {
    const math = vi.spyOn(Math, "random");
    const crypto = vi.spyOn(globalThis.crypto, "getRandomValues");
    generateRoomCode();
    expect(math).not.toHaveBeenCalled();
    expect(crypto).toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it("retries up to 5 times then returns null", async () => {
    let attempts = 0;
    const code = await pickFreeCode(async () => {
      attempts++;
      return false;
    });
    expect(attempts).toBe(5);
    expect(code).toBeNull();
  });

  it("returns the first free code", async () => {
    let attempts = 0;
    const code = await pickFreeCode(async () => {
      attempts++;
      return attempts === 3;
    });
    expect(attempts).toBe(3);
    expect(code).toMatch(/^[A-Z]{4}$/);
  });
});
