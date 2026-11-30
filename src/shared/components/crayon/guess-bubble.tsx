import { cn } from "~/shared/lib/utils";
import { type Guess, guessText } from "./submit-state";

export interface GuessBubbleProps {
  guess: Guess | null;
  className?: string;
}

/** The Ghost's live top guess in a speech bubble; empty and hidden while there is no guess. */
export function GuessBubble({ guess, className }: GuessBubbleProps) {
  return (
    <p
      aria-live="polite"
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
  );
}
