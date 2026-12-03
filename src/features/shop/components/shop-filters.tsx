import { COSMETIC_RARITIES, type CosmeticRarity } from "@repo/shared/contract";
import { Chip } from "~/shared/components/crayon/chip";
import {
  type ShopFilters as Filters,
  SHOP_KINDS,
  SHOP_SORTS,
  type ShopKind,
  type ShopSort,
} from "../filters";
import { KIND_LABEL } from "../view-model";

const SORT_LABEL: Record<ShopSort, string> = {
  sponsor: "Sponsor first",
  type: "Item type",
  rarity: "Rarity",
};

const SHOP_KIND_LABEL: Record<ShopKind, string> = {
  all: "All",
  ...KIND_LABEL,
  "power-up": "Power-ups",
};

const RARITY_LABEL: Record<CosmeticRarity, string> = {
  common: "Common",
  rare: "Rare",
  epic: "Epic",
  limited: "Limited",
  unobtainable: "Unobtainable",
};

const groupClassName = "m-0 flex min-w-0 flex-wrap items-center gap-2 border-0 p-0";
const legendClassName = "float-left mr-1 text-sm font-bold text-muted-foreground";

/** The Kind_Filter, one kind at a time, and the Rarity_Filter toggles; none picked means all. */
export function ShopFilters({
  filters,
  onChange,
}: {
  filters: Filters;
  onChange: (filters: Filters) => void;
}) {
  const toggleRarity = (rarity: CosmeticRarity, on: boolean) =>
    onChange({
      ...filters,
      rarities: COSMETIC_RARITIES.filter((r) => (r === rarity ? on : filters.rarities.includes(r))),
    });
  return (
    <div className="flex flex-col gap-2.5">
      <fieldset className={groupClassName}>
        <legend className={legendClassName}>Kind</legend>
        {SHOP_KINDS.map((kind) => (
          <Chip
            key={kind}
            selected={filters.kind === kind}
            onSelectedChange={() => onChange({ ...filters, kind })}
          >
            {SHOP_KIND_LABEL[kind]}
          </Chip>
        ))}
      </fieldset>
      {filters.kind === "power-up" ? null : (
        <fieldset className={groupClassName}>
          <legend className={legendClassName}>Rarity</legend>
          {COSMETIC_RARITIES.map((rarity) => (
            <Chip
              key={rarity}
              selected={filters.rarities.includes(rarity)}
              onSelectedChange={(on) => toggleRarity(rarity, on)}
            >
              {RARITY_LABEL[rarity]}
            </Chip>
          ))}
        </fieldset>
      )}
      <fieldset className={groupClassName}>
        <legend className={legendClassName}>Sort</legend>
        {SHOP_SORTS.map((sort) => (
          <Chip
            key={sort}
            selected={filters.sort === sort}
            onSelectedChange={() => onChange({ ...filters, sort })}
          >
            {SORT_LABEL[sort]}
          </Chip>
        ))}
      </fieldset>
    </div>
  );
}
