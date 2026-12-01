import type { PowerUpId } from "@repo/shared/contract";
import { Eye, Hourglass, type LucideIcon, Ruler } from "lucide-react";
import type { PowerUpOffer } from "../ports";
import { type ItemAction, type ItemState, itemAction } from "../view-model";
import { ActionButton, ItemNotes, ShopCardShell, TryOnTitle } from "./item-card";
import { EventTag } from "./rarity-tag";

const ICONS: Record<PowerUpId, LucideIcon> = {
  peek: Eye,
  hint: Ruler,
  extra_time: Hourglass,
};

export interface OfferCardProps {
  offer: PowerUpOffer;
  state: ItemState;
  /** The viewer's points, for the shortfall on a too-poor card. */
  balance: number;
  /** It shows in Try it on now. */
  selected?: boolean;
  onTryOn?: (offer: PowerUpOffer) => void;
  onAct: (offer: PowerUpOffer, action: ItemAction) => void;
  className?: string;
}

/** One power-up Offer: its effect, price, held and free counts, then its own Redeem. */
export function OfferCard({
  offer,
  state,
  balance,
  selected = false,
  onTryOn,
  onAct,
  className,
}: OfferCardProps) {
  const Icon = ICONS[offer.id];
  return (
    <ShopCardShell state={state} tried={selected} className={className}>
      <TryOnTitle
        name={offer.name}
        selected={selected}
        onTryOn={onTryOn ? () => onTryOn(offer) : undefined}
        art={
          <Icon aria-hidden="true" strokeWidth={2.4} className="size-14 text-brand-purple-ink" />
        }
      />
      <span className="flex flex-wrap gap-1">
        <EventTag>Power-up</EventTag>
      </span>
      <p className="m-0 text-base text-pretty text-muted-foreground min-[700px]:text-sm">
        {offer.effect}
      </p>
      <p className="m-0 font-pixel text-lg">{offer.pricePoints.toLocaleString("en")} pts</p>
      <ItemNotes item={offer} />
      <ActionButton
        item={offer}
        action={itemAction(offer, state, balance)}
        onAct={onAct}
        className="mt-auto w-full"
      />
    </ShopCardShell>
  );
}
