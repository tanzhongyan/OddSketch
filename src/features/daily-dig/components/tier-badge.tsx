import { cn } from "~/shared/lib/utils";
import { TIER_METRES, TIER_NAMES, type Tier } from "../run/model";

export const tierDot: Record<Tier, string> = {
  crumb: "bg-tier-1",
  pebble: "bg-tier-2",
  nugget: "bg-tier-3",
  crystal: "bg-tier-4",
  relic: "bg-tier-5",
  moonstone: "bg-tier-6",
};

/** The tier sticker: a tilted card with the tier's colour dot and name. */
export function TierBadge({
  tier,
  tiltDeg = -3,
  className,
}: {
  tier: Tier;
  tiltDeg?: number;
  className?: string;
}) {
  return (
    <span
      data-tier={tier}
      className={cn(
        "inline-flex items-center gap-2 rounded-[12px_20px_10px_18px] border-4 border-border bg-card px-[18px] pt-1.5 pb-2 font-heading text-3xl leading-none text-foreground shadow-[3px_4px_0_var(--color-shadow)]",
        className,
      )}
      style={{ rotate: `${tiltDeg}deg` }}
    >
      <span
        aria-hidden="true"
        className={cn("size-5 rounded-full border-[2.5px] border-border", tierDot[tier])}
      />
      {TIER_NAMES[tier]}
      <span className="sr-only">, {TIER_METRES[tier]} metres</span>
    </span>
  );
}
