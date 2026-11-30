import { cn } from "~/shared/lib/utils";
import { CrayonButton } from "./crayon-button";
import { type Guess, guessText, submitState } from "./submit-state";

const verbTone = { "Bury it": "daily", "Pass it": "multiplayer" } as const;

export interface SubmitButtonProps {
  guess: Guess | null;
  canvasEmpty: boolean;
  verb: keyof typeof verbTone;
  offPrompt?: boolean;
  onSubmit: (guess: Guess) => void;
  className?: string;
}

/** Submits the guess on show, any time while drawing; disabled until the Ghost is sure enough. */
export function SubmitButton({
  guess,
  canvasEmpty,
  verb,
  offPrompt = false,
  onSubmit,
  className,
}: SubmitButtonProps) {
  const state = submitState({ canvasEmpty, guess });
  if (state.kind !== "ready") {
    return (
      <CrayonButton
        disabled
        size="lg"
        tone={verbTone[verb]}
        className={cn("max-w-full", className)}
      >
        {state.kind === "empty" ? "Draw something" : "Keep drawing"}
      </CrayonButton>
    );
  }
  return (
    <CrayonButton
      size="lg"
      tone={verbTone[verb]}
      onClick={() => onSubmit(state.guess)}
      className={cn(
        "max-w-full min-w-0 flex-wrap gap-x-2 gap-y-0.5 py-1.5 whitespace-normal",
        className,
      )}
    >
      <span className="min-w-0 text-balance wrap-break-word">
        {verb}: {guessText(state.guess.label)}
      </span>
      {offPrompt ? (
        <span className="shrink-0 rounded-[6px_10px_6px_10px] border-2 border-dashed border-current px-1.5 font-sans text-sm leading-normal font-bold">
          off prompt
        </span>
      ) : null}
    </CrayonButton>
  );
}
