import type { PowerUpOffer } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { filterItems, filtersToSearch, parseFilters, type ShopFilters } from "./filters";
import type { Cosmetic } from "./ports";
import { cosmeticEntry, offerEntry } from "./view-model";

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
  it("opens on All with no rarity", () => {
    expect(parseFilters(new URLSearchParams(""))).toEqual({ kind: "all", rarities: [] });
  });
  it("reads a kind and a comma list of rarities in their fixed order", () => {
    expect(parseFilters(new URLSearchParams("kind=frame&rarity=limited,epic"))).toEqual({
      kind: "frame",
      rarities: ["epic", "limited"],
    });
    expect(parseFilters(new URLSearchParams("kind=power-up"))).toEqual({
      kind: "power-up",
      rarities: [],
    });
  });
  it("falls back to All and drops unknown or repeated rarities", () => {
    expect(parseFilters(new URLSearchParams("kind=hats&rarity=shiny,rare,rare"))).toEqual({
      kind: "all",
      rarities: ["rare"],
    });
  });
});

describe("filtersToSearch", () => {
  it("writes nothing for the default", () => {
    expect(filtersToSearch({ kind: "all", rarities: [] })).toBe("");
  });
  it("round-trips through parseFilters", () => {
    const filters: ShopFilters = { kind: "pen", rarities: ["rare", "unobtainable"] };
    const search = filtersToSearch(filters);
    expect(search).toBe("?kind=pen&rarity=rare,unobtainable");
    expect(parseFilters(new URLSearchParams(search))).toEqual(filters);
  });
});

describe("filterItems", () => {
  it("keeps every cosmetic and every Offer on All", () => {
    expect(ids({ kind: "all", rarities: [] })).toEqual(entries.map((entry) => entry.id));
  });
  it("hides Offers while any rarity is picked", () => {
    expect(ids({ kind: "all", rarities: ["limited"] })).toEqual(["drill", "chart"]);
  });
  it("keeps one kind, narrowed by the picked rarities", () => {
    expect(ids({ kind: "frame", rarities: [] })).toEqual(["tape", "chart", "paws", "gold"]);
    expect(ids({ kind: "frame", rarities: ["limited", "epic"] })).toEqual(["chart", "paws"]);
  });
  it("keeps Offers only on Power-ups and ignores rarities there", () => {
    expect(ids({ kind: "power-up", rarities: ["epic"] })).toEqual(["peek"]);
  });
});
