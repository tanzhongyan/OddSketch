import { Lock } from "lucide-react";
import type { RefObject } from "react";
import { type Cosmetic, type CosmeticKind, ItemThumb, StatusBadge } from "~/features/shop";
import { Button } from "~/shared/components/ui/button";
import { Dialog, DialogContent } from "~/shared/components/ui/dialog";
import { cn } from "~/shared/lib/utils";
import type { PickerTile } from "../view-model";

export const KIND_NOUN: Record<CosmeticKind, string> = {
  tool: "tool",
  character: "character",
  pen: "pen",
  frame: "frame",
};

const edgeClasses: Record<Cosmetic["rarity"], string> = {
  common: "border-rarity-common-edge",
  rare: "border-rarity-rare-edge",
  epic: "border-rarity-epic-edge",
  limited: "border-rarity-limited-edge",
  unobtainable: "border-rarity-unobtainable-edge",
};

const tileClass =
  "relative flex min-h-11 flex-col items-center gap-1 rounded-md border-3 bg-card p-2 text-center text-sm font-bold";

export interface PickerTiles {
  owned: PickerTile[];
  locked: PickerTile[];
}

export interface PickerContentProps {
  kind: CosmeticKind;
  tiles: PickerTiles;
  /** The item whose equip is in flight; every owned tile waits until it settles. */
  pendingId: string | null;
  onEquip: (item: Cosmetic) => void;
}

/** The picker body: owned tiles equip in place, locked tiles link to the shop tab of the kind. */
export function PickerContent({ kind, tiles, pendingId, onEquip }: PickerContentProps) {
  const titleId = `picker-title-${kind}`;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1 pr-10">
        <h2 id={titleId} className="m-0 font-heading text-3xl leading-tight">
          Change {KIND_NOUN[kind]}
        </h2>
        <p className="m-0 text-sm text-muted-foreground">Tap one to equip it</p>
      </div>
      {tiles.owned.length > 0 ? (
        <section aria-label="Yours" className="flex flex-col gap-2">
          <h3 className="m-0 font-heading text-xl">Yours</h3>
          <ul className="m-0 grid list-none grid-cols-3 gap-x-2 gap-y-5 p-0 pt-2 min-[700px]:grid-cols-4">
            {tiles.owned.map(({ item, equipped }) => (
              <li key={item.id} className="min-w-0">
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`Equip ${item.name}`}
                  aria-pressed={equipped}
                  disabled={pendingId !== null}
                  onClick={() => {
                    if (!equipped) onEquip(item);
                  }}
                  className={cn(
                    tileClass,
                    "h-auto w-full gap-1 whitespace-normal",
                    edgeClasses[item.rarity],
                  )}
                >
                  {equipped ? (
                    <StatusBadge
                      badge="equipped"
                      className="-top-3 right-auto left-1/2 -translate-x-1/2 whitespace-nowrap"
                    />
                  ) : null}
                  <ItemThumb item={item} alt="" className="size-12" />
                  <span className="w-full break-words [overflow-wrap:anywhere]">{item.name}</span>
                  {pendingId === item.id ? <span>Equipping...</span> : null}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {tiles.locked.length > 0 ? (
        <section aria-label="In the shop" className="flex flex-col gap-2">
          <h3 className="m-0 font-heading text-xl">In the shop</h3>
          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0 min-[700px]:grid-cols-4">
            {tiles.locked.map(({ item, priceLabel }) => (
              <li key={item.id} className="min-w-0">
                <a
                  href={`/shop?kind=${kind}`}
                  aria-label={`Get ${item.name} in the shop`}
                  className={cn(tileClass, "w-full opacity-50", edgeClasses[item.rarity])}
                >
                  <Lock aria-hidden="true" className="size-4" />
                  <ItemThumb item={item} alt="" className="size-12" />
                  <span className="w-full break-words [overflow-wrap:anywhere]">{item.name}</span>
                  <span>{priceLabel}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

export interface CosmeticPickerProps extends PickerContentProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The slot button that opened the picker; focus goes back to it on close. */
  returnFocusTo: RefObject<HTMLElement | null>;
}

/** One picker for every kind, in the shared dialog. It stays open after an equip. */
export function CosmeticPicker({
  open,
  onOpenChange,
  returnFocusTo,
  ...content
}: CosmeticPickerProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-labelledby={`picker-title-${content.kind}`}
        className="sm:max-w-[560px] max-h-[85svh] overflow-y-auto"
        finalFocus={returnFocusTo}
      >
        <PickerContent {...content} />
      </DialogContent>
    </Dialog>
  );
}
