import type { ItemInput } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { checkItemChange, type ExistingItem } from "./item-rules";

const now = new Date("2026-12-01T12:00:00.000Z");

const baseLimited: ExistingItem = {
  id: "chonk-digger",
  kind: "tool",
  name: "Chonk Digger",
  description: "Fat toy digger truck",
  image: "/cosmetics/chonk-digger.svg",
  rarity: "limited",
  obtain: "points",
  pricePoints: 2800,
  sponsorTier: null,
  stock: 10,
  endsAt: "2026-12-31",
  grantsPowerUp: null,
  retiredAt: null,
};

const sponsorItem: ItemInput = {
  id: "goldie-two",
  kind: "character",
  name: "Goldie Two",
  description: "Supporter exclusive",
  image: "/cosmetics/goldie.svg",
  rarity: "unobtainable",
  obtain: "sponsor",
  pricePoints: null,
  sponsorTier: "sgd-15",
  stock: null,
  endsAt: null,
  grantsPowerUp: null,
};

describe("checkItemChange", () => {
  it("accepts a valid create and price update by staff", () => {
    expect(checkItemChange(null, baseLimited, 0, now, "staff")).toEqual({ ok: true });
    expect(
      checkItemChange(baseLimited, { ...baseLimited, pricePoints: 3000 }, 2, now, "staff"),
    ).toEqual({ ok: true });
  });

  it("7.5: rejects stock below units sold and names that number", () => {
    const res = checkItemChange(baseLimited, { ...baseLimited, stock: 2 }, 3, now, "staff");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.issues).toContainEqual(
        expect.objectContaining({ path: "stock", message: expect.stringContaining("3 sold") }),
      );
    }
  });

  it("7.5 + metadata edits: allows metadata edits on sold-out and low-stock limited items without changing stock", () => {
    const soldOut: ExistingItem = { ...baseLimited, stock: 0 };
    expect(
      checkItemChange(
        soldOut,
        { ...soldOut, name: "Chonk Digger (Archive)", description: "Sold out edition" },
        5,
        now,
        "staff",
      ),
    ).toEqual({ ok: true });

    const lowStock: ExistingItem = { ...baseLimited, stock: 2 };
    expect(
      checkItemChange(
        lowStock,
        { ...lowStock, name: "Chonk Digger v2", pricePoints: 3200 },
        8,
        now,
        "staff",
      ),
    ).toEqual({ ok: true });
  });

  it("7.6: rejects higher stock or later end date once a limited item is sold out", () => {
    const soldOut: ExistingItem = { ...baseLimited, stock: 0 };
    const restock = checkItemChange(soldOut, { ...soldOut, stock: 5 }, 0, now, "super_admin");
    expect(restock.ok).toBe(false);
    if (!restock.ok) {
      expect(restock.issues.some((i) => i.path === "stock")).toBe(true);
    }

    const extend = checkItemChange(
      soldOut,
      { ...soldOut, endsAt: "2027-01-15" },
      0,
      now,
      "super_admin",
    );
    expect(extend.ok).toBe(false);
    if (!extend.ok) {
      expect(extend.issues.some((i) => i.path === "endsAt")).toBe(true);
    }
  });

  it("7.6: rejects higher stock or later end date once a limited item has ended", () => {
    const ended: ExistingItem = { ...baseLimited, stock: 4, endsAt: "2026-11-30" };
    const restock = checkItemChange(ended, { ...ended, stock: 6 }, 0, now, "super_admin");
    expect(restock.ok).toBe(false);
    if (!restock.ok) expect(restock.issues.some((i) => i.path === "stock")).toBe(true);

    const extend = checkItemChange(
      ended,
      { ...ended, endsAt: "2026-12-10" },
      0,
      now,
      "super_admin",
    );
    expect(extend.ok).toBe(false);
    if (!extend.ok) expect(extend.issues.some((i) => i.path === "endsAt")).toBe(true);
  });

  it("7.11: rejects setting or changing sponsorTier by staff, allows super_admin", () => {
    const staffCreate = checkItemChange(null, sponsorItem, 0, now, "staff");
    expect(staffCreate.ok).toBe(false);
    if (!staffCreate.ok)
      expect(staffCreate.issues.some((i) => i.path === "sponsorTier")).toBe(true);

    expect(checkItemChange(null, sponsorItem, 0, now, "super_admin")).toEqual({ ok: true });

    const existingSponsor: ExistingItem = { ...sponsorItem, retiredAt: null };
    const staffTierEdit = checkItemChange(
      existingSponsor,
      { ...sponsorItem, sponsorTier: "sgd-50" },
      0,
      now,
      "staff",
    );
    expect(staffTierEdit.ok).toBe(false);

    // Staff may still fix the name/description of a sponsor item without changing its tier.
    expect(
      checkItemChange(existingSponsor, { ...sponsorItem, name: "Goldie II" }, 1, now, "staff"),
    ).toEqual({ ok: true });
  });

  it("rejects editing a retired item or changing kind/obtain when owned", () => {
    const retired: ExistingItem = { ...baseLimited, retiredAt: new Date("2026-11-01T00:00:00Z") };
    expect(
      checkItemChange(retired, { ...baseLimited, name: "Renamed" }, 0, now, "super_admin").ok,
    ).toBe(false);
    expect(
      checkItemChange(baseLimited, { ...baseLimited, kind: "frame" }, 1, now, "super_admin").ok,
    ).toBe(false);
  });
});
