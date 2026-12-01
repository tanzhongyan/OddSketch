import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";
import type { Cosmetic } from "../ports";
import { type ItemState, itemAction, itemNotes } from "../view-model";
import { ItemThumb } from "./item-art";
import { EventTag, RarityTag } from "./rarity-tag";

export interface ItemCardProps {
  item: Cosmetic;
  state: ItemState;
  /** Everyone owns it from the first visit. */
  starter?: boolean;
  selected: boolean;
  onSelect: (item: Cosmetic) => void;
  className?: string;
}

function Foot({ item, state }: { item: Cosmetic; state: ItemState }) {
  if (state === "redeemable" || state === "guest-redeem" || state === "too-poor") {
    return (
      <span className="flex flex-col gap-0.5">
        <span className="font-pixel text-lg">{item.pricePoints?.toLocaleString("en")} pts</span>
        {itemNotes(item).map((note) => (
          <span key={note} className="text-sm font-bold">
            {note}
          </span>
        ))}
      </span>
    );
  }
  return <span className="font-bold">{itemAction(item, state, 0).label}</span>;
}

/** One cosmetic as a selectable sticker: art, name, chips, one line of copy and the price or status. */
export function ItemCard({
  item,
  state,
  starter = false,
  selected,
  onSelect,
  className,
}: ItemCardProps) {
  const sponsor = item.sponsorTier !== null;
  return (
    <StickerCard
      data-state={state}
      className={cn(
        "relative h-full gap-2 px-3 py-3 transition-[translate,rotate] duration-100 hover:-translate-y-0.5 hover:-rotate-[0.4deg] motion-reduce:transition-none motion-reduce:hover:translate-none motion-reduce:hover:rotate-none",
        selected && "outline-3 outline-offset-3 outline-brand-purple",
        sponsor && "border-sponsor-gold",
        state === "revoked" && "border-dashed opacity-90",
        className,
      )}
    >
      <span
        className={cn(
          "grid aspect-[4/3] w-full place-items-center rounded-md border-2 border-border bg-chip",
          sponsor && "border-sponsor-gold",
        )}
      >
        <ItemThumb item={item} className="h-[80%] w-auto max-w-[80%]" />
      </span>
      <h3 className="m-0 font-heading text-2xl leading-tight text-balance">
        <Button
          variant="ghost"
          aria-pressed={selected}
          onClick={() => onSelect(item)}
          className="h-auto justify-start rounded-none border-0 p-0 text-left font-heading text-2xl leading-tight font-normal whitespace-normal text-inherit transition-none after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] hover:bg-transparent hover:text-inherit focus-visible:ring-0 focus-visible:after:outline-3 focus-visible:after:outline-offset-3 focus-visible:after:outline-ring active:not-aria-[haspopup]:translate-y-0 aria-pressed:bg-transparent dark:hover:bg-transparent"
        >
          {item.name}
        </Button>
      </h3>
      <span className="flex flex-wrap gap-1">
        <RarityTag rarity={starter ? "starter" : item.rarity} />
        {sponsor ? <EventTag sponsor>Sponsor</EventTag> : null}
      </span>
      {item.description ? (
        <p className="m-0 text-sm text-pretty text-muted-foreground">{item.description}</p>
      ) : null}
      <span className="mt-auto pt-1">
        <Foot item={item} state={state} />
      </span>
    </StickerCard>
  );
}
