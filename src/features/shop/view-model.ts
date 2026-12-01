import type { Cosmetic, CosmeticKind, InventoryItem } from "./ports";

export const KIND_LABEL: Record<CosmeticKind, string> = {
  tool: "Tools",
  character: "Characters",
  pen: "Pens",
  frame: "Frames",
};

export type ItemState =
  | "equipped"
  | "owned"
  | "revoked"
  | "sold-out"
  | "exclusive"
  | "guest-redeem"
  | "too-poor"
  | "redeemable";

export interface ItemContext {
  inventory: readonly InventoryItem[];
  equipped: Partial<Record<CosmeticKind, string>>;
  balance: number;
  isLinked: boolean;
}

export function canAfford(price: number, balance: number): boolean {
  return balance >= price;
}

export function afterBalance(price: number, balance: number): number {
  return balance - price;
}

/** Points still missing for a price, 0 when the balance covers it. */
export function pointsShort(price: number, balance: number): number {
  return Math.max(0, price - balance);
}

/** The card state of one item. The first matching rule wins. */
export function itemState(item: Cosmetic, context: ItemContext): ItemState {
  const owned = context.inventory.find((entry) => entry.cosmeticId === item.id);
  if (owned?.revoked) return "revoked";
  if (owned) return context.equipped[item.kind] === item.id ? "equipped" : "owned";
  if (item.stock === 0) return "sold-out";
  if (item.pricePoints === null) return "exclusive";
  if (!context.isLinked) return "guest-redeem";
  return canAfford(item.pricePoints, context.balance) ? "redeemable" : "too-poor";
}

export type ItemActionKind = "redeem" | "equip" | "sponsor" | "none";

export interface ItemAction {
  kind: ItemActionKind;
  /** Full button text, for the preview panel. */
  label: string;
  /** Short button text, for the phone action bar. */
  short: string;
  ariaLabel: string;
  /** The button is shown but does nothing. `too-poor` stays focusable and explains itself. */
  disabled: boolean;
  /** The price or status line next to the item name. */
  note: string;
}

const pts = (value: number) => `${value.toLocaleString("en")} pts`;

/**
 * The one thing the player can do with the selected item, shared by the preview panel and the
 * phone action bar so the two always agree.
 */
export function itemAction(
  item: Cosmetic,
  state: ItemState,
  balance: number,
  extra: { requestReward?: string; sponsorLabel?: string } = {},
): ItemAction {
  const fixed = (label: string, note = label): ItemAction => ({
    kind: "none",
    label,
    short: label,
    ariaLabel: `${label}: ${item.name}`,
    disabled: true,
    note,
  });
  switch (state) {
    case "equipped":
      return fixed("Equipped");
    case "owned":
      return {
        kind: "equip",
        label: "Equip",
        short: "Equip",
        ariaLabel: `Equip ${item.name}`,
        disabled: false,
        note: "Owned",
      };
    case "revoked":
      return fixed("Refunded");
    case "sold-out":
      return fixed("Sold out");
    case "exclusive": {
      if (extra.requestReward) {
        return fixed("Win the request", `Win a ${extra.requestReward} request`);
      }
      const tier = extra.sponsorLabel ?? "gift";
      return {
        kind: "sponsor",
        label: `Sponsor ${tier}`,
        short: `Sponsor ${tier}`,
        ariaLabel: `Sponsor ${tier}: ${item.name}`,
        disabled: false,
        note: `Sponsor gift · ${tier}`,
      };
    }
    case "too-poor": {
      const short = pointsShort(item.pricePoints ?? 0, balance);
      return {
        kind: "redeem",
        label: `Need ${short.toLocaleString("en")} more points`,
        short: "Need more",
        ariaLabel: `Redeem ${item.name}`,
        disabled: true,
        note: pts(item.pricePoints ?? 0),
      };
    }
    case "guest-redeem":
    case "redeemable":
      return {
        kind: "redeem",
        label: `Redeem for ${pts(item.pricePoints ?? 0)}`,
        short: "Redeem",
        ariaLabel: `Redeem ${item.name}`,
        disabled: false,
        note: pts(item.pricePoints ?? 0),
      };
  }
}

/** The equipped item id per kind, read from the inventory flags. */
export function equippedOf(inventory: readonly InventoryItem[], catalogue: readonly Cosmetic[]) {
  const kindOf = new Map(catalogue.map((item) => [item.id, item.kind]));
  const equipped: Partial<Record<CosmeticKind, string>> = {};
  for (const entry of inventory) {
    const kind = kindOf.get(entry.cosmeticId);
    if (kind && entry.equipped && !entry.revoked) equipped[kind] = entry.cosmeticId;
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

/** Add a bought item and take one off a numeric stock. */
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

/** One uuid per open dialog: `current` is stable until `renew`. */
export function createKeySource(make: () => string) {
  let key = make();
  return {
    current: () => key,
    renew: () => {
      key = make();
      return key;
    },
  };
}

const STARTER_LOOK: Record<CosmeticKind, string> = {
  tool: "wobble-spade",
  character: "blobby",
  pen: "plain-crayon",
  frame: "doodle-box",
};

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
      : (byId.get(equipped[kind] ?? "") ?? byId.get(STARTER_LOOK[kind]) ?? null);
  return {
    tool: pick("tool"),
    character: pick("character"),
    pen: pick("pen"),
    frame: pick("frame"),
  };
}
