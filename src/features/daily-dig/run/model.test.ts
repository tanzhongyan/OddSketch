import { POWER_UP_PRICE_FLOOR } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { TIER_METRES } from "./model";

describe("TIER_METRES", () => {
  it("sets the power-up price floor to the deepest tier", () => {
    expect(POWER_UP_PRICE_FLOOR).toBe(TIER_METRES.moonstone);
  });
});
