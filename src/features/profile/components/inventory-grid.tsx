import {
  type Cosmetic,
  equippedOf,
  groupByKind,
  type InventoryItem,
  ItemCard,
  itemState,
  KIND_LABEL,
} from "~/features/shop";
import { LabelTag } from "~/shared/components/crayon/label-tag";

export interface InventoryGridProps {
  catalogue: Cosmetic[];
  inventory: InventoryItem[];
  onEquip: (item: Cosmetic) => void;
  equipPendingId?: string | null;
}

/** Owned cosmetics grouped by kind, with the same Equip actions as the shop. */
export function InventoryGrid({
  catalogue,
  inventory,
  onEquip,
  equipPendingId = null,
}: InventoryGridProps) {
  const owned = new Set(inventory.map((entry) => entry.cosmeticId));
  const context = {
    inventory,
    equipped: equippedOf(inventory, catalogue),
    balance: 0,
    isLinked: true,
  };
  const groups = groupByKind(catalogue.filter((item) => owned.has(item.id)));
  return (
    <div className="flex flex-col gap-5">
      {groups.map((group) => (
        <section
          key={group.kind}
          aria-label={KIND_LABEL[group.kind]}
          className="flex flex-col gap-3"
        >
          <LabelTag tilt="none" className="px-2 py-1">
            <h3 className="m-0 font-heading text-2xl leading-none">{KIND_LABEL[group.kind]}</h3>
          </LabelTag>
          <ul className="m-0 grid list-none grid-cols-2 gap-4 p-0 min-[700px]:grid-cols-3">
            {group.items.map((item) => (
              <li key={item.id} className="min-w-0">
                <ItemCard
                  item={item}
                  state={itemState(item, context)}
                  balance={0}
                  onBuy={() => {}}
                  onEquip={onEquip}
                  equipPending={equipPendingId === item.id}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
