import {
  COSMETIC_KINDS,
  COSMETIC_RARITIES,
  POWER_UP_DEFS,
  POWERUP_HELD_MAX,
  type PowerUpId,
  type PowerUpOffer,
  type PowerUpsListOutput,
} from "@repo/shared/contract";
import { STARTER_SET, saleState } from "~/features/cosmetics";
import { sponsorTierLabel } from "./item-copy";
import type { Cosmetic, CosmeticKind, InventoryItem } from "./ports";

export const KIND_LABEL: Record<CosmeticKind, string> = {
  tool: "Tools",
  character: "Characters",
  pen: "Pens",
  frame: "Frames",
};

/** One card of the shop grid: a cosmetic or a power-up Offer. */
export type ShopEntry =
  | { type: "cosmetic"; id: string; item: Cosmetic }
  | { type: "offer"; id: PowerUpId; offer: PowerUpOffer };

export const cosmeticEntry = (item: Cosmetic): ShopEntry => ({
  type: "cosmetic",
  id: item.id,
  item,
});
export const offerEntry = (offer: PowerUpOffer): ShopEntry => ({
  type: "offer",
  id: offer.id,
  offer,
});

export type ItemState =
  | "revoked"
  | "suspended"
  | "equipped"
  | "owned"
  | "sponsor"
  | "request"
  | "event"
  | "ended"
  | "sold-out"
  | "guest-redeem"
  | "held-max"
  | "too-poor"
  | "redeemable";

export interface ItemContext {
  inventory: readonly InventoryItem[];
  equipped: Partial<Record<CosmeticKind, string>>;
  balance: number;
  isLinked: boolean;
  /** The UTC date, `YYYY-MM-DD`, that decides whether a limited item has ended. */
  today: string;
}

const isOffer = (item: Cosmetic | PowerUpOffer): item is PowerUpOffer => "modes" in item;

const priceOf = (item: Cosmetic | PowerUpOffer): number | null => item.pricePoints;

/** Points still missing for a price, 0 when the balance covers it. */
export function pointsShort(price: number, balance: number): number {
  return Math.max(0, price - balance);
}

/** The card state of one cosmetic or Offer. The first matching row of the design wins. */
export function itemState(item: Cosmetic | PowerUpOffer, context: ItemContext): ItemState {
  if (isOffer(item)) {
    if (!context.isLinked) return "guest-redeem";
    if (item.held >= POWERUP_HELD_MAX) return "held-max";
    return item.pricePoints > context.balance ? "too-poor" : "redeemable";
  }
  const owned = context.inventory.find((entry) => entry.cosmeticId === item.id);
  if (owned?.revoked) return "revoked";
  if (owned?.suspended) return "suspended";
  if (owned) return context.equipped[item.kind] === item.id ? "equipped" : "owned";
  if (item.obtain === "sponsor") return "sponsor";
  if (item.obtain === "request") return "request";
  if (item.obtain === "event") return "event";
  const sale = saleState(item, context.today);
  if (sale === "sold_out") return "sold-out";
  if (sale !== "on_sale" || item.pricePoints === null) return "ended";
  if (!context.isLinked) return "guest-redeem";
  return item.pricePoints > context.balance ? "too-poor" : "redeemable";
}

/**
 * What the card's action row holds: `redeem` and `equip` call a route, `sponsor` links to
 * `/sponsor`, `short` explains the missing points, and `none` is plain status text.
 */
export type ItemActionKind = "redeem" | "equip" | "sponsor" | "short" | "none";

export interface ItemAction {
  kind: ItemActionKind;
  label: string;
  /** Starts with the visible label, then names the item. */
  ariaLabel: string;
}

const pts = (value: number) => `${value.toLocaleString("en")} pts`;

const STATUS_TEXT: Partial<Record<ItemState, string>> = {
  revoked: "Refunded",
  suspended: "On hold",
  equipped: "Equipped",
  request: "Request prize",
  event: "Event only",
  ended: "Ended",
  "sold-out": "Sold out",
  "held-max": "You hold the most",
};

/** The one button or status text of a card in the given state. */
export function itemAction(
  item: Cosmetic | PowerUpOffer,
  state: ItemState,
  balance: number,
): ItemAction {
  const make = (kind: ItemActionKind, label: string): ItemAction => ({
    kind,
    label,
    ariaLabel: `${label}: ${item.name}`,
  });
  const price = priceOf(item) ?? 0;
  switch (state) {
    case "owned":
      return make("equip", "Equip");
    case "sponsor": {
      const tier = isOffer(item) ? "" : sponsorTierLabel(item.sponsorTier ?? "");
      return make("sponsor", tier ? `Sponsor ${tier}` : "Sponsor");
    }
    case "too-poor":
      return make("short", `Need ${pointsShort(price, balance).toLocaleString("en")} more points`);
    case "guest-redeem":
    case "redeemable":
      return make("redeem", `Redeem for ${pts(price)}`);
    default:
      return make("none", STATUS_TEXT[state] ?? "");
  }
}

/** `2027-01-31` as `31 Jan`, in UTC so server and browser agree. */
function dayMonth(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** The small lines under a card's description: stock, end date, perk, held and free counts. */
export function itemNotes(item: Cosmetic | PowerUpOffer): string[] {
  if (isOffer(item)) {
    return [
      ...(item.held > 0 ? [`You have ${item.held}`] : []),
      ...(item.freeToday > 0 ? [`${item.freeToday} free today`] : []),
    ];
  }
  const notes: string[] = [];
  if (item.rarity === "limited" && item.stock !== null) notes.push(`${item.stock} left`);
  if (item.rarity === "limited" && item.endsAt !== null)
    notes.push(`Ends ${dayMonth(item.endsAt)}`);
  if (item.grantsPowerUp) notes.push(`Free ${POWER_UP_DEFS[item.grantsPowerUp].name} every day`);
  return notes;
}

const KIND_ORDER = [...COSMETIC_KINDS, "power-up"] as const;

const sortKey = (entry: ShopEntry) =>
  entry.type === "offer"
    ? {
        kind: KIND_ORDER.length - 1,
        rarity: 0,
        price: entry.offer.pricePoints,
        name: entry.offer.name,
      }
    : {
        kind: KIND_ORDER.indexOf(entry.item.kind),
        rarity: COSMETIC_RARITIES.indexOf(entry.item.rarity),
        price: entry.item.pricePoints ?? Number.POSITIVE_INFINITY,
        name: entry.item.name,
      };

/** Kind (tools, characters, pens, frames, then Offers), rarity, price, then name. */
export function sortItems(entries: readonly ShopEntry[]): ShopEntry[] {
  return [...entries].sort((a, b) => {
    const x = sortKey(a);
    const y = sortKey(b);
    return (
      x.kind - y.kind || x.rarity - y.rarity || x.price - y.price || x.name.localeCompare(y.name)
    );
  });
}

/** The equipped item id per kind, read from the inventory flags. */
export function equippedOf(inventory: readonly InventoryItem[], catalogue: readonly Cosmetic[]) {
  const kindOf = new Map(catalogue.map((item) => [item.id, item.kind]));
  const equipped: Partial<Record<CosmeticKind, string>> = {};
  for (const entry of inventory) {
    const kind = kindOf.get(entry.cosmeticId);
    if (kind && entry.equipped && !entry.revoked && !entry.suspended) {
      equipped[kind] = entry.cosmeticId;
    }
  }
  return equipped;
}

/** A new inventory with `equipped` flags moved to the given item of its kind. */
export function withEquipped(
  inventory: readonly InventoryItem[],
  catalogue: readonly Cosmetic[],
  cosmeticId: string,
): InventoryItem[] {
  const kind = catalogue.find((item) => item.id === cosmeticId)?.kind;
  if (!kind) return [...inventory];
  const kindOf = new Map(catalogue.map((item) => [item.id, item.kind]));
  return inventory.map((entry) =>
    kindOf.get(entry.cosmeticId) === kind
      ? { ...entry, equipped: entry.cosmeticId === cosmeticId }
      : entry,
  );
}

/** Add a redeemed item and take one off a numeric stock. */
export function withPurchase(
  data: { catalogue: Cosmetic[]; inventory: InventoryItem[]; balance: number },
  result: { balance: number; item: InventoryItem },
) {
  return {
    balance: result.balance,
    inventory: [
      ...data.inventory.filter((e) => e.cosmeticId !== result.item.cosmeticId),
      result.item,
    ],
    catalogue: data.catalogue.map((item) =>
      item.id === result.item.cosmeticId && item.stock !== null
        ? { ...item, stock: Math.max(0, item.stock - 1) }
        : item,
    ),
  };
}

/** Set the held count of a redeemed Offer and the new balance. */
export function withPowerUpPurchase(
  data: PowerUpsListOutput,
  powerUpId: PowerUpId,
  result: { balance: number; held: number },
): PowerUpsListOutput {
  return {
    ...data,
    balance: result.balance,
    powerUps: data.powerUps.map((offer) =>
      offer.id === powerUpId ? { ...offer, held: result.held } : offer,
    ),
  };
}

/** One picture per kind: the override when its kind matches, else the equipped item, else the starter. */
export function lookOf(
  catalogue: readonly Cosmetic[],
  equipped: Partial<Record<CosmeticKind, string>>,
  override: Cosmetic | null = null,
): Record<CosmeticKind, Cosmetic | null> {
  const byId = new Map(catalogue.map((item) => [item.id, item]));
  const pick = (kind: CosmeticKind) =>
    override?.kind === kind
      ? override
      : (byId.get(equipped[kind] ?? "") ?? byId.get(STARTER_SET[kind]) ?? null);
  return {
    tool: pick("tool"),
    character: pick("character"),
    pen: pick("pen"),
    frame: pick("frame"),
  };
}

export interface ShopGroup {
  kind: (typeof KIND_ORDER)[number];
  label: string;
  entries: ShopEntry[];
}

/**
 * Shown entries split into kind groups in shop order, with empty kinds dropped. Inside a group
 * a sponsor item comes first, then the rest in the order given.
 */
export function groupEntries(entries: readonly ShopEntry[]): ShopGroup[] {
  return KIND_ORDER.flatMap((kind) => {
    const inKind = entries.filter((entry) =>
      entry.type === "offer" ? kind === "power-up" : entry.item.kind === kind,
    );
    const sponsors = inKind.filter(
      (entry) => entry.type === "cosmetic" && entry.item.obtain === "sponsor",
    );
    const rest = inKind.filter((entry) => !sponsors.includes(entry));
    const group = [...sponsors, ...rest];
    if (group.length === 0) return [];
    return [
      {
        kind,
        label: kind === "power-up" ? "Power-ups" : KIND_LABEL[kind],
        entries: group,
      },
    ];
  });
}
