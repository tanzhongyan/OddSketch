import {
  type CosmeticKind,
  ItemThumb,
  RarityTag,
  ShopCardShell,
  TryOnTitle,
} from "~/features/shop";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import type { Slot } from "../view-model";
import { KIND_NOUN } from "./cosmetic-picker";

export interface InventoryGridProps {
  slots: readonly Slot[];
  /** Opens the one picker for a kind. */
  onOpen: (kind: CosmeticKind) => void;
}

/** "Your cosmetics": one slot card per kind, each with a Change button that opens the picker. */
export function InventoryGrid({ slots, onOpen }: InventoryGridProps) {
  const empty = slots.every((slot) => slot.item === null);
  return (
    <StickerCard role="region" aria-labelledby="inventory-title" className="gap-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="inventory-title" className="m-0 font-heading text-3xl leading-tight">
          Your cosmetics
        </h2>
        <CrayonLink href="/shop">Open shop</CrayonLink>
      </div>
      {empty ? (
        <p className="m-0 text-muted-foreground">No cosmetics yet. Visit the shop to find more.</p>
      ) : (
        <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 min-[700px]:grid-cols-4 min-[700px]:gap-3.5">
          {slots.map((slot) => (
            <li key={slot.kind} className="flex min-w-0 flex-col gap-2">
              <p className="m-0 font-heading text-2xl leading-none text-muted-foreground">
                {slot.label}
              </p>
              {slot.item ? (
                <ShopCardShell
                  state="equipped"
                  tried={false}
                  rarity={slot.starter ? "starter" : slot.item.rarity}
                  className="flex-1"
                >
                  <TryOnTitle
                    name={slot.item.name}
                    selected={false}
                    onTryOn={() => onOpen(slot.kind)}
                    art={<ItemThumb item={slot.item} className="h-[80%] w-auto max-w-[80%]" />}
                  />
                  <span className="flex flex-wrap items-center gap-1">
                    <RarityTag rarity={slot.starter ? "starter" : slot.item.rarity} />
                  </span>
                  {slot.item.description ? (
                    <p className="m-0 text-base text-pretty text-muted-foreground min-[700px]:text-sm">
                      {slot.item.description}
                    </p>
                  ) : null}
                  <CrayonButton
                    tone="secondary"
                    aria-haspopup="dialog"
                    onClick={() => onOpen(slot.kind)}
                    className="mt-auto min-h-11 w-full px-3 text-xl whitespace-normal"
                  >
                    Change {KIND_NOUN[slot.kind]}
                  </CrayonButton>
                </ShopCardShell>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </StickerCard>
  );
}
