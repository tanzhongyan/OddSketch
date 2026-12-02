"use client";

import { useState } from "react";
import { ReplayCanvas } from "~/features/canvas-engine";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import { cn } from "~/shared/lib/utils";
import { slotSizeForRank } from "../lib/client-rules";
import type { PinnedDrawing } from "../types";
import { RequesterLine } from "./requester-line";

const sizeClasses = {
  "1x1": "",
  "2x1": "min-[700px]:col-span-2",
  "2x2": "min-[700px]:col-span-2 min-[700px]:row-span-2",
} as const;

export type BillboardSlotSize = keyof typeof sizeClasses;

export interface BillboardSlotProps {
  ad: PinnedDrawing;
  size?: BillboardSlotSize;
  className?: string;
}

/**
 * A pinned drawing. It replays while the pointer rests on it or keyboard focus is inside it;
 * the requester link and the Replay button are the focus targets. Size follows the rank.
 */
export function BillboardSlot({
  ad,
  size = slotSizeForRank(ad.rank),
  className,
}: BillboardSlotProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <figure
      aria-label={`Pinned drawing by ${ad.artistHandle}`}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
      className={cn("m-0 flex min-w-0 flex-col gap-2", sizeClasses[size], className)}
    >
      <ReplayCanvas strokes={ad.strokes} playing={hovered || focused} />
      <figcaption className="flex flex-wrap items-start gap-2">
        <LabelTag tilt={ad.rank % 2 === 0 ? "right" : "left"} className="text-base">
          <span className="font-bold">{ad.artistHandle}</span>
          <span className="text-muted-foreground"> the {ad.artistCharacter}</span>
        </LabelTag>
        <RequesterLine name={ad.requesterName} link={ad.requesterLink} />
      </figcaption>
    </figure>
  );
}
