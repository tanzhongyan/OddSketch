"use client";

import { DrawingCanvas, type DrawingController, ToolDock } from "~/features/canvas-engine";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { TimerBar } from "~/shared/components/crayon/timer-bar";
import { AD_ROUND_MS } from "../schemas/ad-bounties";
import type { SubmitAdResult } from "../types";
import { LinkRequiredNotice } from "./link-required-notice";
import { RequesterLine } from "./requester-line";

const moderationText: Record<SubmitAdResult["moderationState"], string> = {
  approved: "Your drawing is in the voting pool.",
  pending: "Your drawing is waiting for a quick look before it joins the voting pool.",
  rejected: "Your drawing was not accepted. You can draw another Request.",
};

export interface DrawAdFormProps {
  campaignId: string;
  description: string;
  requesterName: string;
  requesterLink?: string | null;
  controller: DrawingController;
  msLeft: number;
  started: boolean;
  onStart(): void;
  onSubmit(): void;
  isSubmitting: boolean;
  /** A server message to show above the buttons. */
  error: string | null;
  /** Set when a guest hit a linked-only action; shown through the link notice. */
  linkMessage?: string | null;
  onLink?: () => void;
  submitted: SubmitAdResult | null;
}

/** The 30-second drawing screen of a Request: description on top, then timer, canvas and tools. */
export function DrawAdForm({
  campaignId,
  description,
  requesterName,
  requesterLink,
  controller,
  msLeft,
  started,
  onStart,
  onSubmit,
  isSubmitting,
  error,
  linkMessage,
  onLink,
  submitted,
}: DrawAdFormProps) {
  const timeUp = started && msLeft <= 0;
  const canSubmit = started && controller.strokes.length > 0 && !isSubmitting;

  if (submitted) {
    return (
      <StickerCard role="status" className="max-w-lg gap-3 py-4">
        <h2 className="m-0 font-heading text-3xl">Submitted</h2>
        <p className="m-0">{moderationText[submitted.moderationState]}</p>
        <CrayonLink href={`/board/${campaignId}`}>Back to the Request</CrayonLink>
      </StickerCard>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <StickerCard variant="panel" className="gap-1 py-3">
        <h2 className="m-0 font-heading text-2xl text-pretty wrap-break-word">{description}</h2>
        <RequesterLine name={requesterName} link={requesterLink} />
      </StickerCard>

      <TimerBar
        secondsLeft={started ? Math.ceil(msLeft / 1000) : AD_ROUND_MS / 1000}
        totalSeconds={AD_ROUND_MS / 1000}
      />
      <p role="status" className="m-0 text-sm font-bold">
        {!started
          ? "You get 30 seconds once you press Start."
          : timeUp
            ? "Time is up. Send what you have."
            : `${Math.ceil(msLeft / 1000)} seconds left`}
      </p>

      <div className="flex flex-col gap-3 min-[700px]:flex-row">
        <DrawingCanvas controller={controller} className="min-w-0 flex-1" />
        <div className="min-[700px]:hidden">
          <ToolDock controller={controller} orientation="row" />
        </div>
        <div className="hidden min-[700px]:block">
          <ToolDock controller={controller} orientation="column" />
        </div>
      </div>

      {linkMessage ? <LinkRequiredNotice message={linkMessage} onLink={onLink} /> : null}
      {error ? (
        <p role="alert" className="m-0 font-bold text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        {started ? (
          <CrayonButton tone="draw" size="lg" onClick={onSubmit} disabled={!canSubmit}>
            {isSubmitting ? "Sending..." : "Send it"}
          </CrayonButton>
        ) : (
          <CrayonButton tone="draw" size="lg" onClick={onStart}>
            Start
          </CrayonButton>
        )}
        {started && controller.strokes.length === 0 && !isSubmitting ? (
          <p className="m-0 self-center text-sm text-muted-foreground">
            Draw something to send it.
          </p>
        ) : null}
      </div>
    </div>
  );
}
