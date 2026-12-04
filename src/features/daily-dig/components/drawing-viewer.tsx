"use client";

import { XIcon } from "lucide-react";
import type { RefObject } from "react";
import { type Drawing, StaticCanvas } from "~/features/canvas-engine";
import { FramedDrawing } from "~/features/cosmetics";
import { guessText } from "~/shared/components/crayon/submit-state";
import { Button } from "~/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "~/shared/components/ui/dialog";
import type { Tier } from "../run/model";
import { TierBadge } from "./tier-badge";

export interface ViewerRound {
  round: number;
  /** The depth reached after this round, in metres. */
  depthMetres: number;
  drawing: Drawing | null;
  frame: string | null;
  pen: string | null;
  label: string | null;
  tier: Tier | null;
  best: boolean;
}

export interface DrawingViewerProps {
  rounds: ViewerRound[];
  /** The round to show, or null for a closed viewer. */
  index: number | null;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  /** Where focus goes after the viewer closes. */
  finalFocus?: RefObject<HTMLElement | null>;
}

/** The index one step away, held inside the rounds: the first and last rounds stop the walk. */
export function stepIndex(index: number, delta: number, length: number): number {
  return Math.min(length - 1, Math.max(0, index + delta));
}

/** A full-size view of one Daily Dig round, with steps to the other rounds. */
export function DrawingViewer({
  rounds,
  index,
  onIndexChange,
  onClose,
  finalFocus,
}: DrawingViewerProps) {
  const round = index === null ? undefined : rounds[index];
  return (
    <Dialog
      open={round !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {round !== undefined && index !== null ? (
        <DialogContent
          showCloseButton={false}
          finalFocus={finalFocus}
          className="max-w-[min(30rem,calc(100%-2rem))] gap-3 bg-card p-4 text-foreground motion-reduce:animate-none! sm:max-w-[min(30rem,calc(100%-2rem))]"
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") step(-1);
            if (event.key === "ArrowRight") step(1);
          }}
        >
          <ViewerBody round={round} index={index} total={rounds.length} onStep={step} />
          <Button
            variant="ghost"
            aria-label="Close"
            className="absolute top-1 right-1 size-11"
            onClick={onClose}
          >
            <XIcon aria-hidden="true" />
          </Button>
        </DialogContent>
      ) : null}
    </Dialog>
  );

  function step(delta: number) {
    if (index === null) return;
    const next = stepIndex(index, delta, rounds.length);
    if (next !== index) onIndexChange(next);
  }
}

/**
 * The viewer's contents. Exported so it renders without the Dialog portal, which server-renders
 * nothing; the keyboard, focus and close behaviour are checked in the browser.
 */
export function ViewerBody({
  round,
  index,
  total,
  onStep,
}: {
  round: ViewerRound;
  index: number;
  total: number;
  onStep: (delta: number) => void;
}) {
  const found = round.tier !== null && round.drawing !== null;
  return (
    <>
      <DialogTitle className="pr-12 font-heading text-2xl leading-tight">
        {`Round ${round.round} of ${total}`}
      </DialogTitle>
      <DialogDescription className="text-base text-foreground">
        {`Dug to ${round.depthMetres} m`}
      </DialogDescription>
      <div className="aspect-[4/3] w-full">
        {found && round.drawing ? (
          <FramedDrawing frame={round.frame} className="h-full">
            <StaticCanvas strokes={round.drawing} fill pen={round.pen ?? "plain-crayon"} />
          </FramedDrawing>
        ) : (
          <span
            aria-hidden="true"
            className="flex size-full items-center justify-center rounded-[6px_10px_6px_12px] border-3 border-border bg-muted font-heading text-xl text-muted-foreground"
          >
            ✕
          </span>
        )}
      </div>
      {!found ? <p className="m-0 text-base">Nothing dug up</p> : null}
      {found && round.label !== null ? (
        <p className="m-0 text-base">{`The game guessed ${guessText(round.label)}`}</p>
      ) : null}
      {found && round.tier !== null ? <TierBadge tier={round.tier} /> : null}
      {round.best ? <p className="m-0 font-heading text-lg">👑 Best find</p> : null}
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="outline"
          size="icon-lg"
          className="size-11 text-xl"
          aria-label="Previous round"
          disabled={index === 0}
          onClick={() => onStep(-1)}
        >
          ‹
        </Button>
        <span className="tabular-nums">{`${index + 1} / ${total}`}</span>
        <Button
          variant="outline"
          size="icon-lg"
          className="size-11 text-xl"
          aria-label="Next round"
          disabled={index === total - 1}
          onClick={() => onStep(1)}
        >
          ›
        </Button>
      </div>
    </>
  );
}
