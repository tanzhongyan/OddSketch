import { describe, expect, it } from "vitest";
import { isShopEnabled, shopFlagFromQuery } from "./flag";

describe("isShopEnabled", () => {
  it("is off in production and on elsewhere when nothing is set", () => {
    expect(isShopEnabled({ override: undefined, production: true })).toBe(false);
    expect(isShopEnabled({ override: undefined, production: false })).toBe(true);
  });

  it("reads the boolean from the override", () => {
    expect(isShopEnabled({ override: '{"cosmetics_shop":true}', production: true })).toBe(true);
    expect(isShopEnabled({ override: '{"cosmetics_shop":false}', production: false })).toBe(false);
  });

  it.each(["not json", "[]", '{"cosmetics_shop":"yes"}', "{}"])(
    "falls back to the safe default for %s",
    (override) => {
      expect(isShopEnabled({ override, production: true })).toBe(false);
      expect(isShopEnabled({ override, production: false })).toBe(true);
    },
  );
});

describe("shopFlagFromQuery", () => {
  it("closes the shop outside production only", () => {
    expect(shopFlagFromQuery("off", false)).toBe(false);
    expect(shopFlagFromQuery("off", true)).toBeNull();
    expect(shopFlagFromQuery(undefined, false)).toBeNull();
  });
});
