import { describe, expect, it } from "vitest";
import { isShopEnabled, readFlags, readFlagsWithSource, shopFlagFromQuery } from "./flag";

describe("isShopEnabled", () => {
  it("is off everywhere when nothing is set", () => {
    expect(isShopEnabled({ override: undefined, production: true })).toBe(false);
    expect(isShopEnabled({ override: undefined, production: false })).toBe(false);
  });

  it("reads a store value when there is no override, and the override wins", () => {
    const edge = { cosmetics_shop: true };
    expect(isShopEnabled({ override: undefined, production: true, edge })).toBe(true);
    expect(isShopEnabled({ override: '{"cosmetics_shop":false}', production: true, edge })).toBe(
      false,
    );
    expect(
      isShopEnabled({ override: undefined, production: true, edge: { cosmetics_shop: "yes" } }),
    ).toBe(false);
  });

  it("reads the boolean from the override", () => {
    expect(isShopEnabled({ override: '{"cosmetics_shop":true}', production: true })).toBe(true);
    expect(isShopEnabled({ override: '{"cosmetics_shop":false}', production: false })).toBe(false);
  });

  it.each(["not json", "[]", '{"cosmetics_shop":"yes"}', "{}"])("is off for %s", (override) => {
    expect(isShopEnabled({ override, production: true })).toBe(false);
    expect(isShopEnabled({ override, production: false })).toBe(false);
  });
});

describe("readFlagsWithSource", () => {
  const partnerForm = (input: Parameters<typeof readFlagsWithSource>[0]) =>
    readFlagsWithSource(input).find((row) => row.name === "partner_form");

  it("gives an unset flag its safe default", () => {
    expect(partnerForm({ override: undefined })).toMatchObject({ value: true, source: "default" });
    expect(readFlags({ override: undefined }).cosmetics_shop).toBe(false);
  });

  it("lets a console value win over the store, and the override win over both", () => {
    const edge = { partner_form: true };
    const stored = { partner_form: false };
    expect(partnerForm({ override: undefined, edge, console: stored })).toMatchObject({
      value: false,
      source: "console",
    });
    expect(partnerForm({ override: '{"partner_form":true}', edge, console: stored })).toMatchObject(
      { value: true, source: "env_override" },
    );
    expect(partnerForm({ override: undefined, edge })).toMatchObject({
      value: true,
      source: "global_config",
    });
  });
});

describe("shopFlagFromQuery", () => {
  it("closes the shop outside production only", () => {
    expect(shopFlagFromQuery("off", false)).toBe(false);
    expect(shopFlagFromQuery("off", true)).toBeNull();
    expect(shopFlagFromQuery(undefined, false)).toBeNull();
  });
});
