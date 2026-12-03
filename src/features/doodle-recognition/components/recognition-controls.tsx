"use client";

import { GuessBubble } from "~/shared/components/crayon/guess-bubble";
import { SubmitButton } from "~/shared/components/crayon/submit-button";
import type { Guess } from "~/shared/components/crayon/submit-state";
import { cn } from "~/shared/lib/utils";
import type { RecognizerStatus } from "../types";

export interface RecognitionControlsProps {
  guess: Guess | null;
  canvasEmpty: boolean;
  status: RecognizerStatus;
  verb: "Bury it" | "Pass it";
  offPrompt?: boolean;
  /** Keep the guess bubble's space while empty, so the controls row never changes height. */
  reserveGuess?: boolean;
  onSubmit: (guess: Guess) => void;
  className?: string;
}

const statusText: Partial<Record<RecognizerStatus, string>> = {
  loading: "Waking the Ghost…",
  error: "The Ghost could not wake up. Reload to try again.",
};

/** The Ghost's live guess and the always-available submit button, from plain props. */
export function RecognitionControls({
  guess,
  canvasEmpty,
  status,
  verb,
  offPrompt,
  reserveGuess,
  onSubmit,
  className,
}: RecognitionControlsProps) {
  const notice = statusText[status];
  return (
    <div
      className={cn("flex flex-wrap items-center justify-center gap-x-3.5 gap-y-2.5", className)}
    >
      {notice ? (
        <p role="status" className="m-0 font-pixel text-xl text-muted-foreground">
          {notice}
        </p>
      ) : (
        <GuessBubble guess={canvasEmpty ? null : guess} reserve={reserveGuess} />
      )}
      <SubmitButton
        guess={canvasEmpty ? null : guess}
        canvasEmpty={canvasEmpty}
        verb={verb}
        offPrompt={offPrompt}
        onSubmit={onSubmit}
      />
    </div>
  );
}
