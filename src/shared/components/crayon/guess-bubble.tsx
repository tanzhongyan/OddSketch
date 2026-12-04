"use client";

import { cn } from "~/shared/lib/utils";
import { type Guess, guessText } from "./submit-state";
import { useAnnouncement } from "./use-announcement";

/** A screen reader hears a changed guess at most this often (milliseconds). */
const ANNOUNCE_INTERVAL_MS = 4000;

export interface GuessBubbleProps {
  guess: Guess | null;
  className?: string;
  /** Keep the empty bubble's space (invisible, not removed) so a new guess never moves the layout. */
  reserve?: boolean;
}

/** A confidence from 0 to 1 as a whole percentage, "62%". */
function percent(confidence: number): string {
  const value = Number.isFinite(confidence) ? Math.min(1, Math.max(0, confidence)) : 0;
  return `${Math.round(value * 100)}%`;
}

/**
 * The Ghost's live top guess and its confidence in a speech bubble; hidden while there is no
 * guess. Every guess looks the same, however unsure the Ghost is. The bubble itself is
 * silent: a separate status region reads the label when it first appears and then at most
 * once every few seconds, so a guess that changes each half second does not flood a screen
 * reader.
 */
export function GuessBubble({ guess, className, reserve = false }: GuessBubbleProps) {
  const text = guess === null ? null : `Ghost says: ${guessText(guess.label)}`;
  const announced = useAnnouncement(text, ANNOUNCE_INTERVAL_MS);
  const empty = guess === null;
  return (
    <>
      <p
        hidden={empty && !reserve}
        aria-hidden={empty && reserve ? true : undefined}
        className={cn(
          "relative m-0 w-fit max-w-full min-w-0 rounded-[4px_16px_14px_16px] border-3 border-border bg-card px-3.5 pt-2 pb-[9px] font-pixel text-xl leading-[1.2] text-foreground shadow-[3px_3px_0_var(--color-shadow)]",
          "before:absolute before:-top-3 before:left-4 before:h-3 before:w-3.5 before:bg-border before:[clip-path:polygon(0_100%,30%_0,100%_100%)] before:content-['']",
          empty && reserve && "invisible min-w-[17rem]",
          className,
        )}
      >
        {empty ? (
          reserve ? (
            "Ghost says: ..."
          ) : null
        ) : (
          <>
            Ghost says:{" "}
            <b className="font-semibold text-brand-purple-ink">{guessText(guess.label)}</b>{" "}
            <span className="text-base text-muted-foreground">{percent(guess.confidence)}</span>
          </>
        )}
      </p>
      <span role="status" aria-live="polite" className="sr-only">
        {announced}
      </span>
    </>
  );
}
