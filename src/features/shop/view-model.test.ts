import { describe, expect, it } from "vitest";
import { FIXTURE_CATALOGUE } from "./fixtures";
import type { Cosmetic, InventoryItem } from "./ports";
import {
  afterBalance,
  canAfford,
  createKeySource,
  equippedOf,
  groupByKind,
  itemState,
  pointsShort,
  withEquipped,
  withPurchase,
} from "./view-model";

const base: Cosmetic = {
  id: "x",
  kind: "tool",
  name: "X",
  image: "/x.svg",
  rarity: "common",
  pricePoints: 300,
  sponsorTier: null,
  stock: null,
};
const own = (cosmeticId: string, extra: Partial<InventoryItem> = {}): InventoryItem => ({
  cosmeticId,
  source: "shop",
  equipped: false,
  revoked: false,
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
  it("is guest-buy for a guest, whatever the balance", () => {
    expect(itemState(base, ctx({ isLinked: false }))).toBe("guest-buy");
    expect(itemState(base, ctx({ isLinked: false, balance: 0 }))).toBe("guest-buy");
  });
  it("is too-poor over the balance and buyable within it", () => {
    expect(itemState(base, ctx({ balance: 299 }))).toBe("too-poor");
    expect(itemState(base, ctx({ balance: 300 }))).toBe("buyable");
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

describe("groupByKind", () => {
  it("orders tools, characters, pens, frames and drops empty kinds", () => {
    const shuffled = [...FIXTURE_CATALOGUE].reverse();
    expect(groupByKind(shuffled).map((g) => g.kind)).toEqual(["tool", "character", "pen", "frame"]);
    expect(groupByKind(shuffled.filter((i) => i.kind !== "pen")).map((g) => g.kind)).toEqual([
      "tool",
      "character",
      "frame",
    ]);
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
