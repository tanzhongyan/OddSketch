import { cn } from "~/shared/lib/utils";
import { TIER_METRES, TIER_NAMES, type Tier } from "../run/model";

const tierFill: Record<Tier, string> = {
  crumb: "bg-tier-1 text-white",
  pebble: "bg-tier-2 text-white",
  nugget: "bg-tier-3 text-foreground",
  crystal: "bg-tier-4 text-foreground",
  relic: "bg-tier-5 text-foreground",
  moonstone: "bg-tier-6 text-white",
};

export const tierDot: Record<Tier, string> = {
  crumb: "bg-tier-1",
  pebble: "bg-tier-2",
  nugget: "bg-tier-3",
  crystal: "bg-tier-4",
  relic: "bg-tier-5",
  moonstone: "bg-tier-6",
};

/** The crayon stamp that names a tier and its metres. */
export function TierBadge({
  tier,
  tiltDeg = 0,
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
        "inline-flex flex-col items-center rounded-[8px_14px_8px_14px] border-3 border-border px-4 py-1 font-heading leading-none shadow-[3px_3px_0_var(--color-shadow)]",
        tierFill[tier],
        className,
      )}
      style={{ rotate: `${tiltDeg}deg` }}
    >
      <span className="text-3xl">{TIER_NAMES[tier]}</span>
      <span className="font-pixel text-xl">{TIER_METRES[tier]} m</span>
    </span>
  );
}
