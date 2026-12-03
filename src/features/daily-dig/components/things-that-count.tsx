"use client";

import { Check, ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";
import { thingsThatCount } from "../hints";

export interface ThingsThatCountProps {
  classes: readonly string[];
  guessLabel: string | null;
  /** Labels already used up: still listed, crossed out. */
  used?: readonly string[];
  /** Behind one toggle, for phones. */
  collapsible: boolean;
  className?: string;
}

function HintList({
  classes,
  guessLabel,
  used,
  id,
}: Omit<ThingsThatCountProps, "collapsible" | "className"> & { id?: string }) {
  return (
    <ul
      id={id}
      className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-1 p-0 text-sm min-[700px]:grid-cols-4 min-[1180px]:grid-cols-2"
    >
      {thingsThatCount(classes, guessLabel, used).map((row) => (
        <li
          key={row.label}
          aria-current={row.current ? "true" : undefined}
          className={cn(
            "flex min-h-7 items-center gap-1.5 rounded-md px-1.5",
            row.current && "bg-mode-daily font-bold text-mode-daily-ink",
            row.used && "line-through opacity-50",
          )}
        >
          <Check
            aria-hidden="true"
            strokeWidth={3}
            className={cn("size-4 flex-none", row.current ? "opacity-100" : "opacity-0")}
          />
          <span className="min-w-0">{row.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** Every class of the round that scores, as plain words, with the live guess ticked. */
export function ThingsThatCount({
  classes,
  guessLabel,
  used,
  collapsible,
  className,
}: ThingsThatCountProps) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const title = "Things that count";

  if (collapsible) {
    return (
      <div className={cn("flex flex-col gap-2", className)}>
        <Button
          variant="outline"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          onClick={() => setOpen((v) => !v)}
          className="h-11 self-start rounded-[12px_16px_10px_14px] border-3 border-border bg-card px-3 font-heading text-lg shadow-[2px_3px_0_var(--color-shadow)]"
        >
          {title} ({classes.length})
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-5 transition-transform motion-reduce:transition-none",
              open && "rotate-180",
            )}
          />
        </Button>
        {open ? (
          <StickerCard className="gap-0 px-3 py-2.5">
            <HintList id={listId} classes={classes} guessLabel={guessLabel} used={used} />
          </StickerCard>
        ) : null}
      </div>
    );
  }

  return (
    <StickerCard
      role="region"
      aria-label={title}
      className={cn("shrink-0 gap-1.5 px-4 py-3", className)}
    >
      <h3 className="m-0 font-heading text-2xl leading-tight">{title}</h3>
      <HintList classes={classes} guessLabel={guessLabel} used={used} />
    </StickerCard>
  );
}
