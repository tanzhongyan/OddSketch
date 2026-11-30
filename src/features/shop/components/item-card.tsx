import { Sparkles } from "lucide-react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { cn } from "~/shared/lib/utils";
import type { Cosmetic } from "../ports";
import { type ItemState, pointsShort } from "../view-model";
import { ItemArt } from "./item-art";
import { RarityTag } from "./rarity-tag";

export interface ItemCardProps {
  item: Cosmetic;
  state: ItemState;
  balance: number;
  onBuy: (item: Cosmetic) => void;
  onEquip: (item: Cosmetic) => void;
  /** An equip call for this item is in flight. */
  equipPending?: boolean;
  className?: string;
}

function Price({ item }: { item: Cosmetic }) {
  return (
    <p className="m-0 font-heading text-2xl">
      {item.pricePoints?.toLocaleString("en")} <span className="text-lg">pts</span>
    </p>
  );
}

function StateArea({ item, state, balance, onBuy, onEquip, equipPending }: ItemCardProps) {
  switch (state) {
    case "equipped":
      return <p className="m-0 font-bold text-success">Equipped</p>;
    case "owned":
      return (
        <div className="flex flex-col gap-2">
          <p className="m-0 font-bold">Owned</p>
          <CrayonButton
            tone="multiplayer"
            disabled={equipPending}
            onClick={() => onEquip(item)}
            aria-label={`Equip ${item.name}`}
            className="min-h-11 self-start text-xl"
          >
            Equip
          </CrayonButton>
        </div>
      );
    case "revoked":
      return <p className="m-0 font-bold text-muted-foreground">Refunded</p>;
    case "sold-out":
      return <p className="m-0 font-bold text-muted-foreground">Sold out</p>;
    case "exclusive":
      return (
        <div className="flex flex-col gap-1">
          <p className="m-0 flex items-center gap-1.5 font-bold">
            <Sparkles aria-hidden="true" className="size-4" />
            Sponsor exclusive
          </p>
          <CrayonLink href="/sponsor" className="text-sm">
            See how to get it
          </CrayonLink>
        </div>
      );
    case "too-poor":
    case "guest-buy":
    case "buyable": {
      const short = item.pricePoints === null ? 0 : pointsShort(item.pricePoints, balance);
      const poor = state === "too-poor";
      return (
        <div className="flex flex-col gap-2">
          <Price item={item} />
          {item.stock !== null ? <p className="m-0 text-sm font-bold">{item.stock} left</p> : null}
          <CrayonButton
            tone="daily"
            aria-label={`Buy ${item.name}`}
            aria-disabled={poor || undefined}
            data-disabled={poor ? "" : undefined}
            onClick={() => onBuy(item)}
            className="min-h-11 self-start text-xl"
          >
            Buy
          </CrayonButton>
          {poor ? (
            <p className="m-0 text-sm font-bold">Need {short.toLocaleString("en")} more points</p>
          ) : null}
        </div>
      );
    }
  }
}

/** One cosmetic as a sticker: picture, name, rarity and the one thing the player can do with it. */
export function ItemCard(props: ItemCardProps) {
  const { item, state, className } = props;
  const exclusive = state === "exclusive" || item.sponsorTier !== null;
  return (
    <StickerCard
      data-state={state}
      className={cn(
        "relative h-full gap-3 py-4",
        exclusive && "border-sponsor-gold bg-sponsor-gold/15",
        state === "revoked" && "border-dashed opacity-90",
        className,
      )}
    >
      <div
        className={cn(
          "grid place-items-center rounded-[12px_16px_10px_14px/14px_10px_16px_12px] border-2 border-dashed border-border bg-background py-2",
          exclusive && "border-sponsor-gold",
        )}
      >
        <ItemArt src={item.image} name={item.name} />
      </div>
      <h3 className="m-0 font-heading text-2xl leading-tight text-balance">{item.name}</h3>
      <RarityTag rarity={item.rarity} />
      <StateArea {...props} />
    </StickerCard>
  );
}
