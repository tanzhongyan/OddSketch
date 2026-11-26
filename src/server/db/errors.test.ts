import { describe, expect, it } from "vitest";
import { isUniqueViolation } from "./errors";

describe("isUniqueViolation", () => {
  it("returns true for a direct object with code 23505", () => {
    expect(isUniqueViolation({ code: "23505" })).toBe(true);
  });

  it("returns true for an Error with cause code 23505", () => {
    expect(isUniqueViolation(new Error("x", { cause: { code: "23505" } }))).toBe(true);
  });

  it("returns true for a two-level cause chain", () => {
    const err = new Error("outer", {
      cause: new Error("inner", { cause: { code: "23505" } }),
    });
    expect(isUniqueViolation(err)).toBe(true);
  });

  it("returns false for a different Postgres error code", () => {
    expect(isUniqueViolation({ code: "23503" })).toBe(false);
  });

  it("returns false for null, string, and undefined", () => {
    expect(isUniqueViolation(null)).toBe(false);
    expect(isUniqueViolation("23505")).toBe(false);
    expect(isUniqueViolation(undefined)).toBe(false);
  });
});
