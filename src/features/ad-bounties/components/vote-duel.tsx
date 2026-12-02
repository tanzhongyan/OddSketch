"use client";

import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import type { Duel } from "../types";
import { DuelCard } from "./duel-card";

export interface VoteDuelProps {
  duel: Duel;
  voted: number;
  isCasting: boolean;
  /** Where "done" sends the player back to. */
  backHref: string;
  onPick(winnerId: string): void;
  onSkip(): void;
  onReport(adId: string): void;
}

/** Two anonymous drawings side by side (stacked on a phone). Pick one, skip or report. */
export function VoteDuel({
  duel,
  voted,
  isCasting,
  backHref,
  onPick,
  onSkip,
  onReport,
}: VoteDuelProps) {
  if (duel.done) {
    return (
      <StickerCard role="status" className="max-w-md gap-2 py-4">
        <h2 className="m-0 font-heading text-3xl">That was every pair</h2>
        <p className="m-0">
          {voted === 1 ? "You voted 1 time." : `You voted ${voted} times.`} Thanks for judging.
        </p>
        <CrayonLink href={backHref}>Back to the Request</CrayonLink>
      </StickerCard>
    );
  }
  return (
    <StickerCard className="gap-3 px-5 py-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="m-0 font-heading text-3xl">Pick the better drawing</h2>
        <p role="status" className="m-0 font-bold">
          {voted} voted
        </p>
      </div>
      <p className="m-0 text-sm text-muted-foreground">
        Tap one. Your votes decide what goes up on the board.
      </p>
      <p className="m-0 text-xl text-pretty wrap-break-word">
        {duel.description}
        {duel.requesterName ? (
          <span className="block text-sm text-muted-foreground">
            Requested by {duel.requesterName}
          </span>
        ) : null}
      </p>
      <div className="flex flex-col items-center gap-4 min-[640px]:flex-row min-[640px]:items-stretch">
        <DuelCard
          ad={duel.left}
          label="Left"
          disabled={isCasting}
          onPick={() => onPick(duel.left.adId)}
          onReport={() => onReport(duel.left.adId)}
        />
        <span aria-hidden="true" className="self-center font-heading text-2xl">
          or
        </span>
        <DuelCard
          ad={duel.right}
          label="Right"
          disabled={isCasting}
          onPick={() => onPick(duel.right.adId)}
          onReport={() => onReport(duel.right.adId)}
        />
      </div>
      <Button
        type="button"
        variant="outline"
        onClick={onSkip}
        disabled={isCasting}
        className="h-auto min-h-11 w-fit px-4 text-base"
      >
        Skip this pair
      </Button>
    </StickerCard>
  );
}
