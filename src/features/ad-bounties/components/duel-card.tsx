"use client";

import { StaticCanvas } from "~/features/canvas-engine";
import { FramedDrawing } from "~/features/cosmetics";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import type { DuelAd } from "../types";

export interface DuelCardProps {
  ad: DuelAd;
  /** "Left" or "Right": the accessible name of the pick button. */
  label: string;
  disabled: boolean;
  onPick(): void;
  onReport(): void;
}

/** One side of a blind duel: the drawing, a pick button and a report button. No names or counts. */
export function DuelCard({ ad, label, disabled, onPick, onReport }: DuelCardProps) {
  return (
    <StickerCard className="flex min-w-0 flex-1 flex-col gap-3 p-3.5">
      <FramedDrawing frame={ad.frame ?? null}>
        <StaticCanvas strokes={ad.strokes} fill />
      </FramedDrawing>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CrayonButton
          tone="draw"
          onClick={onPick}
          disabled={disabled}
          aria-label={`This one, the ${label.toLowerCase()} drawing`}
        >
          This one
        </CrayonButton>
        <Button
          type="button"
          variant="ghost"
          onClick={onReport}
          disabled={disabled}
          className="h-auto min-h-11 px-3 text-base text-muted-foreground hover:text-foreground"
          aria-label={`Report the ${label.toLowerCase()} drawing`}
        >
          Report
        </Button>
      </div>
    </StickerCard>
  );
}
