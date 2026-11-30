import { cn } from "~/shared/lib/utils";
import type { Cosmetic } from "../ports";

const rarityClasses: Record<Cosmetic["rarity"], string> = {
  common: "bg-secondary text-secondary-foreground",
  rare: "bg-brand-purple text-brand-purple-foreground",
  epic: "bg-mode-draw text-mode-draw-ink",
  legendary: "bg-sponsor-gold text-mode-daily-ink",
};

/** The rarity as a small crayon pill. The word is the signal, the colour only decorates. */
export function RarityTag({
  rarity,
  className,
}: {
  rarity: Cosmetic["rarity"];
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center rounded-[10px_4px_9px_5px/5px_9px_4px_10px] border-2 border-border px-2 py-0.5 text-sm font-bold capitalize",
        rarityClasses[rarity],
        className,
      )}
    >
      {rarity}
    </span>
  );
}
