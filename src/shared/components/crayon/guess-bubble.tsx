"use client";

import { cn } from "~/shared/lib/utils";
import { type Guess, guessText } from "./submit-state";
import { useAnnouncement } from "./use-announcement";

/** A screen reader hears a changed guess at most this often (milliseconds). */
const ANNOUNCE_INTERVAL_MS = 4000;

export interface GuessBubbleProps {
  guess: Guess | null;
  className?: string;
}

/**
 * The Ghost's live top guess in a speech bubble; empty and hidden while there is no guess.
 * The bubble itself is silent: a separate status region reads the guess when it first appears
 * and then at most once every few seconds, so a guess that changes each half second does not
 * flood a screen reader.
 */
export function GuessBubble({ guess, className }: GuessBubbleProps) {
  const text = guess === null ? null : `Ghost says: ${guessText(guess.label)}`;
  const announced = useAnnouncement(text, ANNOUNCE_INTERVAL_MS);
  return (
    <>
      <p
        hidden={guess === null}
        className={cn(
          "relative m-0 w-fit max-w-full min-w-0 rounded-[4px_16px_14px_16px] border-3 border-border bg-card px-3.5 pt-2 pb-[9px] font-pixel text-xl leading-[1.2] text-foreground shadow-[3px_3px_0_var(--color-shadow)]",
          "before:absolute before:-top-3 before:left-4 before:h-3 before:w-3.5 before:bg-border before:[clip-path:polygon(0_100%,30%_0,100%_100%)] before:content-['']",
          className,
        )}
      >
        {guess === null ? null : (
          <>
            Ghost says:{" "}
            <b className="font-semibold text-brand-purple-ink">{guessText(guess.label)}</b>
          </>
        )}
      </p>
      <span role="status" aria-live="polite" className="sr-only">
        {announced}
      </span>
    </>
  );
}
