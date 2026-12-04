import { type AdminItem, POWER_UP_PRICE_FLOOR } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import {
  adminItemToFormValues,
  buildItemInput,
  defaultItemFormValues,
  type ItemFormValues,
  itemStateLabel,
  parseItemServerErrors,
  validateItemArtDimensions,
  validateItemArtFile,
  validatePowerUpPrice,
} from "./shop-helpers";

/** Form values that pass every check; each test overrides the field it probes. */
function validItem(overrides: Partial<ItemFormValues> = {}): ItemFormValues {
  return { ...defaultItemFormValues(), id: "goldie", name: "Goldie", ...overrides };
}

const ADMIN_ITEM: AdminItem = {
  id: "goldie",
  kind: "tool",
  name: "Goldie",
  description: "Shiny",
  image: "/cosmetics/goldie.svg",
  rarity: "limited",
  obtain: "points",
  pricePoints: 300,
  sponsorTier: null,
  stock: 0,
  endsAt: "2026-12-31",
  grantsPowerUp: "peek",
  unitsSold: 0,
  state: "sold_out",
  retiredAt: null,
};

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
        sponsorTier: "usd-4",
      },
      false,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.sponsorTier).toContain("super-admin");
    }
  });

  it("allows staff to save non-sponsor edits on an existing sponsor item while preserving its tier", () => {
    const result = buildItemInput(
      {
        ...defaultItemFormValues(),
        id: "goldie",
        name: "Goldie Deluxe",
        rarity: "unobtainable",
        obtain: "sponsor",
        pricePoints: "",
        sponsorTier: "usd-4",
        description: "Updated description",
      },
      false,
      { obtain: "sponsor", sponsorTier: "usd-4" },
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.obtain).toBe("sponsor");
      expect(result.data.sponsorTier).toBe("usd-4");
      expect(result.data.name).toBe("Goldie Deluxe");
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

describe("itemStateLabel", () => {
  it("names every item state for the admin list", () => {
    expect(itemStateLabel("on_sale")).toBe("On sale");
    expect(itemStateLabel("sold_out")).toBe("Sold out");
    expect(itemStateLabel("ended")).toBe("Ended");
    expect(itemStateLabel("retired")).toBe("Retired");
    expect(itemStateLabel("not_for_sale")).toBe("Not for sale");
  });
});

describe("adminItemToFormValues", () => {
  it("turns each stored value into a form string and blanks the nulls", () => {
    expect(adminItemToFormValues(ADMIN_ITEM)).toEqual({
      id: "goldie",
      name: "Goldie",
      kind: "tool",
      rarity: "limited",
      obtain: "points",
      pricePoints: "300",
      sponsorTier: "",
      stock: "0",
      endsAt: "2026-12-31",
      grantsPowerUp: "peek",
      description: "Shiny",
      image: "/cosmetics/goldie.svg",
    });
  });

  it("keeps a zero stock as '0' and maps null price, stock, end date and power-up to blank or none", () => {
    const values = adminItemToFormValues({
      ...ADMIN_ITEM,
      obtain: "sponsor",
      sponsorTier: "usd-4",
      pricePoints: null,
      stock: null,
      endsAt: null,
      grantsPowerUp: null,
    });
    expect(values).toMatchObject({
      pricePoints: "",
      sponsorTier: "usd-4",
      stock: "",
      endsAt: "",
      grantsPowerUp: "none",
    });
  });
});

describe("buildItemInput", () => {
  it("builds the item payload with trimmed text and only the fields its kind uses", () => {
    const result = buildItemInput(
      validItem({ name: "  Goldie  ", description: " Shiny ", image: " /cosmetics/a.svg " }),
      false,
    );
    expect(result).toEqual({
      ok: true,
      data: {
        id: "goldie",
        name: "Goldie",
        kind: "tool",
        rarity: "common",
        obtain: "points",
        pricePoints: 300,
        sponsorTier: null,
        stock: null,
        endsAt: null,
        grantsPowerUp: null,
        description: "Shiny",
        image: "/cosmetics/a.svg",
      },
    });
  });

  it("accepts an id of 1 to 64 lower-case slug characters and rejects other forms", () => {
    expect(buildItemInput(validItem({ id: "a".repeat(64) }), false).ok).toBe(true);
    expect(buildItemInput(validItem({ id: "a-1" }), false).ok).toBe(true);
    for (const bad of ["", "Bad_Id", "has space", "a".repeat(65)]) {
      const result = buildItemInput(validItem({ id: bad }), false);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.errors.id).toBe(
          "Use a lower-case slug (a-z, 0-9, dashes), max 64 characters.",
        );
      }
    }
  });

  it("requires a name of 1 to 40 characters after trimming", () => {
    expect(buildItemInput(validItem({ name: "a".repeat(40) }), false).ok).toBe(true);
    const tooLong = buildItemInput(validItem({ name: "a".repeat(41) }), false);
    expect(tooLong).toMatchObject({
      ok: false,
      errors: { name: "Name must be 1 to 40 characters." },
    });
    const blank = buildItemInput(validItem({ name: "   " }), false);
    expect(blank).toMatchObject({
      ok: false,
      errors: { name: "Name must be 1 to 40 characters." },
    });
  });

  it("allows an 80 character description and rejects 81", () => {
    expect(buildItemInput(validItem({ description: "d".repeat(80) }), false).ok).toBe(true);
    expect(buildItemInput(validItem({ description: "d".repeat(81) }), false)).toMatchObject({
      ok: false,
      errors: { description: "Description can be at most 80 characters." },
    });
  });

  it("requires an image path", () => {
    expect(buildItemInput(validItem({ image: "   " }), false)).toMatchObject({
      ok: false,
      errors: { image: "Provide an image path or upload PNG/WebP art." },
    });
  });

  it("requires a whole points price of at least 1 only for points items", () => {
    const msg = "Points price must be a whole number of at least 1.";
    for (const bad of ["0", "1.5", "", "abc"]) {
      expect(buildItemInput(validItem({ pricePoints: bad }), false)).toMatchObject({
        ok: false,
        errors: { pricePoints: msg },
      });
    }
    expect(buildItemInput(validItem({ pricePoints: "1" }), false)).toMatchObject({
      ok: true,
      data: { pricePoints: 1 },
    });
    const starter = buildItemInput(validItem({ obtain: "starter", pricePoints: "abc" }), false);
    expect(starter).toMatchObject({ ok: true, data: { pricePoints: null } });
  });

  it("requires a stock of 0 or more and an end date for limited items, and ignores both otherwise", () => {
    const limited = validItem({ rarity: "limited", stock: "0", endsAt: "2026-12-31" });
    expect(buildItemInput(limited, false)).toMatchObject({
      ok: true,
      data: { stock: 0, endsAt: "2026-12-31" },
    });
    for (const bad of ["", "-1", "2.5"]) {
      expect(buildItemInput({ ...limited, stock: bad }, false)).toMatchObject({
        ok: false,
        errors: { stock: "Limited items need a whole-number stock (0 or more)." },
      });
    }
    for (const bad of ["", "2026-12-31T00:00", "31-12-2026"]) {
      expect(buildItemInput({ ...limited, endsAt: bad }, false)).toMatchObject({
        ok: false,
        errors: { endsAt: "Limited items need a UTC end date (YYYY-MM-DD)." },
      });
    }
    expect(
      buildItemInput(validItem({ rarity: "common", stock: "5", endsAt: "bad" }), false),
    ).toMatchObject({ ok: true, data: { stock: null, endsAt: null } });
  });

  it("lets a super-admin set any sponsor tier, requires one, and maps the power-up choice", () => {
    const sponsor = validItem({ obtain: "sponsor", sponsorTier: " usd-4 " });
    expect(buildItemInput(sponsor, true)).toMatchObject({
      ok: true,
      data: { obtain: "sponsor", sponsorTier: "usd-4", pricePoints: null },
    });
    expect(buildItemInput({ ...sponsor, sponsorTier: "   " }, true)).toMatchObject({
      ok: false,
      errors: { sponsorTier: "Pick a sponsor tier." },
    });
    expect(buildItemInput(validItem({ grantsPowerUp: "peek" }), false)).toMatchObject({
      ok: true,
      data: { grantsPowerUp: "peek" },
    });
  });

  it("refuses staff a sponsor tier unless they keep the tier of an existing sponsor item", () => {
    const sponsor = validItem({ obtain: "sponsor", sponsorTier: "usd-10" });
    expect(buildItemInput(sponsor, false)).toMatchObject({
      ok: false,
      errors: { sponsorTier: "Only a super-admin can set a sponsor tier." },
    });
    expect(buildItemInput(sponsor, false, { obtain: "points", sponsorTier: null })).toMatchObject({
      ok: false,
      errors: { sponsorTier: "Only a super-admin can set a sponsor tier." },
    });
    expect(
      buildItemInput(sponsor, false, { obtain: "sponsor", sponsorTier: "usd-2" }),
    ).toMatchObject({ ok: true, data: { sponsorTier: "usd-2" } });
  });

  it("drops a sponsor tier typed on a non-sponsor item", () => {
    expect(
      buildItemInput(validItem({ obtain: "points", sponsorTier: "usd-4" }), true),
    ).toMatchObject({
      ok: true,
      data: { sponsorTier: null },
    });
  });
});

describe("parseItemServerErrors", () => {
  it("maps known field keys and skips unknown keys and parts without a colon", () => {
    expect(parseItemServerErrors("stock: a; bogus: b; no colon here")).toEqual({ stock: "a" });
    expect(parseItemServerErrors("name: Too long; pricePoints: 0")).toEqual({
      name: "Too long",
      pricePoints: "0",
    });
  });

  it("puts the whole message on the form when no known field is named", () => {
    expect(parseItemServerErrors("bogus: nope")).toEqual({ form: "bogus: nope" });
    expect(parseItemServerErrors(":leading colon")).toEqual({ form: ":leading colon" });
    expect(parseItemServerErrors("Something failed")).toEqual({ form: "Something failed" });
  });
});

describe("item art checks", () => {
  it("accepts PNG and WebP up to 128 KiB and rejects other types and sizes", () => {
    expect(validateItemArtFile({ type: "image/png", size: 1 })).toBeNull();
    expect(validateItemArtFile({ type: "image/webp", size: 131_072 })).toBeNull();
    expect(validateItemArtFile({ type: "image/jpeg", size: 1 })).toBe(
      "Item art must be a PNG or WebP image.",
    );
    expect(validateItemArtFile({ type: "image/png", size: 131_073 })).toBe(
      "Art is too large (max 128 KiB).",
    );
  });

  it("accepts art up to 512 px per side and names the size when either side is larger", () => {
    expect(validateItemArtDimensions(512, 512)).toBeNull();
    expect(validateItemArtDimensions(513, 1)).toBe(
      "Art must be at most 512 px per side (got 513×1).",
    );
    expect(validateItemArtDimensions(1, 513)).toBe(
      "Art must be at most 512 px per side (got 1×513).",
    );
  });
});

describe("validatePowerUpPrice", () => {
  it("accepts whole prices from 1 to 10,000 for every power-up", () => {
    expect(validatePowerUpPrice("extra_time", "1")).toBeNull();
    expect(validatePowerUpPrice("extra_time", "10000")).toBeNull();
    for (const bad of ["0", "10001", "1.5", "", "abc"]) {
      expect(validatePowerUpPrice("extra_time", bad)).toBe(
        "Price must be a whole number from 1 to 10,000 points.",
      );
    }
  });

  it(`requires peek and hint to cost more than the ${POWER_UP_PRICE_FLOOR}-point floor`, () => {
    for (const id of ["peek", "hint"] as const) {
      expect(validatePowerUpPrice(id, String(POWER_UP_PRICE_FLOOR))).toBe(
        `Price for ${id} must be above ${POWER_UP_PRICE_FLOOR} points.`,
      );
      expect(validatePowerUpPrice(id, String(POWER_UP_PRICE_FLOOR + 1))).toBeNull();
    }
    expect(validatePowerUpPrice("extra_time", String(POWER_UP_PRICE_FLOOR))).toBeNull();
  });
});
