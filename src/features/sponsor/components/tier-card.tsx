import type { CosmeticKind, SponsorTierId, SponsorTierView } from "@repo/shared/contract";
import { ItemThumb } from "~/features/shop";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { cn } from "~/shared/lib/utils";
import { formatMinorPrice } from "../fixtures";

const KIND_SINGULAR: Record<CosmeticKind, string> = {
  tool: "Tool",
  character: "Character",
  pen: "Pen",
  frame: "Frame",
};

const TIER_COPY: Record<SponsorTierId, string> = {
  "sgd-5": "You get a gold star frame that twinkles on your profile.",
  "sgd-15": "You get Goldie, a golden ghost with a crown and a coin shower.",
  "sgd-50": "You get The Golden Spoon, the shiniest digger in the graveyard.",
};

export interface TierCardProps {
  tier: SponsorTierView;
  /** Disabled while the age confirmation box is unticked (for linked players). */
  disabled?: boolean;
  /** True while checkout for this tier is being started. */
  pending?: boolean;
  onStart: (tier: SponsorTierId) => void;
  className?: string;
}

/** One sponsor tier card: price, exclusive gold cosmetic, bonus points, and Start or Owned. */
export function TierCard({
  tier,
  disabled = false,
  pending = false,
  onStart,
  className,
}: TierCardProps) {
  const price = formatMinorPrice(tier.priceMinor, tier.currency);
  const copy = TIER_COPY[tier.tier] ?? tier.cosmetic.description;
  return (
    <StickerCard
      data-tier={tier.tier}
      data-owned={tier.owned ? "true" : "false"}
      className={cn("relative h-full gap-2.5 border-sponsor-gold px-4 py-4", className)}
    >
      <span className="grid aspect-[3/2] w-full place-items-center rounded-md border-2 border-dashed border-sponsor-gold bg-chip">
        <ItemThumb
          item={tier.cosmetic}
          alt={tier.cosmetic.name}
          className="h-[80%] w-auto max-w-[80%]"
        />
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
            {KIND_SINGULAR[tier.cosmetic.kind]}
          </span>
        </span>
      </div>
      <h3 className="m-0 font-heading text-2xl leading-tight text-balance">{tier.cosmetic.name}</h3>
      <p className="m-0 text-base text-pretty text-muted-foreground min-[700px]:text-sm">{copy}</p>
      <p className="m-0 font-bold text-card-foreground">
        +{tier.bonusPoints.toLocaleString("en")} bonus points
      </p>
      {tier.owned ? (
        <p className="m-0 mt-auto flex min-h-12 items-center justify-center rounded-[14px_22px_12px_20px/20px_12px_22px_14px] border-2 border-dashed border-sponsor-gold px-3 text-center font-bold">
          Owned
        </p>
      ) : (
        <CrayonButton
          tone="primary"
          disabled={disabled || pending}
          aria-label={`${pending ? "Starting" : "Start"} ${price} sponsor tier: ${tier.cosmetic.name}`}
          onClick={() => onStart(tier.tier)}
          className={cn(
            "mt-auto min-h-12 w-full text-2xl",
            !(disabled || pending) &&
              "border-rarity-ink bg-sponsor-gold text-rarity-ink hover:bg-sponsor-gold",
          )}
        >
          {pending ? "Starting..." : "Start"}
        </CrayonButton>
      )}
    </StickerCard>
  );
}
