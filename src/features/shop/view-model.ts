import type { Cosmetic, CosmeticKind, InventoryItem } from "./ports";

export const KIND_ORDER: readonly CosmeticKind[] = ["tool", "character", "pen", "frame"];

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
  | "guest-buy"
  | "too-poor"
  | "buyable";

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
  if (!context.isLinked) return "guest-buy";
  return canAfford(item.pricePoints, context.balance) ? "buyable" : "too-poor";
}

/** Catalogue items per kind in display order; kinds with no items are left out. */
export function groupByKind<T extends { kind: CosmeticKind }>(
  items: readonly T[],
): { kind: CosmeticKind; items: T[] }[] {
  return KIND_ORDER.map((kind) => ({
    kind,
    items: items.filter((item) => item.kind === kind),
  })).filter((group) => group.items.length > 0);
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
