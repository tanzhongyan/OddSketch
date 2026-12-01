import { COSMETIC_KINDS, COSMETIC_RARITIES, type CosmeticRarity } from "@repo/shared/contract";
import type { ShopEntry } from "./view-model";

/** The Kind_Filter: one at a time. */
export const SHOP_KINDS = ["all", ...COSMETIC_KINDS, "power-up"] as const;
export type ShopKind = (typeof SHOP_KINDS)[number];

export interface ShopFilters {
  kind: ShopKind;
  /** Any mix of rarities, in the catalogue's order; none picked means all. */
  rarities: CosmeticRarity[];
}

export const DEFAULT_FILTERS: ShopFilters = { kind: "all", rarities: [] };

const isKind = (value: string | null): value is ShopKind =>
  SHOP_KINDS.some((kind) => kind === value);

/** `?kind=` and `?rarity=` (a comma list); unknown values fall back to All and none. */
export function parseFilters(search: URLSearchParams): ShopFilters {
  const kind = search.get("kind");
  const picked = new Set((search.get("rarity") ?? "").split(","));
  return {
    kind: isKind(kind) ? kind : "all",
    rarities: COSMETIC_RARITIES.filter((rarity) => picked.has(rarity)),
  };
}

/** The query string for the filters, or "" for the default. */
export function filtersToSearch(filters: ShopFilters): string {
  const parts: string[] = [];
  if (filters.kind !== "all") parts.push(`kind=${filters.kind}`);
  if (filters.rarities.length > 0) parts.push(`rarity=${filters.rarities.join(",")}`);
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
