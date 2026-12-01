import { describe, expect, it } from "vitest";
import { FIXTURE_CATALOGUE } from "./fixtures";
import type { Cosmetic, InventoryItem } from "./ports";
import {
  afterBalance,
  canAfford,
  createKeySource,
  equippedOf,
  itemAction,
  itemState,
  lookOf,
  pointsShort,
  withEquipped,
  withPurchase,
} from "./view-model";

const base: Cosmetic = {
  id: "x",
  kind: "tool",
  name: "X",
  description: "",
  image: "/x.svg",
  rarity: "common",
  obtain: "points",
  pricePoints: 300,
  sponsorTier: null,
  stock: null,
  endsAt: null,
  grantsPowerUp: null,
};
const own = (cosmeticId: string, extra: Partial<InventoryItem> = {}): InventoryItem => ({
  cosmeticId,
  source: "shop",
  equipped: false,
  revoked: false,
  suspended: false,
  ...extra,
});
const ctx = (over: Partial<Parameters<typeof itemState>[1]> = {}) => ({
  inventory: [] as InventoryItem[],
  equipped: {},
  balance: 500,
  isLinked: true,
  ...over,
});

describe("itemState priority", () => {
  it("is equipped when owned and the equipped id of its kind", () => {
    expect(itemState(base, ctx({ inventory: [own("x")], equipped: { tool: "x" } }))).toBe(
      "equipped",
    );
  });
  it("is owned when owned and another item is equipped", () => {
    expect(itemState(base, ctx({ inventory: [own("x")], equipped: { tool: "y" } }))).toBe("owned");
  });
  it("is revoked before owned or equipped", () => {
    const state = itemState(
      base,
      ctx({ inventory: [own("x", { revoked: true })], equipped: { tool: "x" } }),
    );
    expect(state).toBe("revoked");
  });
  it("is sold out at zero stock before exclusive or price", () => {
    expect(itemState({ ...base, stock: 0 }, ctx())).toBe("sold-out");
    expect(itemState({ ...base, stock: 0, pricePoints: null }, ctx())).toBe("sold-out");
  });
  it("is exclusive without a price", () => {
    expect(itemState({ ...base, pricePoints: null }, ctx({ isLinked: false }))).toBe("exclusive");
  });
  it("is guest-redeem for a guest, whatever the balance", () => {
    expect(itemState(base, ctx({ isLinked: false }))).toBe("guest-redeem");
    expect(itemState(base, ctx({ isLinked: false, balance: 0 }))).toBe("guest-redeem");
  });
  it("is too-poor over the balance and redeemable within it", () => {
    expect(itemState(base, ctx({ balance: 299 }))).toBe("too-poor");
    expect(itemState(base, ctx({ balance: 300 }))).toBe("redeemable");
  });
  it("keeps an owned item owned even when it has no price", () => {
    expect(itemState({ ...base, pricePoints: null }, ctx({ inventory: [own("x")] }))).toBe("owned");
  });
});

describe("points helpers", () => {
  it("compares price and balance", () => {
    expect(canAfford(300, 300)).toBe(true);
    expect(canAfford(301, 300)).toBe(false);
    expect(afterBalance(300, 520)).toBe(220);
    expect(pointsShort(300, 120)).toBe(180);
    expect(pointsShort(300, 900)).toBe(0);
  });
});

describe("itemAction", () => {
  const spoon = FIXTURE_CATALOGUE.find((i) => i.id === "big-spoon") as Cosmetic;
  const goldie = FIXTURE_CATALOGUE.find((i) => i.id === "goldie") as Cosmetic;
  it.each([
    ["redeemable", 520, "redeem", "Redeem for 300 pts", false],
    ["guest-redeem", 520, "redeem", "Redeem for 300 pts", false],
    ["too-poor", 20, "redeem", "Need 280 more points", true],
    ["owned", 520, "equip", "Equip", false],
    ["equipped", 520, "none", "Equipped", true],
    ["sold-out", 520, "none", "Sold out", true],
    ["revoked", 520, "none", "Refunded", true],
  ] as const)("%s at %i points is a %s action labelled %s", (state, balance, kind, label, off) => {
    const action = itemAction(spoon, state, balance);
    expect(action).toMatchObject({ kind, label, disabled: off });
  });
  it("names the redeem and equip buttons after the item", () => {
    expect(itemAction(spoon, "redeemable", 520).ariaLabel).toBe("Redeem Big Spoon");
    expect(itemAction(spoon, "owned", 520).ariaLabel).toBe("Equip Big Spoon");
  });
  it("sends a sponsor gift to the sponsor tier and locks a Request reward", () => {
    expect(itemAction(goldie, "exclusive", 0, { sponsorLabel: "SGD 15" })).toMatchObject({
      kind: "sponsor",
      label: "Sponsor SGD 15",
    });
    expect(
      itemAction(spoon, "exclusive", 0, { requestReward: "Grave Grounds Coffee" }),
    ).toMatchObject({ kind: "none", disabled: true, note: "Win a Grave Grounds Coffee request" });
  });
});

describe("lookOf", () => {
  it("uses the override for its kind, the equipped item elsewhere and starters as the fallback", () => {
    const toast = FIXTURE_CATALOGUE.find((i) => i.id === "toast-ghost") as Cosmetic;
    const look = lookOf(FIXTURE_CATALOGUE, { tool: "pointy-pete" }, toast);
    expect(look.character?.id).toBe("toast-ghost");
    expect(look.tool?.id).toBe("pointy-pete");
    expect(look.pen?.id).toBe("plain-crayon");
    expect(look.frame?.id).toBe("doodle-box");
  });
});

describe("inventory patches", () => {
  const catalogue: Cosmetic[] = [
    { ...base, id: "a" },
    { ...base, id: "b" },
    { ...base, id: "c", kind: "pen" },
  ];
  const inventory = [own("a", { equipped: true }), own("b"), own("c", { equipped: true })];

  it("reads the equipped id per kind", () => {
    expect(equippedOf(inventory, catalogue)).toEqual({ tool: "a", pen: "c" });
  });
  it("moves the equipped flag inside one kind only", () => {
    const next = withEquipped(inventory, catalogue, "b");
    expect(equippedOf(next, catalogue)).toEqual({ tool: "b", pen: "c" });
  });
  it("adds a purchase, sets the balance and takes one off numeric stock", () => {
    const data = { catalogue: [{ ...base, id: "a", stock: 2 }], inventory: [], balance: 500 };
    const next = withPurchase(data, { balance: 200, item: own("a") });
    expect(next.balance).toBe(200);
    expect(next.inventory).toEqual([own("a")]);
    expect(next.catalogue[0]?.stock).toBe(1);
  });
});

describe("createKeySource", () => {
  it("keeps one key until renewed", () => {
    let n = 0;
    const keys = createKeySource(() => `k${++n}`);
    expect(keys.current()).toBe("k1");
    expect(keys.current()).toBe("k1");
    expect(keys.renew()).toBe("k2");
    expect(keys.current()).toBe("k2");
  });
  it("reuses the key across retries after a network failure and renews after a definitive result", async () => {
    let n = 0;
    const keys = createKeySource(() => `k${++n}`);
    const sent: string[] = [];
    const buy = async (fail: boolean) => {
      sent.push(keys.current());
      if (fail) throw new Error("network");
    };
    await buy(true).catch(() => {});
    await buy(true).catch(() => {});
    await buy(false);
    keys.renew();
    await buy(false);
    expect(sent).toEqual(["k1", "k1", "k1", "k2"]);
  });
});
