import { describe, expect, it } from "vitest";
import { backoffMs } from "./reconnect";

describe("backoffMs", () => {
  it("doubles and caps at 5 seconds", () => {
    expect([0, 1, 2, 3, 4, 5, 20].map(backoffMs)).toEqual([250, 500, 1000, 2000, 4000, 5000, 5000]);
  });
});
