import {
  COSMETIC_KINDS,
  COSMETIC_RARITIES,
  type CosmeticRarity,
  SPONSOR_TIER_IDS,
} from "@repo/shared/contract";
import type { ShopEntry } from "./view-model";

/** The Kind_Filter: one at a time. */
export const SHOP_KINDS = ["all", ...COSMETIC_KINDS, "power-up"] as const;
export type ShopKind = (typeof SHOP_KINDS)[number];

/** The Sort control: it orders the grid and never filters it. Item type is the default. */
export const SHOP_SORTS = ["type", "rarity"] as const;
export type ShopSort = (typeof SHOP_SORTS)[number];

export interface ShopFilters {
  kind: ShopKind;
  /** Any mix of rarities, in the catalogue's order; none picked means all. */
  rarities: CosmeticRarity[];
  sort: ShopSort;
}

const DEFAULT_SORT: ShopSort = "type";
export const DEFAULT_FILTERS: ShopFilters = { kind: "all", rarities: [], sort: DEFAULT_SORT };

const isKind = (value: string | null): value is ShopKind =>
  SHOP_KINDS.some((kind) => kind === value);

const isSort = (value: string | null): value is ShopSort =>
  SHOP_SORTS.some((sort) => sort === value);

/** `?kind=`, `?rarity=` (a comma list) and `?sort=`; unknown values fall back to the defaults. */
export function parseFilters(search: URLSearchParams): ShopFilters {
  const kind = search.get("kind");
  const sort = search.get("sort");
  const picked = new Set((search.get("rarity") ?? "").split(","));
  return {
    kind: isKind(kind) ? kind : "all",
    rarities: COSMETIC_RARITIES.filter((rarity) => picked.has(rarity)),
    sort: isSort(sort) ? sort : DEFAULT_SORT,
  };
}

/** The query string for the filters, or "" for the default. */
export function filtersToSearch(filters: ShopFilters): string {
  const parts: string[] = [];
  if (filters.kind !== "all") parts.push(`kind=${filters.kind}`);
  if (filters.rarities.length > 0) parts.push(`rarity=${filters.rarities.join(",")}`);
  if (filters.sort !== DEFAULT_SORT) parts.push(`sort=${filters.sort}`);
  return parts.length > 0 ? `?${parts.join("&")}` : "";
}

/** The entries the filters keep, in their given order. */
export function filterItems(entries: readonly ShopEntry[], filters: ShopFilters): ShopEntry[] {
  const { kind, rarities } = filters;
  return entries.filter((entry) => {
    if (entry.type === "offer")
      return kind === "power-up" || (kind === "all" && rarities.length === 0);
    if (kind === "power-up") return false;
    if (kind !== "all" && entry.item.kind !== kind) return false;
    return rarities.length === 0 || rarities.includes(entry.item.rarity);
  });
}

/** Type order for the Item type sort: pens, frames, tools, characters, then power-ups. */
const TYPE_ORDER = ["pen", "frame", "tool", "character", "power-up"] as const;
/** Rarity order for the Rarity sort. Starters follow common; power-up Offers come last. */
const RARITY_ORDER = ["unobtainable", "limited", "epic", "rare", "common"] as const;
const STARTER_RANK = RARITY_ORDER.length;
const OFFER_RANK = STARTER_RANK + 1;
const NO_PRICE = Number.MAX_SAFE_INTEGER;

/**
 * Orders the grid by the Sort control. Item type groups by kind in TYPE_ORDER; inside a kind,
 * sponsor items come first, then rarity from highest to lowest. Rarity orders by rarity alone,
 * sponsor items first inside each rarity. Sponsor items then sort by USD price (the tier order),
 * regular items by points, and ties by name. `starters` holds the ids everyone owns from the
 * first visit.
 */
export function sortShop(
  entries: readonly ShopEntry[],
  sort: ShopSort,
  starters: ReadonlySet<string> = new Set(),
): ShopEntry[] {
  const keyOf = (entry: ShopEntry) => {
    const sponsor = entry.type === "cosmetic" && entry.item.obtain === "sponsor";
    const tierIndex =
      entry.type === "cosmetic" && entry.item.sponsorTier
        ? (SPONSOR_TIER_IDS as readonly string[]).indexOf(entry.item.sponsorTier)
        : -1;
    const price =
      entry.type === "offer" ? entry.offer.pricePoints : (entry.item.pricePoints ?? NO_PRICE);
    const rarity = (() => {
      if (entry.type === "offer") return OFFER_RANK;
      if (starters.has(entry.item.id)) return STARTER_RANK;
      return RARITY_ORDER.indexOf(entry.item.rarity as (typeof RARITY_ORDER)[number]);
    })();
    const kind =
      entry.type === "offer"
        ? TYPE_ORDER.indexOf("power-up")
        : TYPE_ORDER.indexOf(entry.item.kind as (typeof TYPE_ORDER)[number]);
    return {
      primary: sort === "type" ? kind : rarity,
      sponsorFirst: sponsor ? 0 : 1,
      rarity: sort === "type" ? rarity : 0,
      price: sponsor ? (tierIndex < 0 ? NO_PRICE : tierIndex) : price,
      name: entry.type === "offer" ? entry.offer.name : entry.item.name,
    };
  };
  return [...entries].sort((a, b) => {
    const x = keyOf(a);
    const y = keyOf(b);
    return (
      x.primary - y.primary ||
      x.sponsorFirst - y.sponsorFirst ||
      x.rarity - y.rarity ||
      x.price - y.price ||
      x.name.localeCompare(y.name)
    );
  });
}
