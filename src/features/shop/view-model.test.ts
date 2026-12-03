import { POWERUP_HELD_MAX, type PowerUpOffer } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { FIXTURE_CATALOGUE } from "./fixtures";
import type { Cosmetic, InventoryItem } from "./ports";
import {
  cosmeticEntry,
  equippedOf,
  groupEntries,
  type ItemContext,
  itemAction,
  itemNotes,
  itemState,
  lookOf,
  offerEntry,
  pointsShort,
  type ShopEntry,
  sortItems,
  withEquipped,
  withPowerUpPurchase,
  withPurchase,
} from "./view-model";

const base: Cosmetic = {
  id: "x",
  kind: "tool",
  name: "X",
  description: "A thing.",
  image: "/x.svg",
  rarity: "common",
  obtain: "points",
  pricePoints: 300,
  sponsorTier: null,
  stock: null,
  endsAt: null,
  grantsPowerUp: null,
};
const limited = (over: Partial<Cosmetic> = {}): Cosmetic => ({
  ...base,
  rarity: "limited",
  stock: 5,
  endsAt: "2027-01-31",
  ...over,
});
const unobtainable = (obtain: Cosmetic["obtain"]): Cosmetic => ({
  ...base,
  rarity: "unobtainable",
  obtain,
  pricePoints: null,
  sponsorTier: obtain === "sponsor" ? "sgd-15" : null,
});
const offer: PowerUpOffer = {
  id: "peek",
  name: "Peek",
  effect: "See how real people drew the deepest answer.",
  modes: ["ranked", "practice", "room"],
  pricePoints: 150,
  held: 0,
  freeToday: 0,
};
const own = (cosmeticId: string, extra: Partial<InventoryItem> = {}): InventoryItem => ({
  cosmeticId,
  source: "shop",
  equipped: false,
  revoked: false,
  suspended: false,
  ...extra,
});
const ctx = (over: Partial<ItemContext> = {}): ItemContext => ({
  inventory: [],
  equipped: {},
  balance: 500,
  isLinked: true,
  today: "2026-12-01",
  ...over,
});

describe("itemState for a cosmetic, first matching row wins", () => {
  it("is revoked before suspended, equipped or owned", () => {
    const inventory = [own("x", { revoked: true, suspended: true })];
    expect(itemState(base, ctx({ inventory, equipped: { tool: "x" } }))).toBe("revoked");
  });
  it("is suspended before equipped or owned", () => {
    const inventory = [own("x", { suspended: true })];
    expect(itemState(base, ctx({ inventory, equipped: { tool: "x" } }))).toBe("suspended");
  });
  it("is equipped when owned and the equipped id of its kind, else owned", () => {
    const inventory = [own("x")];
    expect(itemState(base, ctx({ inventory, equipped: { tool: "x" } }))).toBe("equipped");
    expect(itemState(base, ctx({ inventory, equipped: { tool: "y" } }))).toBe("owned");
  });
  it("keeps an owned item owned even when it is not for sale", () => {
    expect(itemState(unobtainable("sponsor"), ctx({ inventory: [own("x")] }))).toBe("owned");
  });
  it.each([
    ["sponsor", "sponsor"],
    ["request", "request"],
    ["event", "event"],
  ] as const)("is %s for an unowned item of obtain %s, for guests too", (obtain, state) => {
    expect(itemState(unobtainable(obtain), ctx())).toBe(state);
    expect(itemState(unobtainable(obtain), ctx({ isLinked: false }))).toBe(state);
  });
  it("is ended after the end date, before sold out", () => {
    expect(itemState(limited({ endsAt: "2026-11-30", stock: 0 }), ctx())).toBe("ended");
    expect(itemState(limited({ endsAt: "2026-12-01" }), ctx())).toBe("redeemable");
  });
  it("is sold out at zero stock, before the guest and balance rules", () => {
    expect(itemState(limited({ stock: 0 }), ctx({ isLinked: false, balance: 0 }))).toBe("sold-out");
  });
  it("is guest-redeem for a guest, whatever the balance", () => {
    expect(itemState(base, ctx({ isLinked: false }))).toBe("guest-redeem");
    expect(itemState(base, ctx({ isLinked: false, balance: 0 }))).toBe("guest-redeem");
  });
  it("is too-poor over the balance and redeemable within it", () => {
    expect(itemState(base, ctx({ balance: 299 }))).toBe("too-poor");
    expect(itemState(base, ctx({ balance: 300 }))).toBe("redeemable");
  });
});

describe("itemState for an Offer", () => {
  it("is guest-redeem for a guest, even at the cap", () => {
    expect(itemState({ ...offer, held: POWERUP_HELD_MAX }, ctx({ isLinked: false }))).toBe(
      "guest-redeem",
    );
  });
  it("is held-max at POWERUP_HELD_MAX, whatever the balance", () => {
    expect(itemState({ ...offer, held: POWERUP_HELD_MAX }, ctx({ balance: 0 }))).toBe("held-max");
    expect(itemState({ ...offer, held: POWERUP_HELD_MAX - 1 }, ctx())).toBe("redeemable");
  });
  it("is too-poor over the balance and redeemable within it, again and again", () => {
    expect(itemState(offer, ctx({ balance: 149 }))).toBe("too-poor");
    expect(itemState({ ...offer, held: 3 }, ctx({ balance: 150 }))).toBe("redeemable");
  });
});

describe("itemAction", () => {
  const spoon = FIXTURE_CATALOGUE.find((i) => i.id === "big-spoon") as Cosmetic;
  it.each([
    ["redeemable", 520, "redeem", "Redeem for 300 pts"],
    ["guest-redeem", 520, "redeem", "Redeem for 300 pts"],
    ["too-poor", 20, "short", "Need 280 more points"],
    ["owned", 520, "equip", "Equip"],
    ["equipped", 520, "none", "Equipped"],
    ["revoked", 520, "none", "Refunded"],
    ["suspended", 520, "none", "On hold"],
    ["request", 520, "none", "Request prize"],
    ["event", 520, "none", "Event only"],
    ["ended", 520, "none", "Ended"],
    ["sold-out", 520, "none", "Sold out"],
  ] as const)("%s at %i points is a %s action labelled %s", (state, balance, kind, label) => {
    expect(itemAction(spoon, state, balance)).toMatchObject({ kind, label });
  });
  it("names the buttons after the item, starting with the visible text", () => {
    expect(itemAction(spoon, "redeemable", 520).ariaLabel).toBe("Redeem for 300 pts: Big Spoon");
    expect(itemAction(spoon, "owned", 520).ariaLabel).toBe("Equip: Big Spoon");
    expect(itemAction(spoon, "too-poor", 20).ariaLabel).toBe("Need 280 more points: Big Spoon");
  });
  it("sends a sponsor item to the sponsor page with its tier", () => {
    expect(itemAction(unobtainable("sponsor"), "sponsor", 0)).toMatchObject({
      kind: "sponsor",
      label: "Sponsor SGD 15",
    });
  });
  it("maps the Offer states to their buttons and text", () => {
    expect(itemAction(offer, "redeemable", 520)).toMatchObject({
      kind: "redeem",
      label: "Redeem for 150 pts",
    });
    expect(itemAction(offer, "held-max", 520)).toMatchObject({
      kind: "none",
      label: "You hold the most",
    });
    expect(itemAction(offer, "too-poor", 100).label).toBe("Need 50 more points");
  });
});

describe("itemNotes", () => {
  it("shows the stock and end date of a limited item", () => {
    expect(itemNotes(limited({ stock: 3, endsAt: "2027-01-31" }))).toEqual([
      "3 left",
      "Ends 31 Jan",
    ]);
  });
  it("shows the daily perk of a cosmetic that grants a power-up", () => {
    expect(itemNotes({ ...base, grantsPowerUp: "peek" })).toEqual(["Free Peek every day"]);
    expect(itemNotes({ ...base, grantsPowerUp: "extra_time" })).toEqual([
      "Free Extra time every day",
    ]);
  });
  it("shows held and free counts of an Offer only above 0", () => {
    expect(itemNotes(offer)).toEqual([]);
    expect(itemNotes({ ...offer, held: 2, freeToday: 1 })).toEqual(["You have 2", "1 free today"]);
  });
});

describe("sortItems", () => {
  it("orders by kind, then rarity, then price, then name, with Offers last", () => {
    const entries: ShopEntry[] = [
      offerEntry({ ...offer, id: "hint", name: "Depth hint", pricePoints: 100 }),
      cosmeticEntry({ ...base, id: "f", kind: "frame" }),
      cosmeticEntry({ ...base, id: "t-epic", rarity: "epic" }),
      cosmeticEntry({ ...base, id: "t-b", name: "B", pricePoints: 400 }),
      cosmeticEntry({ ...base, id: "t-a", name: "A", pricePoints: 400 }),
      cosmeticEntry({ ...base, id: "t-cheap", pricePoints: 100 }),
      cosmeticEntry({ ...unobtainable("sponsor"), id: "t-gold" }),
      cosmeticEntry({ ...limited(), id: "t-lim" }),
      cosmeticEntry({ ...base, id: "c", kind: "character" }),
      offerEntry(offer),
    ];
    expect(sortItems(entries).map((entry) => entry.id)).toEqual([
      "t-cheap",
      "t-a",
      "t-b",
      "t-epic",
      "t-lim",
      "t-gold",
      "c",
      "f",
      "hint",
      "peek",
    ]);
  });
});

describe("points helpers", () => {
  it("counts the points still missing", () => {
    expect(pointsShort(300, 120)).toBe(180);
    expect(pointsShort(300, 900)).toBe(0);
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

  it("reads the equipped id per kind, skipping revoked and suspended rows", () => {
    expect(equippedOf(inventory, catalogue)).toEqual({ tool: "a", pen: "c" });
    expect(equippedOf([own("a", { equipped: true, suspended: true })], catalogue)).toEqual({});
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
  it("sets the held count and balance of a redeemed Offer", () => {
    const data = {
      powerUps: [offer, { ...offer, id: "hint" as const }],
      balance: 500,
      usesLeftToday: 3,
    };
    const next = withPowerUpPurchase(data, "peek", { balance: 350, held: 1 });
    expect(next.balance).toBe(350);
    expect(next.powerUps.map((o) => o.held)).toEqual([1, 0]);
    expect(next.usesLeftToday).toBe(3);
  });
});

describe("groupEntries", () => {
  const pen: Cosmetic = { ...base, id: "pen-a", kind: "pen", name: "Pen A" };
  const character: Cosmetic = { ...base, id: "char-a", kind: "character", name: "Char A" };
  const sponsorTool: Cosmetic = {
    ...unobtainable("sponsor"),
    id: "golden-spoon",
    kind: "tool",
    name: "Golden Spoon",
  };
  const tool: Cosmetic = { ...base, id: "tool-a", kind: "tool", name: "Tool A" };

  it("keeps each kind in shop order and puts a sponsor item first inside its own kind", () => {
    const groups = groupEntries(sortItems([pen, character, tool, sponsorTool].map(cosmeticEntry)));
    expect(groups.map((g) => [g.kind, g.label])).toEqual([
      ["tool", "Tools"],
      ["character", "Characters"],
      ["pen", "Pens"],
    ]);
    expect(groups[0]?.entries.map((e) => e.id)).toEqual(["golden-spoon", "tool-a"]);
  });

  it("drops kinds with nothing shown", () => {
    const groups = groupEntries([cosmeticEntry(pen)]);
    expect(groups.map((g) => g.kind)).toEqual(["pen"]);
  });

  it("puts power-up Offers in a last Power-ups group", () => {
    const groups = groupEntries([offerEntry(offer), cosmeticEntry(tool)]);
    expect(groups.map((g) => [g.label, g.entries.map((e) => e.id)])).toEqual([
      ["Tools", ["tool-a"]],
      ["Power-ups", ["peek"]],
    ]);
  });

  it("returns no groups for an empty list", () => {
    expect(groupEntries([])).toEqual([]);
  });
});
