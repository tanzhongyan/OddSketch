"use client";

import { POWER_UP_DEFS, type PowerUpId } from "@repo/shared/contract";
import { Eye, Lightbulb, Timer } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { StaticCanvas } from "~/features/canvas-engine";
import { FramedDrawing } from "~/features/cosmetics";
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
import type { LoadStatus, RunSummary, Tier } from "../run/model";
import { bestRound, cumulativeDepths, tierToken } from "../run/view";
import { type BlockedBox, layoutCards, type PlacedCard } from "./card-layout";
import { ConfettiBurst } from "./confetti-burst";
import { DrawingViewer, type ViewerRound } from "./drawing-viewer";
import {
  RM_FADE_MS,
  SHAFT_EXTRA_METRES,
  SHAFT_SCALE_STEP_METRES,
  SUMMARY,
  SUMMARY_CARD_TILT_DEG,
  SUMMARY_TOTAL_MS,
} from "./motion";
import { NextDigCountdown } from "./next-dig-countdown";
import { Shaft, type ShaftMarker } from "./shaft";
import { ShareButton } from "./share-button";
import {
  cardPopScale,
  confettiCount,
  crownDropPx,
  SUMMARY_SLAM_AT_MS,
  SUMMARY_VIEW_MAX_PX,
  shakeOffsetPx,
  slamScale,
} from "./summary-motion";
import { tierDot } from "./tier-badge";
import { useTimedProgress } from "./use-timed-progress";

/** A big day: a round reached moonstone, or the day beat 90% of diggers. Sets the confetti cannons. */
export function isBigDay(summary: RunSummary): boolean {
  return summary.rounds.some((r) => r.tier === "moonstone") || (summary.beatPercent ?? -1) >= 90;
}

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

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

// Shaft draws 3 units per metre in a 300 unit wide view, so at width W one metre is W / 100 px.
// The fallbacks apply only before the first measurement.
const FALLBACK_WIDTH_PX = 320;
const FALLBACK_VIEW_PX = 480;

const POWER_UP_ICON = { peek: Eye, hint: Lightbulb, extra_time: Timer } as const;

const WIDE_QUERY = "(min-width: 1180px)";
/** Width of the "👑 Best find" tag on one line, measured in the browser (offsetWidth, text-xs). */
const BEST_TAG_PX = 87;
const TAG_GAP_PX = 4;
/** The "N m" scale tags in the shaft: left inset and height, measured in the browser (`left-2`, text-sm, py-0.5). */
const SCALE_TAG_LEFT_PX = 8;
const SCALE_TAG_H_PX = 22;
/** Tilt of card `i` in degrees: cards alternate between -tilt, 0 and +tilt. */
const cardTiltDeg = (i: number) => ((i % 3) - 1) * SUMMARY_CARD_TILT_DEG;

/**
 * Width reserved for a scale tag. Measured (offsetWidth): 3 digits 46 to 54 px, reserved 56; 4 digits
 * 57 to 62 px (2000 m story, 320 and 1440 px), reserved 66. Shortcut: fixed per digit count, upgrade if 5-digit tags appear.
 */
function scaleTagWidth(metres: number): number {
  return metres >= 1000 ? 66 : 56;
}

/**
 * Lays out the cards around the scale tags. The shaft's ground grows (in whole metres) until
 * every card sits inside it, because a card pushed past the last tag needs ground to sit on.
 * shortcut: the loop is capped at 10 passes; cards only ever move down past tags, so it settles in 2 or 3.
 */
function layoutScene(input: {
  minFloor: number;
  pxPerMetre: number;
  width: number;
  depths: number[];
  tagW: number[];
  tiltDeg: number[];
  cardW: number;
  cardH: number;
  offsetX: number;
}): { placed: PlacedCard[]; floorMetres: number } {
  const { pxPerMetre: ppm } = input;
  let floor = input.minFloor;
  let placed: PlacedCard[] = [];
  for (let pass = 0; pass < 10; pass++) {
    const scaleTags: BlockedBox[] = [];
    for (let m = SHAFT_SCALE_STEP_METRES; m <= floor; m += SHAFT_SCALE_STEP_METRES) {
      const x0 = SCALE_TAG_LEFT_PX - input.width / 2;
      scaleTags.push({
        top: m * ppm - SCALE_TAG_H_PX / 2,
        bottom: m * ppm + SCALE_TAG_H_PX / 2,
        x0,
        x1: x0 + scaleTagWidth(m),
      });
    }
    placed = layoutCards({
      depthPx: input.depths.map((m) => m * ppm),
      cardW: input.cardW,
      cardH: input.cardH,
      tagW: input.tagW,
      gap: 8,
      centreX: 0,
      offsetX: input.offsetX,
      blocked: scaleTags,
      tiltDeg: input.tiltDeg,
    });
    const lowestPx = placed.reduce((max, c) => Math.max(max, c.bottom), 0);
    const need = Math.ceil(lowestPx / ppm);
    if (need <= floor) break;
    floor = need;
  }
  return { placed, floorMetres: floor };
}

/** Whether the viewport is 1180 px wide or more. */
function useWide() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mql = window.matchMedia(WIDE_QUERY);
    const update = () => setWide(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);
  return wide;
}

/** Width the tags of one round take beside its card: tier dot, power-up mark, Best find tag. */
function tagWidth(
  round: { tier: Tier | null; powerUp?: PowerUpId | null },
  isBest: boolean,
): number {
  return (round.tier !== null ? 16 : 0) + (round.powerUp ? 28 : 0) + (isBest ? BEST_TAG_PX : 0);
}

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

/** Measures an element's inner width and height, and follows its resizes. */
function useBox() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, ...size };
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
  const [skipped, setSkipped] = useState(false);
  const ms = progress * SUMMARY_TOTAL_MS;
  const box = useBox();
  const wide = useWide();
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const focusRef = useRef<HTMLElement | null>(null);
  const depthRef = useRef<HTMLParagraphElement>(null);

  const layer = layerById(summary.layer);
  const depths = useMemo(() => cumulativeDepths(summary.rounds), [summary.rounds]);
  const best = bestRound(summary.rounds);

  // The shaft fills the window: ground grows below the total until the window is full.
  const width = box.width || FALLBACK_WIDTH_PX;
  const viewPx = box.height || FALLBACK_VIEW_PX;
  const pxPerMetre = width / 100;
  const cardW = wide ? 96 : 64;
  const cardH = cardW * 0.75;
  // Cards and the depth scale tags are laid out together; the ground grows until every card fits.
  const { placed, floorMetres } = layoutScene({
    minFloor: Math.max(summary.totalMetres + SHAFT_EXTRA_METRES, Math.ceil(viewPx / pxPerMetre)),
    pxPerMetre,
    width,
    depths,
    tagW: summary.rounds.map((r) => tagWidth(r, best === r)),
    tiltDeg: summary.rounds.map((_, i) => cardTiltDeg(i)),
    cardW,
    cardH,
    offsetX: wide ? 56 : 40,
  });
  const shaftPx = floorMetres * pxPerMetre;

  const descend = reduced ? 1 : clamp01((ms - SUMMARY.cameraTopMs) / SUMMARY.descendMs);
  const totalShown = reduced
    ? summary.totalMetres
    : Math.round(summary.totalMetres * clamp01((ms - 2100) / SUMMARY.totalMs));
  const crownShown = done || ms >= SUMMARY_SLAM_AT_MS;
  const buttonsShown = done || ms >= 3000;
  const cameraPct = Math.max(0, 1 - viewPx / shaftPx) * descend * 100;

  // The slam, shake and confetti run only when the count-up ends on its own.
  const hit = !reduced && !skipped && summary.totalMetres > 0 && ms >= SUMMARY_SLAM_AT_MS;
  const msSinceSlam = ms - SUMMARY_SLAM_AT_MS;
  const slam = hit ? slamScale(msSinceSlam) : 1;
  const shake = hit ? shakeOffsetPx(msSinceSlam) : 0;

  // Cards sit beside the depth dot, on the side the cycle gives them, and move down when they
  // would touch the card above or a scale tag. Positions are relative to the dot, at the true depth.
  const viewerRounds: ViewerRound[] = summary.rounds.map((r, i) => ({
    round: r.round,
    depthMetres: depths[i] ?? 0,
    drawing: r.drawing ?? null,
    frame: r.frame ?? null,
    pen: r.pen ?? null,
    label: r.label ?? null,
    tier: r.tier,
    best: best === r,
  }));

  const markers: ShaftMarker[] = summary.rounds.map((round, i) => {
    const depth = depths[i] ?? 0;
    const depthPx = depth * pxPerMetre;
    const card = placed[i];
    const shown = done || descend * summary.totalMetres >= depth;
    // The camera reaches this card at a fixed time, so the pop can be timed from there.
    const shownAt =
      summary.totalMetres > 0
        ? SUMMARY.cameraTopMs + (depth / summary.totalMetres) * SUMMARY.descendMs
        : SUMMARY.cameraTopMs;
    const pop = done ? 1 : cardPopScale(ms - shownAt);
    const tilt = cardTiltDeg(i);
    const cardLeft = card?.x ?? 0;
    const cardTop = (card?.top ?? depthPx - cardH / 2) - depthPx;
    // How far the card was pushed down from its true-depth position, and the line joining it.
    const shift = cardTop + cardH / 2;
    const inner = (card?.side ?? "left") === "left" ? cardLeft + cardW : cardLeft;
    const lineLen = Math.hypot(inner, shift);
    const lineAngle = (Math.atan2(shift, inner) * 180) / Math.PI;
    const tagStyle =
      (card?.facing ?? "right") === "right"
        ? { left: cardLeft + cardW + TAG_GAP_PX }
        : { right: TAG_GAP_PX - cardLeft };
    return {
      metres: depth,
      node: (
        <div
          className={cn(
            "relative size-0",
            reduced && "transition-[opacity,scale] duration-150 motion-reduce:transition-none",
          )}
          style={{
            opacity: shown ? 1 : 0,
            scale: reduced ? (shown ? 1 : 0.6) : pop,
            transitionDuration: reduced ? `${RM_FADE_MS}ms` : undefined,
            rotate: `${tilt}deg`,
          }}
        >
          <span
            aria-hidden="true"
            className="absolute -top-[5px] -left-[5px] size-2.5 rounded-full border-2 border-border bg-foreground"
          />
          {shift > 0.5 ? (
            <span
              aria-hidden="true"
              className="absolute top-0 left-0 h-[2px] origin-left bg-border"
              style={{ width: lineLen, rotate: `${lineAngle}deg` }}
            />
          ) : null}
          <Button
            type="button"
            variant="ghost"
            aria-label={`Round ${round.round}: ${round.label ? guessText(round.label) : "nothing dug up"}, ${round.metres} metres, open drawing`}
            className="absolute h-auto rounded-none p-0"
            style={{ left: cardLeft, top: cardTop, width: cardW, height: cardH }}
            onClick={(e) => {
              // While the sequence runs, the tap bubbles up and only skips it.
              if (!done) return;
              e.stopPropagation();
              focusRef.current = e.currentTarget;
              setOpenIndex(i);
            }}
          >
            {round.tier !== null && round.drawing ? (
              <FramedDrawing frame={round.frame ?? null}>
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
          </Button>
          <div
            className="absolute flex items-center gap-1"
            style={{ ...tagStyle, top: cardTop, height: cardH }}
          >
            {round.tier !== null ? (
              <span
                className={cn("size-3 rounded-full border-2 border-border", tierDot[round.tier])}
                role="img"
                aria-label={round.tier}
              />
            ) : null}
            {round.powerUp ? <PowerUpMark id={round.powerUp} /> : null}
            {best === round && crownShown ? (
              <span style={{ translate: `0 ${done ? 0 : crownDropPx(ms - SUMMARY_SLAM_AT_MS)}px` }}>
                <LabelTag tilt="right" className="px-1.5 py-0.5 text-xs whitespace-nowrap">
                  👑 Best find
                </LabelTag>
              </span>
            ) : null}
          </div>
        </div>
      ),
    };
  });

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a tap anywhere skips the sequence (R15.6)
    // biome-ignore lint/a11y/useKeyWithClickEvents: the buttons below are the keyboard path
    <div
      onClick={() => {
        if (!done) {
          setSkipped(true);
          skip();
        }
      }}
      style={{ translate: `${shake}px 0` }}
      className={cn(
        "mx-auto flex w-full max-w-[1180px] flex-col gap-6 overflow-x-clip min-[700px]:flex-row min-[700px]:items-start",
        className,
      )}
    >
      <div
        ref={box.ref}
        className={cn(
          "relative w-full shrink-0 rounded-[10px_16px_10px_14px] border-3 border-border bg-background min-[700px]:w-[320px] min-[1180px]:w-[420px]",
          done ? "overflow-y-auto" : "overflow-hidden",
        )}
        style={{ height: `min(${SUMMARY_VIEW_MAX_PX}px, 60svh)` }}
      >
        <div style={{ transform: `translateY(-${cameraPct}%)` }}>
          <Shaft
            className="max-w-none"
            totalMetres={summary.totalMetres}
            seed={summary.date}
            markers={markers}
            floorMetres={floorMetres}
            showScale
          />
        </div>
      </div>

      <div className="relative flex min-w-0 flex-1 flex-col gap-3">
        <ConfettiBurst
          seed={summary.date}
          count={confettiCount(summary)}
          play={hit}
          big={isBigDay(summary)}
          anchor={depthRef}
        />
        <DrawingViewer
          rounds={viewerRounds}
          index={openIndex}
          onIndexChange={setOpenIndex}
          onClose={() => setOpenIndex(null)}
          finalFocus={focusRef}
        />
        {practice ? (
          <LabelTag tilt="left" className="font-heading text-xl">
            Practice, unranked
          </LabelTag>
        ) : null}
        <p
          ref={depthRef}
          className="m-0 w-fit font-pixel text-7xl leading-none tabular-nums min-[700px]:text-8xl"
          style={{ color: `var(--color-${tierToken(best?.tier ?? null)})`, scale: slam }}
        >
          {totalShown} m
        </p>
        {summary.assisted ? <HelpTag /> : null}
        <p
          className={cn(
            "m-0 font-heading text-3xl min-[700px]:text-4xl",
            totalShown === summary.totalMetres ? "animate-in fade-in" : "invisible",
          )}
        >
          Reached {layer.name}
        </p>
        <p className="m-0 text-lg">
          {summary.streak > 0 ? `${summary.streak}-day streak` : "Streak starts tomorrow"}
        </p>
        {summary.beatPercent !== null && summary.beatPercent > 0 ? (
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
            className={cn(
              buttonVariants({ variant: "link" }),
              "min-h-11 text-base font-bold text-brand-purple-ink underline decoration-wavy underline-offset-4",
            )}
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
