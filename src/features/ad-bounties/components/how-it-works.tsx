"use client";

import { ChevronDown, ChevronUp, Info } from "lucide-react";
import { useId, useState } from "react";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";
import { BOARD_COPY } from "../copy";

export interface HowItWorksProps {
  steps: readonly string[];
  /** Override the initial state (Storybook inspects the open state). */
  defaultOpen?: boolean;
  className?: string;
}

/** The collapsed "How it works" disclosure under a Board screen's headline: up to 4 numbered steps. */
export function HowItWorks({ steps, defaultOpen = false, className }: HowItWorksProps) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();

  return (
    <StickerCard variant="dashed" className={cn("w-full max-w-xl gap-0 p-0", className)}>
      <Button
        type="button"
        variant="ghost"
        aria-expanded={open}
        aria-controls={open ? bodyId : undefined}
        onClick={() => setOpen((current) => !current)}
        className="flex h-auto min-h-12 w-full items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-left text-base font-bold text-foreground hover:bg-card/60"
      >
        <span className="inline-flex items-center gap-2">
          <Info aria-hidden="true" className="size-5 shrink-0 text-brand-purple-ink" />
          <span>{BOARD_COPY.howItWorks}</span>
        </span>
        {open ? (
          <ChevronUp aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        )}
      </Button>

      {open ? (
        <div id={bodyId} className="border-t-2 border-dashed border-border px-4 py-3">
          <ol className="m-0 flex list-decimal flex-col gap-1.5 pl-5 text-base leading-relaxed text-foreground">
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      ) : null}
    </StickerCard>
  );
}
