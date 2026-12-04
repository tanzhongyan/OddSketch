import type { PowerUpOffer } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { filterItems, filtersToSearch, parseFilters, type ShopFilters, sortShop } from "./filters";
import type { Cosmetic } from "./ports";
import { cosmeticEntry, offerEntry, type ShopEntry } from "./view-model";

const cosmetic = (id: string, kind: Cosmetic["kind"], rarity: Cosmetic["rarity"]): Cosmetic => ({
  id,
  kind,
  name: id,
  description: "",
  image: `/${id}.svg`,
  rarity,
  obtain: rarity === "unobtainable" ? "sponsor" : "points",
  pricePoints: rarity === "unobtainable" ? null : 300,
  sponsorTier: rarity === "unobtainable" ? "usd-2" : null,
  stock: rarity === "limited" ? 3 : null,
  endsAt: rarity === "limited" ? "2027-01-31" : null,
  grantsPowerUp: null,
});
const peek: PowerUpOffer = {
  id: "peek",
  name: "Peek",
  effect: "See.",
  modes: ["ranked"],
  pricePoints: 150,
  held: 0,
  freeToday: 0,
};

const entries = [
  cosmeticEntry(cosmetic("spade", "tool", "common")),
  cosmeticEntry(cosmetic("drill", "tool", "limited")),
  cosmeticEntry(cosmetic("tape", "frame", "common")),
  cosmeticEntry(cosmetic("chart", "frame", "limited")),
  cosmeticEntry(cosmetic("paws", "frame", "epic")),
  cosmeticEntry(cosmetic("gold", "frame", "unobtainable")),
  offerEntry(peek),
];
const ids = (filters: ShopFilters) => filterItems(entries, filters).map((entry) => entry.id);

describe("parseFilters", () => {
  it("opens on All, no rarity, Item type", () => {
    expect(parseFilters(new URLSearchParams(""))).toEqual({
      kind: "all",
      rarities: [],
      sort: "type",
    });
  });
  it("reads a kind and a comma list of rarities in their fixed order", () => {
    expect(parseFilters(new URLSearchParams("kind=frame&rarity=limited,epic"))).toMatchObject({
      kind: "frame",
      rarities: ["epic", "limited"],
    });
    expect(parseFilters(new URLSearchParams("kind=power-up"))).toMatchObject({
      kind: "power-up",
      rarities: [],
    });
  });
  it("reads the sort and falls back to Item type on an unknown or retired value", () => {
    expect(parseFilters(new URLSearchParams("sort=rarity")).sort).toBe("rarity");
    expect(parseFilters(new URLSearchParams("sort=price")).sort).toBe("type");
    expect(parseFilters(new URLSearchParams("sort=sponsor")).sort).toBe("type");
  });
  it("falls back to All and drops unknown or repeated rarities", () => {
    expect(parseFilters(new URLSearchParams("kind=hats&rarity=shiny,rare,rare"))).toMatchObject({
      kind: "all",
      rarities: ["rare"],
    });
  });
});

describe("filtersToSearch", () => {
  it("writes nothing for the default", () => {
    expect(filtersToSearch({ kind: "all", rarities: [], sort: "type" })).toBe("");
  });
  it("round-trips through parseFilters, sort included", () => {
    const filters: ShopFilters = {
      kind: "pen",
      rarities: ["rare", "unobtainable"],
      sort: "rarity",
    };
    const search = filtersToSearch(filters);
    expect(search).toBe("?kind=pen&rarity=rare,unobtainable&sort=rarity");
    expect(parseFilters(new URLSearchParams(search))).toEqual(filters);
  });
});

describe("filterItems", () => {
  it("keeps every cosmetic and every Offer on All", () => {
    expect(ids({ kind: "all", rarities: [], sort: "type" })).toEqual(
      entries.map((entry) => entry.id),
    );
  });
  it("hides Offers while any rarity is picked", () => {
    expect(ids({ kind: "all", rarities: ["limited"], sort: "type" })).toEqual(["drill", "chart"]);
  });
  it("keeps one kind, narrowed by the picked rarities", () => {
    expect(ids({ kind: "frame", rarities: [], sort: "type" })).toEqual([
      "tape",
      "chart",
      "paws",
      "gold",
    ]);
    expect(ids({ kind: "frame", rarities: ["limited", "epic"], sort: "type" })).toEqual([
      "chart",
      "paws",
    ]);
  });
  it("keeps Offers only on Power-ups and ignores rarities there", () => {
    expect(ids({ kind: "power-up", rarities: ["epic"], sort: "type" })).toEqual(["peek"]);
  });
});

describe("sortShop", () => {
  const sponsorUsd4 = { ...cosmetic("goldie", "character", "unobtainable"), sponsorTier: "usd-4" };
  const sponsorUsd2 = { ...cosmetic("goldie-two", "pen", "unobtainable"), sponsorTier: "usd-2" };
  const sample: ShopEntry[] = [
    cosmeticEntry(cosmetic("spade", "tool", "common")),
    cosmeticEntry(cosmetic("drill", "tool", "limited")),
    cosmeticEntry(cosmetic("tape", "frame", "common")),
    cosmeticEntry(cosmetic("paws", "frame", "epic")),
    cosmeticEntry(sponsorUsd4),
    cosmeticEntry(sponsorUsd2),
    offerEntry(peek),
  ];
  const order = (sort: ShopFilters["sort"], starters?: string[]) =>
    sortShop(sample, sort, new Set(starters ?? [])).map((entry) => entry.id);

  it("orders by type pen, frame, tool, character, power-up, sponsor first inside each type", () => {
    expect(order("type")).toEqual([
      "goldie-two",
      "paws",
      "tape",
      "drill",
      "spade",
      "goldie",
      "peek",
    ]);
  });

  it("orders rarity highest first inside a type, before price", () => {
    const cheapCommon = { ...cosmetic("cheap-common", "tool", "common"), pricePoints: 100 };
    const dearRare = { ...cosmetic("dear-rare", "tool", "rare"), pricePoints: 900 };
    const sponsorTool = {
      ...cosmetic("gold-tool", "tool", "unobtainable"),
      sponsorTier: "usd-10",
    };
    const ids = sortShop(
      [cheapCommon, dearRare, sponsorTool].map(cosmeticEntry),
      "type",
      new Set(),
    ).map((entry) => entry.id);
    expect(ids).toEqual(["gold-tool", "dear-rare", "cheap-common"]);
  });

  it("orders by rarity, starters after common, Offers last", () => {
    expect(order("rarity", ["spade"])).toEqual([
      "goldie-two",
      "goldie",
      "drill",
      "paws",
      "tape",
      "spade",
      "peek",
    ]);
  });
});
