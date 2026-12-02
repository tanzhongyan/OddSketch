import { describe, expect, it } from "vitest";
import {
  buildItemInput,
  defaultItemFormValues,
  parseItemServerErrors,
  validateItemArtFile,
  validatePowerUpPrice,
} from "./shop-helpers";

describe("admin shop and power-ups helpers", () => {
  it("parses server field errors while keeping field mapping intact", () => {
    expect(
      parseItemServerErrors("stock: Stock cannot be below 3 sold; endsAt: Cannot extend end date"),
    ).toEqual({
      stock: "Stock cannot be below 3 sold",
      endsAt: "Cannot extend end date",
    });
  });

  it("blocks sponsor tier assignment for staff", () => {
    const result = buildItemInput(
      {
        ...defaultItemFormValues(),
        id: "goldie",
        name: "Goldie",
        rarity: "unobtainable",
        obtain: "sponsor",
        pricePoints: "",
        sponsorTier: "sgd-15",
      },
      false,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.sponsorTier).toContain("super-admin");
    }
  });

  it("enforces power-up price floor for peek and hint", () => {
    expect(validatePowerUpPrice("peek", "70")).toContain("above 70");
    expect(validatePowerUpPrice("hint", "65")).toContain("above 70");
    expect(validatePowerUpPrice("peek", "150")).toBeNull();
    expect(validatePowerUpPrice("extra_time", "50")).toBeNull();
    expect(validateItemArtFile({ type: "image/jpeg", size: 2000 })).toContain("PNG or WebP");
  });
});
