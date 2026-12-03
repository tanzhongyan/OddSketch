"use client";

import { useState } from "react";
import { DrawingCanvas, type DrawingController, ToolDock } from "~/features/canvas-engine";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { TimerBar } from "~/shared/components/crayon/timer-bar";
import { Button } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";
import { useOwnedPens } from "../hooks/use-owned-pens";
import { AD_ROUND_MS } from "../schemas/ad-bounties";
import type { ReferenceImage, SubmitAdResult } from "../types";
import { LinkPrompt } from "./link-required-notice";
import { ReferencePicture } from "./reference-picture";
import { RequesterLine } from "./requester-line";

const moderationText: Record<SubmitAdResult["moderationState"], string> = {
  approved: "Your drawing is in the voting pool.",
  pending: "Your drawing is waiting for a quick look before it joins the voting pool.",
  rejected: "Your drawing was not accepted. You can draw another Request.",
};

export interface DrawAdFormProps {
  campaignId: string;
  description: string;
  referenceImage: ReferenceImage | null;
  requesterName: string | null;
  requesterLink?: string | null;
  controller: DrawingController;
  msLeft: number;
  started: boolean;
  onStart(): void;
  onSubmit(): void;
  isSubmitting: boolean;
  /** A server message to show above the buttons. */
  error: string | null;
  /** True when a guest tried to send; shows the sign-in body. */
  linkNeeded?: boolean;
  submitted: SubmitAdResult | null;
}

/**
 * The 30-second drawing screen of a Request. Shows the reference picture large beside the canvas
 * from 1024 px and above it below that; on phones (< 640 px) it collapses to a 64 px thumbnail
 * with a "Show picture" toggle once Start is pressed, keeping the timer and canvas in view.
 */
export function DrawAdForm({
  campaignId,
  description,
  referenceImage,
  requesterName,
  requesterLink,
  controller,
  msLeft,
  started,
  onStart,
  onSubmit,
  isSubmitting,
  error,
  linkNeeded = false,
  submitted,
}: DrawAdFormProps) {
  const owned = useOwnedPens();
  const [pictureOpen, setPictureOpen] = useState(false);
  const timeUp = started && msLeft <= 0;
  const canSubmit = started && controller.strokes.length > 0 && !isSubmitting;

  if (submitted) {
    return (
      <StickerCard role="status" className="max-w-lg gap-3 py-5">
        <h2 className="m-0 font-heading text-3xl">Submitted</h2>
        <p className="m-0">{moderationText[submitted.moderationState]}</p>
        <CrayonLink href={`/board/${campaignId}`}>Back to the Request</CrayonLink>
      </StickerCard>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 min-[1024px]:grid-cols-[minmax(360px,420px)_minmax(0,1fr)] min-[1024px]:items-start">
      {/* Reference picture & prompt column: sticky left at >=1024px, above canvas below that. */}
      <aside className="flex min-w-0 flex-col gap-3 min-[1024px]:sticky min-[1024px]:top-4">
        <StickerCard className="flex flex-col gap-3 p-4">
          {/* Desktop / tablet (always large) AND phone before Start */}
          <div
            className={cn(
              "w-full min-[640px]:max-w-[427px] min-[1024px]:max-w-none",
              started && "hidden min-[640px]:block",
            )}
          >
            <ReferencePicture
              image={referenceImage}
              size="large"
              className="min-[640px]:max-h-[320px] min-[1024px]:max-h-none"
            />
          </div>

          {/* Phone after Start: compact 64 px thumbnail + "Show picture" toggle */}
          {started ? (
            <div className="flex items-center gap-3 min-[640px]:hidden">
              <ReferencePicture image={referenceImage} size="thumb" />
              <div className="min-w-0 flex-1">
                <p className="m-0 line-clamp-2 text-sm font-bold text-pretty text-foreground">
                  {description}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                aria-expanded={pictureOpen}
                aria-controls={pictureOpen ? "draw-reference-expanded" : undefined}
                onClick={() => setPictureOpen((open) => !open)}
                className="h-auto min-h-11 shrink-0 px-3 text-sm font-bold"
              >
                {pictureOpen ? "Hide picture" : "Show picture"}
              </Button>
            </div>
          ) : null}

          <div className={cn("min-w-0", started && "hidden min-[640px]:block")}>
            <h2 className="m-0 font-heading text-2xl leading-tight text-pretty wrap-break-word">
              {description}
            </h2>
            <RequesterLine name={requesterName} link={requesterLink} className="mt-1" />
          </div>
        </StickerCard>
      </aside>

      {/* Canvas, timer, tools and submit column */}
      <div className="flex min-w-0 flex-col gap-3.5">
        <StickerCard className="flex-row flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
          <p role="status" className="m-0 text-sm font-bold text-foreground">
            {!started
              ? "You get 30 seconds once you press Start."
              : timeUp
                ? "Time is up. Send what you have."
                : `${Math.ceil(msLeft / 1000)} seconds left`}
          </p>
          <TimerBar
            secondsLeft={started ? Math.ceil(msLeft / 1000) : AD_ROUND_MS / 1000}
            totalSeconds={AD_ROUND_MS / 1000}
            variant="clock"
          />
        </StickerCard>

        {/* Phone expanded reference panel opens below the timer so it never covers the timer */}
        {started && pictureOpen ? (
          <div id="draw-reference-expanded" className="min-[640px]:hidden">
            <StickerCard className="gap-2 p-3">
              <ReferencePicture image={referenceImage} size="large" />
              <p className="m-0 text-sm font-bold text-pretty wrap-break-word text-foreground">
                {description}
              </p>
              <RequesterLine name={requesterName} link={requesterLink} />
            </StickerCard>
          </div>
        ) : null}

        <DrawingCanvas
          controller={controller}
          className="min-w-0 min-[1180px]:aspect-auto min-[1180px]:h-[calc(100dvh-420px)] min-[1180px]:min-h-[340px]"
        />

        <ToolDock
          controller={controller}
          pens={owned.pens}
          selectedPen={owned.selectedPen}
          onPickPen={owned.pickPen}
        />

        {linkNeeded ? <LinkPrompt note="Sending a drawing needs a linked account." /> : null}
        {error ? (
          <p role="alert" className="m-0 font-bold text-destructive">
            {error}
          </p>
        ) : null}

        <StickerCard className="flex-row flex-wrap items-center justify-center gap-x-3 gap-y-2 py-3">
          {started ? (
            <CrayonButton tone="draw" size="lg" onClick={onSubmit} disabled={!canSubmit}>
              {isSubmitting ? "Sending..." : "Send it"}
            </CrayonButton>
          ) : (
            <CrayonButton tone="draw" size="lg" onClick={onStart}>
              Start
            </CrayonButton>
          )}
          <p className="m-0 text-sm text-muted-foreground">
            {started && controller.strokes.length === 0 && !isSubmitting
              ? "Draw something to send it."
              : "We check drawings for safe content before they go up."}
          </p>
        </StickerCard>
      </div>
    </div>
  );
}
