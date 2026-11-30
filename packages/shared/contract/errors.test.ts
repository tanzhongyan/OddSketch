import { describe, expect, it } from "vitest";
import {
  APP_ERROR_CODES,
  APP_ERROR_TABLE,
  CLOSE_CODES,
  TRPC_ERROR_CODES,
  TRPC_HTTP_STATUS,
} from "./index";

describe("error tables", () => {
  it("maps every app code to a known tRPC code", () => {
    expect(Object.keys(APP_ERROR_TABLE).sort()).toEqual([...APP_ERROR_CODES].sort());
    for (const row of Object.values(APP_ERROR_TABLE)) {
      expect(TRPC_ERROR_CODES).toContain(row.trpc);
    }
  });

  it("gives every tRPC code an HTTP status", () => {
    expect(Object.keys(TRPC_HTTP_STATUS).sort()).toEqual([...TRPC_ERROR_CODES].sort());
  });

  it("uses snake_case machine codes", () => {
    for (const code of APP_ERROR_CODES) expect(code).toMatch(/^[a-z]+(_[a-z]+)*$/);
  });

  it("keeps close codes in the private 4000 range and distinct", () => {
    const values = Object.values(CLOSE_CODES);
    expect(new Set(values).size).toBe(values.length);
    for (const value of values) expect(value).toBeGreaterThanOrEqual(4000);
  });
});
