"use client";

import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import type { Duel } from "../types";
import { DuelCard } from "./duel-card";
import { HowVotingWorks } from "./how-voting-works";
import { ReferencePicture } from "./reference-picture";

export interface VoteDuelProps {
  duel: Duel;
  voted: number;
  isCasting: boolean;
  /** Where "done" sends the player back to. */
  backHref: string;
  /** Optional story override for the "How voting works" disclosure. */
  noteDefaultOpen?: boolean;
  onPick(winnerId: string): void;
  onSkip(): void;
  onReport(adId: string): void;
}

/**
 * Blind 1v1 voting screen: reference picture and description beside the duel from 1024 px and
 * above it below that; two drawings side by side from 640 px and stacked below that; collapsible
 * "How voting works" note open on the first visit. Never exposes artist, rating or vote counts.
 */
export function VoteDuel({
  duel,
  voted,
  isCasting,
  backHref,
  noteDefaultOpen,
  onPick,
  onSkip,
  onReport,
}: VoteDuelProps) {
  if (duel.done) {
    return (
      <div className="flex max-w-2xl flex-col gap-4">
        <StickerCard role="status" className="gap-3 p-5">
          <h2 className="m-0 font-heading text-3xl">That was every pair</h2>
          <p className="m-0 text-base">
            {voted === 1 ? "You judged 1 duel." : `You judged ${voted} duels.`} Thanks for helping
            pick the winners.
          </p>
          <CrayonLink look="button" tone="secondary" href={backHref} className="w-fit">
            Back to the Request
          </CrayonLink>
        </StickerCard>
        <HowVotingWorks defaultOpen={noteDefaultOpen} />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 min-[1024px]:grid-cols-[320px_minmax(0,1fr)] min-[1024px]:items-start">
      {/* Reference picture & description: left column (320 px) from 1024 px, above below that */}
      <aside className="min-w-0 min-[1024px]:sticky min-[1024px]:top-4">
        <StickerCard className="flex flex-col gap-3 p-4">
          <div className="w-full min-[640px]:max-w-[360px] min-[1024px]:max-w-none">
            <ReferencePicture image={duel.referenceImage} size="large" />
          </div>
          <div className="min-w-0">
            <p className="m-0 text-lg leading-snug font-bold text-pretty wrap-break-word text-foreground">
              {duel.description}
            </p>
            {duel.requesterName ? (
              <p className="m-0 mt-1 text-sm text-muted-foreground">
                Requested by <span className="font-bold text-foreground">{duel.requesterName}</span>
              </p>
            ) : null}
          </div>
        </StickerCard>
      </aside>

      {/* Blind 1v1 duel & "How voting works" note */}
      <div className="flex min-w-0 flex-col gap-4">
        <StickerCard className="flex flex-col gap-4 p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <div>
              <h2 className="m-0 font-heading text-3xl leading-tight">Pick the better drawing</h2>
              <p className="m-0 mt-0.5 text-sm text-muted-foreground">
                Tap one. Your votes decide what goes up on the wall.
              </p>
            </div>
            <p
              role="status"
              className="m-0 rounded-[10px_4px_10px_4px] border-2 border-border bg-secondary px-3 py-1 font-pixel text-lg font-bold text-foreground"
            >
              {voted} judged
            </p>
          </div>

          <div className="flex flex-col items-stretch gap-4 min-[640px]:flex-row min-[640px]:items-stretch">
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

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={onSkip}
              disabled={isCasting}
              className="h-auto min-h-11 w-fit px-4 text-base font-bold"
            >
              Skip this pair
            </Button>
          </div>
        </StickerCard>

        <HowVotingWorks defaultOpen={noteDefaultOpen} />
      </div>
    </div>
  );
}
