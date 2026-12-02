"use client";

import { POWER_UP_DEFS, type PowerUpId } from "@repo/shared/contract";
import { Eye, Lightbulb, Timer } from "lucide-react";

import Link from "next/link";
import { useMemo } from "react";
import { StaticCanvas } from "~/features/canvas-engine";
import { RatingAsk } from "~/features/feedback";
import { AdSlot } from "~/shared/components/ad-slot";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { guessText } from "~/shared/components/crayon/submit-state";
import { Button, buttonVariants } from "~/shared/components/ui/button";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { usePrefersReducedMotion } from "~/shared/hooks/use-reduced-motion";
import { cn } from "~/shared/lib/utils";
import { layerById } from "../layers";
import type { LoadStatus, RunSummary } from "../run/model";
import { bestRound, cumulativeDepths, tierToken } from "../run/view";
import {
  RM_FADE_MS,
  SHAFT_EXTRA_METRES,
  SUMMARY,
  SUMMARY_CARD_PX,
  SUMMARY_CARD_TILT_DEG,
  SUMMARY_TOTAL_MS,
} from "./motion";
import { NextDigCountdown } from "./next-dig-countdown";
import { Shaft, type ShaftMarker } from "./shaft";
import { ShareButton } from "./share-button";
import { tierDot } from "./tier-badge";
import { useTimedProgress } from "./use-timed-progress";

export interface DailySummaryProps {
  summary: RunSummary | undefined;
  status: LoadStatus;
  nextPromptAt: Date;
  onRetry: () => void;
  onPractise: () => void;
  drawHref: string;
  accountName?: string;
  /** An unranked practice run: no share, no points. */
  practice?: boolean;
  /** Forces the reduced-motion version; by default the visitor's setting decides. */
  reduceMotion?: boolean;
  /** `/sponsor` while sponsor_page is on, else null. */
  supportHref?: string | null;
  className?: string;
}

const VIEWPORT_PX = 480;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

const POWER_UP_ICON = { peek: Eye, hint: Lightbulb, extra_time: Timer } as const;

/** Marks a run that used a power-up, wherever its total or rank shows. */
function HelpTag() {
  return (
    <LabelTag tilt="left" className="self-start px-2 py-0.5 text-sm">
      Dug with help
    </LabelTag>
  );
}

/** The icon of the power-up a round used, named for screen readers. */
function PowerUpMark({ id }: { id: PowerUpId }) {
  const Icon = POWER_UP_ICON[id];
  return (
    <span
      role="img"
      aria-label={POWER_UP_DEFS[id].name}
      className="flex size-6 items-center justify-center rounded-full border-2 border-border bg-card text-foreground"
    >
      <Icon aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
    </span>
  );
}

/** The end-of-day screen: shaft with the seven drawings, total, layer, streak, share and practice. */
export function DailySummary(props: DailySummaryProps) {
  const { summary, status, onRetry, className } = props;
  if (status === "pending") {
    return (
      <div role="status" aria-label="Loading your dig" className={cn("flex gap-4", className)}>
        <Skeleton className="h-96 w-48" />
        <div className="flex flex-1 flex-col gap-3">
          <Skeleton className="h-14 w-40" />
          <Skeleton className="h-8 w-56" />
        </div>
      </div>
    );
  }
  if (status === "error" || !summary) {
    return (
      <StickerCard role="alert" className={cn("max-w-md gap-3 py-4", className)}>
        <p className="m-0">Could not load your dig. Try again.</p>
        <Button type="button" variant="outline" className="min-h-11 self-start" onClick={onRetry}>
          Try again
        </Button>
      </StickerCard>
    );
  }
  return <SummaryBody {...props} summary={summary} />;
}

function SummaryBody({
  summary,
  nextPromptAt,
  onPractise,
  drawHref,
  accountName,
  practice = false,
  reduceMotion,
  supportHref = null,
  className,
}: DailySummaryProps & { summary: RunSummary }) {
  const system = usePrefersReducedMotion();
  const reduced = reduceMotion ?? system;
  const { progress, done, skip } = useTimedProgress(SUMMARY_TOTAL_MS, reduced);
  const ms = progress * SUMMARY_TOTAL_MS;

  const layer = layerById(summary.layer);
  const depths = useMemo(() => cumulativeDepths(summary.rounds), [summary.rounds]);
  const best = bestRound(summary.rounds);
  const shaftHeight = (summary.totalMetres + SHAFT_EXTRA_METRES) * 3.2;

  const descend = reduced ? 1 : clamp01((ms - SUMMARY.cameraTopMs) / SUMMARY.descendMs);
  const totalShown = reduced
    ? summary.totalMetres
    : Math.round(summary.totalMetres * clamp01((ms - 2100) / SUMMARY.totalMs));
  const crownShown = done || ms >= 2700;
  const buttonsShown = done || ms >= 3000;
  const cameraPct = Math.max(0, 1 - VIEWPORT_PX / shaftHeight) * descend * 100;

  const markers: ShaftMarker[] = summary.rounds.map((round, i) => {
    const depth = depths[i] ?? 0;
    const shown = done || descend * summary.totalMetres >= depth;
    const tilt = ((i % 3) - 1) * SUMMARY_CARD_TILT_DEG;
    return {
      metres: depth,
      node: (
        <div
          className="flex items-center gap-1 transition-[opacity,scale] duration-150 motion-reduce:transition-none"
          style={{
            opacity: shown ? 1 : 0,
            scale: shown ? 1 : 0.6,
            transitionDuration: reduced ? `${RM_FADE_MS}ms` : undefined,
            translate: `${i % 2 === 0 ? -48 : 48}px 0`,
            rotate: `${tilt}deg`,
          }}
        >
          <div style={{ width: SUMMARY_CARD_PX }}>
            {round.tier !== null && round.drawing ? (
              <StaticCanvas strokes={round.drawing} fill />
            ) : (
              <span
                role="img"
                aria-label="Nothing dug up"
                className="flex aspect-[4/3] items-center justify-center rounded-[6px_10px_6px_12px] border-3 border-border bg-muted font-heading text-xl text-muted-foreground"
              >
                ✕
              </span>
            )}
          </div>
          {round.tier !== null ? (
            <span
              className={cn("size-3 rounded-full border-2 border-border", tierDot[round.tier])}
              role="img"
              aria-label={round.tier}
            />
          ) : null}
          {round.powerUp ? <PowerUpMark id={round.powerUp} /> : null}
          {best === round && crownShown ? (
            <LabelTag tilt="right" className="px-1.5 py-0.5 text-xs">
              👑 Best find
            </LabelTag>
          ) : null}
          <span className="sr-only">
            Round {round.round}: {round.label ? guessText(round.label) : "nothing dug up"},{" "}
            {round.metres} metres
          </span>
        </div>
      ),
    };
  });

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a tap anywhere skips the sequence (R15.6)
    // biome-ignore lint/a11y/useKeyWithClickEvents: the buttons below are the keyboard path
    <div
      onClick={() => !done && skip()}
      className={cn("flex flex-col gap-6 min-[700px]:flex-row min-[700px]:items-start", className)}
    >
      <div
        className={cn(
          "relative w-full max-w-xs shrink-0 rounded-[10px_16px_10px_14px] border-3 border-border bg-background",
          done ? "overflow-y-auto" : "overflow-hidden",
        )}
        style={{ height: Math.min(VIEWPORT_PX, shaftHeight) }}
      >
        <div style={{ transform: done ? undefined : `translateY(-${cameraPct}%)` }}>
          <Shaft
            totalMetres={summary.totalMetres}
            seed={summary.date}
            markers={markers}
            showScale
          />
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {practice ? (
          <LabelTag tilt="left" className="font-heading text-xl">
            Practice, unranked
          </LabelTag>
        ) : null}
        <p
          className="m-0 font-pixel text-7xl leading-none tabular-nums"
          style={{ color: `var(--color-${tierToken(best?.tier ?? null)})` }}
        >
          {totalShown} m
        </p>
        {summary.assisted ? <HelpTag /> : null}
        <p className="m-0 font-heading text-3xl">Reached {layer.name}</p>
        <p className="m-0 text-lg">
          {summary.streak > 0 ? `${summary.streak}-day streak` : "Streak starts tomorrow"}
        </p>
        {summary.beatPercent !== null ? (
          <div className="flex flex-wrap items-center gap-2 text-lg">
            <p className="m-0">Deeper than {summary.beatPercent}% of diggers</p>
            {summary.assisted ? <HelpTag /> : null}
          </div>
        ) : null}

        <div
          className="flex flex-col items-start gap-3 transition-opacity motion-reduce:transition-none"
          style={{ opacity: buttonsShown ? 1 : 0, pointerEvents: buttonsShown ? "auto" : "none" }}
          inert={!buttonsShown}
        >
          {practice ? null : <ShareButton summary={summary} accountName={accountName} />}
          <AdSlot slot="daily-summary" drawing={null} supportHref={supportHref} />
          <CrayonButton tone="primary" onClick={onPractise}>
            Practise, unranked
          </CrayonButton>
          <Link
            href={drawHref}
            className={cn(buttonVariants({ variant: "link" }), "min-h-11 text-base")}
          >
            Answer a Doodle Request
          </Link>
          <NextDig nextPromptAt={nextPromptAt} />
          {!practice && buttonsShown ? <RatingAsk activity="daily" /> : null}
        </div>
        <span role="status" aria-live="polite" className="sr-only">
          {done ? `Reached ${layer.name}, ${summary.totalMetres} metres` : ""}
        </span>
      </div>
    </div>
  );
}

function NextDig({ nextPromptAt }: { nextPromptAt: Date }) {
  return (
    <p aria-live="off" className="m-0 text-muted-foreground">
      Next dig in <NextDigCountdown nextPromptAt={nextPromptAt} />
    </p>
  );
}
