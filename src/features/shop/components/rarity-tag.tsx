import type { ReactNode } from "react";
import { cn } from "~/shared/lib/utils";
import type { Cosmetic } from "../ports";

const rarityClasses: Record<Cosmetic["rarity"] | "starter", string> = {
  starter: "bg-card text-card-foreground",
  common: "bg-rarity-common text-rarity-ink",
  rare: "bg-rarity-rare text-rarity-ink",
  epic: "bg-rarity-epic text-rarity-ink",
  limited: "bg-rarity-limited text-rarity-ink",
  unobtainable: "bg-rarity-unobtainable text-rarity-ink",
};

const edgeBorders: Record<Cosmetic["rarity"], string> = {
  common: "border-rarity-common-edge",
  rare: "border-rarity-rare-edge",
  epic: "border-rarity-epic-edge",
  limited: "border-rarity-limited-edge",
  unobtainable: "border-rarity-unobtainable-edge",
};

const tagClassName =
  "inline-flex min-h-6 w-fit items-center rounded-[12px_5px_11px_6px] border-2 border-border px-2 text-xs font-bold";

/** The rarity as a small crayon pill. The word is the signal, the colour only decorates. */
export function RarityTag({
  rarity,
  className,
}: {
  rarity: Cosmetic["rarity"] | "starter";
  className?: string;
}) {
  return (
    <span
      className={cn(
        tagClassName,
        "capitalize",
        rarity !== "starter" && edgeBorders[rarity],
        rarityClasses[rarity],
        className,
      )}
    >
      {rarity}
    </span>
  );
}

/** A plain chip for events like Halloween or Request, or the gold Sponsor chip. */
export function EventTag({
  children,
  sponsor = false,
}: {
  children: ReactNode;
  sponsor?: boolean;
}) {
  return (
    <span
      className={cn(
        tagClassName,
        sponsor ? "border-rarity-ink bg-sponsor-gold text-rarity-ink" : "bg-card text-foreground",
      )}
    >
      {children}
    </span>
  );
}
