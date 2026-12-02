"use client";

import type { Tier } from "@repo/shared/contract";
import { Ruler, X } from "lucide-react";
import { focusOutline } from "~/shared/components/crayon/focus";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";
import type { HintRow } from "../effects";

const TIER_DOT: Record<Tier, string> = {
  1: "bg-tier-1",
  2: "bg-tier-2",
  3: "bg-tier-3",
  4: "bg-tier-4",
  5: "bg-tier-5",
  6: "bg-tier-6",
};

export interface DepthHintListProps {
  /** Rows from `hintRows()`, ordered deepest first with tombstones marked `used`. */
  rows: readonly HintRow[];
  onClose: () => void;
  className?: string;
}

/** Depth_Hint effect panel: every class in the current theme with its tier name and metres. */
export function DepthHintList({ rows, onClose, className }: DepthHintListProps) {
  return (
    <StickerCard
      role="region"
      aria-label="Depth hint"
      className={cn("gap-2.5 p-3 min-[700px]:max-w-xs min-[700px]:p-3.5", className)}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 flex min-w-0 items-center gap-2 font-heading text-2xl leading-tight">
          <Ruler aria-hidden="true" className="size-5 shrink-0 text-brand-purple-ink" />
          <span>Depth hint</span>
        </h2>
        <Button
          variant="ghost"
          type="button"
          aria-label="Close depth hint"
          onClick={onClose}
          className={cn(
            "min-h-11 min-w-11 shrink-0 rounded-md border-2 border-border p-0 text-card-foreground",
            focusOutline,
          )}
        >
          <X aria-hidden="true" className="size-5" />
        </Button>
      </div>
      <ul
        aria-label="Theme answers by depth"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable hint list must be keyboard accessible
        tabIndex={0}
        className={cn(
          "m-0 flex max-h-72 list-none flex-col gap-1.5 overflow-y-auto p-0.5",
          focusOutline,
        )}
      >
        {rows.map((row) => (
          <li
            key={row.label}
            className={cn(
              "flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-lg border-2 border-border bg-secondary px-2.5 py-2 text-base min-[700px]:text-sm",
              row.used && "border-dashed bg-card",
            )}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className={cn(
                  "size-3 shrink-0 rounded-full border border-border",
                  TIER_DOT[row.tier],
                )}
              />
              <span className={cn("font-bold break-words", row.used && "line-through")}>
                {row.label}
              </span>
              {row.used ? (
                <span className="shrink-0 rounded-full border border-border bg-card px-2 py-0.5 text-xs font-bold text-card-foreground">
                  Used
                </span>
              ) : null}
            </span>
            <span className="ml-auto flex shrink-0 items-center gap-1.5 text-right">
              <span className="text-xs font-bold text-muted-foreground">{row.tierName}</span>
              <span className="font-pixel text-base">{row.metres} m</span>
            </span>
          </li>
        ))}
      </ul>
    </StickerCard>
  );
}
