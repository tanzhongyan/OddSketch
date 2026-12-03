"use client";

import { Award } from "lucide-react";
import { useState } from "react";
import { ReplayCanvas } from "~/features/canvas-engine";
import { FramedDrawing } from "~/features/cosmetics";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { cn } from "~/shared/lib/utils";
import { slotSizeForRank } from "../lib/client-rules";
import type { PinnedDrawing } from "../types";
import { RequesterLine } from "./requester-line";

const sizeClasses = {
  "1x1": "min-[700px]:col-span-1 min-[1024px]:col-span-3",
  "2x1": "min-[700px]:col-span-1 min-[1024px]:col-span-4",
  "2x2": "min-[700px]:col-span-2 min-[1024px]:col-span-8 min-[1024px]:row-span-2",
} as const;

const placeStyles: Record<number, { label: string; className: string }> = {
  1: { label: "1st place", className: "bg-mode-daily text-mode-daily-ink" },
  2: { label: "2nd place", className: "bg-rarity-rare text-rarity-ink" },
  3: { label: "3rd place", className: "bg-wood text-wood-ink" },
};

export type BillboardSlotSize = keyof typeof sizeClasses;

export interface BillboardSlotProps {
  ad: PinnedDrawing;
  size?: BillboardSlotSize;
  className?: string;
}

/**
 * A pinned drawing on the cork wall. It replays while the pointer rests on it or keyboard focus
 * is inside it; place 1 to 3 winners wear a crayon ribbon. Size follows the rank.
 */
export function BillboardSlot({
  ad,
  size = slotSizeForRank(ad.rank),
  className,
}: BillboardSlotProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const ribbon = ad.place !== null ? placeStyles[ad.place] : undefined;

  return (
    <figure
      aria-label={`Pinned drawing by ${ad.artistHandle}`}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
      className={cn("m-0 flex min-w-0 flex-col", sizeClasses[size], className)}
    >
      <StickerCard
        className={cn(
          "relative flex h-full flex-col gap-2.5 p-3 pt-4",
          "before:absolute before:top-[-6px] before:left-1/2 before:z-[1] before:-ml-[5px] before:size-[11px] before:rounded-full before:border-2 before:border-shadow before:bg-house-red before:content-['']",
        )}
      >
        {ribbon ? (
          <span
            data-place-ribbon={ad.place}
            className={cn(
              "inline-flex w-fit -rotate-1 items-center gap-1 rounded-[10px_4px_10px_4px] border-2 border-border px-2.5 py-0.5 text-xs font-bold shadow-[2px_2px_0_var(--color-shadow)]",
              ribbon.className,
            )}
          >
            <Award aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.4} />
            {ribbon.label}
          </span>
        ) : null}
        <div className="my-auto w-full">
          <FramedDrawing frame={ad.frame ?? null}>
            <ReplayCanvas strokes={ad.strokes} playing={hovered || focused} />
          </FramedDrawing>
        </div>
        <figcaption className="flex flex-wrap items-start gap-2">
          <LabelTag tilt={ad.rank % 2 === 0 ? "right" : "left"} className="text-base">
            <span className="font-bold">{ad.artistHandle}</span>
            <span className="text-muted-foreground"> the {ad.artistCharacter}</span>
          </LabelTag>
          <RequesterLine name={ad.requesterName} link={ad.requesterLink} />
        </figcaption>
      </StickerCard>
    </figure>
  );
}
