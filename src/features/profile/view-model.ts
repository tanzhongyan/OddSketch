import { COSMETIC_KINDS, LAYER_IDS } from "@repo/shared/contract";
import {
  type Cosmetic,
  type CosmeticKind,
  cosmeticEntry,
  type DailyHistory,
  type InventoryItem,
  type ItemState,
  itemState,
  KIND_LABEL,
  type Profile,
  sortItems,
} from "~/features/shop";

export interface ProfileStats {
  daysPlayed: number;
  totalDepth: number;
  bestDepth: number;
  wins: number;
  matches: number;
}

/** The stat tiles: days played, total and best depth over the history, room wins and matches. */
export function statsOf(
  history: DailyHistory,
  profile: Pick<Profile, "wins"> & Partial<Pick<Profile, "matches">>,
): ProfileStats {
  const played = history.filter((day) => day.roundsPlayed > 0);
  return {
    daysPlayed: played.length,
    totalDepth: played.reduce((sum, day) => sum + day.totalMetres, 0),
    bestDepth: played.reduce((best, day) => Math.max(best, day.totalMetres), 0),
    wins: profile.wins,
    matches: profile.matches ?? 0,
  };
}

export interface WeekBar {
  date: string;
  /** `Wed`, in UTC so server and browser agree. */
  day: string;
  metres: number;
  layer: string;
  /** 1 for the shallowest layer to 9 for the deepest; it picks the bar colour. */
  stratum: number;
  /** Bar height as a percent of the deepest day shown. */
  heightPercent: number;
  assisted: boolean;
}

/** The last seven played days, oldest first, scaled to the deepest of them. */
export function weekOf(history: DailyHistory): WeekBar[] {
  const days = [...history]
    .filter((day) => day.roundsPlayed > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 7)
    .reverse();
  const deepest = Math.max(1, ...days.map((day) => day.totalMetres));
  return days.map((day) => ({
    date: day.date,
    day: new Date(`${day.date}T00:00:00Z`).toLocaleDateString("en-GB", {
      weekday: "short",
      timeZone: "UTC",
    }),
    metres: day.totalMetres,
    layer: day.layer,
    stratum: LAYER_IDS.indexOf(day.layer) + 1,
    heightPercent: Math.round((day.totalMetres / deepest) * 100),
    assisted: day.assisted,
  }));
}

export interface HistoryRow {
  date: string;
  dateLabel: string;
  metres: number;
  layerLabel: string;
  assisted: boolean;
}

/** Played days newest first, with formatted date, layer and assisted flag. */
export function historyRows(history: DailyHistory): HistoryRow[] {
  return [...history]
    .filter((day) => day.roundsPlayed > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((day) => ({
      date: day.date,
      dateLabel: shortDate(day.date),
      metres: day.totalMetres,
      layerLabel: layerLabel(day.layer),
      assisted: day.assisted,
    }));
}

export interface OwnedCosmeticEntry {
  item: Cosmetic;
  state: ItemState;
  starter: boolean;
}

export interface OwnedKindGroup {
  kind: CosmeticKind;
  label: string;
  items: OwnedCosmeticEntry[];
}

/** Owned cosmetics grouped by kind in the shop's sort order, with each item's current state. */
export function ownedByKind(
  inventory: readonly InventoryItem[],
  catalogue: readonly Cosmetic[],
  equipped: Partial<Record<CosmeticKind, string>>,
): OwnedKindGroup[] {
  const invById = new Map(inventory.map((entry) => [entry.cosmeticId, entry]));
  const ownedCosmetics = catalogue.filter((item) => invById.has(item.id));
  const sorted = sortItems(ownedCosmetics.map(cosmeticEntry)).flatMap((entry) =>
    entry.type === "cosmetic" ? [entry.item] : [],
  );
  const context = {
    inventory,
    equipped,
    balance: 0,
    isLinked: true,
    today: "2026-01-01",
  };
  return COSMETIC_KINDS.map((kind) => ({
    kind,
    label: KIND_LABEL[kind],
    items: sorted
      .filter((item) => item.kind === kind)
      .map((item) => ({
        item,
        state: itemState(item, context),
        starter: invById.get(item.id)?.source === "starter",
      })),
  })).filter((group) => group.items.length > 0);
}

/** `clay-cellar` to `Clay Cellar`. */
export function layerLabel(layerId: string): string {
  return layerId
    .split("-")
    .map((word) => (word[0]?.toUpperCase() ?? "") + word.slice(1))
    .join(" ");
}

/** `2026-11-20` as `20 Nov`, in UTC so server and browser agree. */
export function shortDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function providerLabel(provider: Profile["provider"]): string {
  if (provider === "email") return "email";
  return provider === "google" ? "Google" : "";
}
