import type { Cosmetic } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { saleState, validateCatalogueWrite } from "./rules";

const item: Cosmetic = {
  id: "chonk-digger",
  kind: "tool",
  name: "Chonk Digger",
  description: "Fat toy digger truck",
  image: "/cosmetics/chonk-digger.svg",
  rarity: "limited",
  obtain: "points",
  pricePoints: 2800,
  sponsorTier: null,
  stock: 250,
  endsAt: "2027-01-31",
  grantsPowerUp: null,
};

describe("saleState", () => {
  it("is on sale up to and including the end date", () => {
    expect(saleState(item, "2027-01-31")).toBe("on_sale");
  });

  it("is ended the day after the end date", () => {
    expect(saleState(item, "2027-02-01")).toBe("ended");
  });

  it("is sold out at stock 0", () => {
    expect(saleState({ ...item, stock: 0 }, "2026-12-01")).toBe("sold_out");
  });

  it("is retired once retired, before any other state", () => {
    expect(saleState({ ...item, stock: 0, retiredAt: new Date() }, "2027-02-01")).toBe("retired");
  });

  it("is not for sale when not sold for points", () => {
    expect(saleState({ ...item, obtain: "sponsor", stock: null, endsAt: null }, "2026-12-01")).toBe(
      "not_for_sale",
    );
  });
});

describe("validateCatalogueWrite", () => {
  it("accepts a valid new item", () => {
    expect(validateCatalogueWrite(null, item, 0)).toEqual({ ok: true });
  });

  it("refuses a broken field rule", () => {
    const result = validateCatalogueWrite(null, { ...item, stock: null }, 0);
    expect(result.ok).toBe(false);
  });

  it("refuses an id that is not a lower-case slug", () => {
    expect(validateCatalogueWrite(null, { ...item, id: "Chonk Digger" }, 0).ok).toBe(false);
    expect(validateCatalogueWrite(null, { ...item, id: "a".repeat(65) }, 0).ok).toBe(false);
  });

  it("refuses a kind or obtain change once someone owns it, and allows a price change", () => {
    expect(validateCatalogueWrite(item, { ...item, kind: "pen" }, 1).ok).toBe(false);
    expect(
      validateCatalogueWrite(
        item,
        {
          ...item,
          obtain: "event",
          rarity: "unobtainable",
          pricePoints: null,
          stock: null,
          endsAt: null,
        },
        1,
      ).ok,
    ).toBe(false);
    expect(validateCatalogueWrite(item, { ...item, pricePoints: 3000 }, 5)).toEqual({ ok: true });
    expect(validateCatalogueWrite(item, { ...item, kind: "pen" }, 0)).toEqual({ ok: true });
  });

  it("refuses an id change", () => {
    expect(validateCatalogueWrite(item, { ...item, id: "chonk-digger-2" }, 0).ok).toBe(false);
  });
});
