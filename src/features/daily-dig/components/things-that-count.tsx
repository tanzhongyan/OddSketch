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
  /** Whether the toggle starts open. */
  defaultOpen?: boolean;
  className?: string;
}

function HintList({
  classes,
  guessLabel,
  used,
  id,
  chips = false,
}: Omit<ThingsThatCountProps, "collapsible" | "className"> & { id?: string; chips?: boolean }) {
  return (
    <ul
      id={id}
      className={cn(
        "m-0 list-none p-0 text-sm",
        chips
          ? "flex flex-wrap gap-1"
          : "grid grid-cols-2 gap-x-3 gap-y-1 min-[700px]:grid-cols-4 min-[1180px]:grid-cols-2",
      )}
    >
      {thingsThatCount(classes, guessLabel, used).map((row) => (
        <li
          key={row.label}
          aria-current={row.current ? "true" : undefined}
          className={cn(
            "flex items-center",
            chips
              ? "min-h-6 rounded-[6px_10px_6px_10px] border-2 border-border bg-card px-2 leading-tight"
              : "min-h-7 gap-1.5 rounded-md px-1.5",
            row.current &&
              (chips
                ? "bg-mode-daily text-mode-daily-ink underline decoration-2 underline-offset-2"
                : "bg-mode-daily font-bold text-mode-daily-ink"),
            row.used && "line-through opacity-50",
          )}
        >
          {chips ? null : (
            <Check
              aria-hidden="true"
              strokeWidth={3}
              className={cn("size-4 flex-none", row.current ? "opacity-100" : "opacity-0")}
            />
          )}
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
  defaultOpen = false,
  className,
}: ThingsThatCountProps) {
  const [open, setOpen] = useState(defaultOpen);
  const listId = useId();
  const title = "Things that count";

  if (collapsible) {
    return (
      <div className={cn("flex flex-col gap-1.5", className)}>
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
          <HintList id={listId} classes={classes} guessLabel={guessLabel} used={used} chips />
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
