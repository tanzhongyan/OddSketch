import { type Cosmetic, type ItemAction, ItemCard } from "~/features/shop";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import type { OwnedKindGroup } from "../view-model";

export interface InventoryGridProps {
  groups: readonly OwnedKindGroup[];
  pendingId?: string | null;
  onEquip: (item: Cosmetic) => void;
}

/** Owned cosmetics grouped by kind, reusing ItemCard with its action row and no Try on button. */
export function InventoryGrid({ groups, pendingId = null, onEquip }: InventoryGridProps) {
  const handleAct = (item: Cosmetic, action: ItemAction) => {
    if (action.kind === "equip") onEquip(item);
  };

  return (
    <StickerCard role="region" aria-labelledby="inventory-title" className="gap-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="inventory-title" className="m-0 font-heading text-3xl leading-tight">
          Your cosmetics
        </h2>
        <CrayonLink href="/shop">Open shop</CrayonLink>
      </div>
      {groups.length === 0 ? (
        <p className="m-0 text-muted-foreground">No cosmetics yet. Visit the shop to find more.</p>
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map((group) => (
            <section key={group.kind} aria-label={group.label} className="flex flex-col gap-2.5">
              <p className="m-0 font-heading text-2xl leading-none text-muted-foreground">
                {group.label}
              </p>
              <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 min-[700px]:grid-cols-[repeat(auto-fill,minmax(168px,1fr))] min-[700px]:gap-3.5">
                {group.items.map(({ item, state, starter }) => (
                  <li key={item.id} className="min-w-0">
                    <ItemCard
                      item={item}
                      state={state}
                      balance={0}
                      starter={starter}
                      pending={pendingId === item.id}
                      onAct={handleAct}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </StickerCard>
  );
}
