import type { CosmeticKind, SponsorTierId, SponsorTierView } from "@repo/shared/contract";
import { useState } from "react";
import { ItemThumb } from "~/features/shop";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";
import { formatMinorPrice } from "../fixtures";

const TIER_COPY: Record<SponsorTierId, string> = {
  "usd-2": "You get a gold star frame that twinkles on your profile.",
  "usd-4": "You get Goldie, a golden ghost with a crown and a coin shower.",
  "usd-10": "You get The Golden Spoon, the shiniest digger in the graveyard.",
};

const KIND_SINGULAR: Record<CosmeticKind, string> = {
  tool: "Tool",
  character: "Character",
  pen: "Pen",
  frame: "Frame",
};

export interface TierCardProps {
  tier: SponsorTierView;
  /** Disabled while the age confirmation box is unticked (for linked players). */
  disabled?: boolean;
  /** True while checkout for this tier is being started. */
  pending?: boolean;
  onStart: (tier: SponsorTierId, cosmeticId: string) => void;
  className?: string;
}

/** One sponsor price card: pick one item, then Start. Owned items cannot be picked. */
export function TierCard({
  tier,
  disabled = false,
  pending = false,
  onStart,
  className,
}: TierCardProps) {
  const price = formatMinorPrice(tier.priceMinor, tier.currency);
  const firstFree = tier.items.find((entry) => !entry.owned)?.cosmetic.id;
  const [picked, setPicked] = useState<string | undefined>(firstFree);
  const current =
    tier.items.find((entry) => entry.cosmetic.id === picked && !entry.owned) ??
    tier.items.find((entry) => entry.cosmetic.id === firstFree);
  const allOwned = current === undefined;
  const item = current?.cosmetic ?? tier.items[0]?.cosmetic;
  if (!item) return null;

  return (
    <StickerCard
      data-tier={tier.tier}
      data-owned={allOwned ? "true" : "false"}
      className={cn("relative h-full gap-2.5 border-sponsor-gold px-4 py-4", className)}
    >
      <span className="grid aspect-[3/2] w-full place-items-center rounded-md border-2 border-dashed border-sponsor-gold bg-chip">
        <ItemThumb item={item} alt={item.name} className="h-[80%] w-auto max-w-[80%]" />
      </span>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="m-0 font-pixel text-3xl leading-none">{price}</p>
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="font-heading text-xl leading-none text-sponsor-gold motion-safe:animate-pulse"
          >
            ✦
          </span>
          <span className="inline-flex min-h-6 items-center rounded-full border-2 border-rarity-ink bg-sponsor-gold px-2.5 text-xs font-bold text-rarity-ink">
            {KIND_SINGULAR[item.kind]}
          </span>
        </span>
      </div>
      <h3 className="m-0 font-heading text-2xl leading-tight text-balance">{item.name}</h3>
      <p className="m-0 text-base text-pretty text-muted-foreground min-[700px]:text-sm">
        {TIER_COPY[tier.tier]}
      </p>
      <fieldset
        aria-label={`Pick one item for `}
        className="m-0 grid min-w-0 grid-cols-2 gap-2 border-0 p-0 min-[700px]:grid-cols-4"
      >
        {tier.items.map((entry) => {
          const selected = !entry.owned && entry.cosmetic.id === current?.cosmetic.id;
          return (
            <Button
              key={entry.cosmetic.id}
              type="button"
              variant="outline"
              aria-pressed={selected}
              aria-label={entry.owned ? `${entry.cosmetic.name}, owned` : entry.cosmetic.name}
              disabled={entry.owned}
              onClick={() => setPicked(entry.cosmetic.id)}
              className={cn(
                "grid h-auto min-h-11 place-items-center rounded-md border-2 bg-chip p-1 text-xs font-bold",
                selected ? "ring-4 ring-sponsor-gold" : "",
                entry.owned ? "opacity-50" : "",
              )}
            >
              <ItemThumb item={entry.cosmetic} alt="" className="h-10 w-10" />
              <span>{entry.owned ? "Owned" : entry.cosmetic.name}</span>
            </Button>
          );
        })}
      </fieldset>
      <p className="m-0 font-bold text-card-foreground">
        +{tier.bonusPoints.toLocaleString("en")} bonus points
      </p>
      {allOwned ? (
        <p className="m-0 mt-auto flex min-h-12 items-center justify-center rounded-[14px_22px_12px_20px/20px_12px_22px_14px] border-2 border-dashed border-sponsor-gold px-3 text-center font-bold">
          Owned
        </p>
      ) : (
        <CrayonButton
          tone="primary"
          disabled={disabled || pending}
          aria-label={`${pending ? "Starting" : "Start"} ${price}: ${item.name}`}
          onClick={() => onStart(tier.tier, item.id)}
          className={cn(
            "mt-auto min-h-12 w-full text-2xl",
            !(disabled || pending) &&
              "border-rarity-ink bg-sponsor-gold text-rarity-ink hover:bg-sponsor-gold",
          )}
        >
          {pending ? "Starting..." : `Start ${price}: ${item.name}`}
        </CrayonButton>
      )}
    </StickerCard>
  );
}
