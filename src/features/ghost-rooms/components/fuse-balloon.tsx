"use client";

import { type RefObject, useLayoutEffect, useRef } from "react";
import { TimerBar } from "~/shared/components/crayon/timer-bar";
import { cn } from "~/shared/lib/utils";
import { useNow } from "../hooks/use-now";
import {
  type BalloonStage,
  balloonScale,
  balloonStage,
  FUSE_FULL_PATH,
  fuseCord,
  inflateTrack,
  secondsLeft,
} from "../lib/balloon";
import { CRACK_DRAW_MS, CRACK_PATHS, CRACKS_BY_STAGE } from "../lib/pumpkin-motion";

export type BalloonOutcome = "running" | "popped" | "passed";

export interface FuseBalloonProps {
  /** Share of the fuse used, 0 to 1, from the server's fuse duration. */
  share: number;
  fuseMs: number;
  /** Server turn/fuse sequence number; changes when a power-up refills the fuse. */
  seq?: number;
  outcome?: BalloonOutcome;
  reducedMotion?: boolean;
  /**
   * Local clock reading at which the fuse started. When set, a running fuse inflates and burns in
   * real time from it; without it the pumpkin is drawn still at `share`.
   */
  startedAt?: number;
  /** The seconds and stepping bar under reduced motion; off when the screen shows its own count. */
  showSeconds?: boolean;
  className?: string;
}

const stageLabel: Record<BalloonStage, string> = {
  calm: "The fuse is calm",
  wobbling: "The fuse is burning",
  worried: "The fuse is running low",
  panicked: "The fuse is about to pop",
};

const stageMotion: Record<BalloonStage, string> = {
  calm: "animate-balloon-breathe",
  wobbling: "animate-balloon-wobble",
  worried: "animate-balloon-shake",
  panicked: "animate-balloon-shake",
};

/** The fuse cord from the stem with its spark; it shortens as the fuse burns. */
function FuseCord({ share, reducedMotion }: { share: number; reducedMotion: boolean }) {
  const cord = fuseCord(share);
  const [x, y] = cord.spark;
  return (
    <g data-fuse-cord>
      <path
        d={FUSE_FULL_PATH}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="1.5 3"
        strokeLinecap="round"
        opacity="0.35"
      />
      <path d={cord.d} fill="none" stroke="currentColor" strokeWidth="5.5" strokeLinecap="round" />
      <path d={cord.d} fill="none" className="stroke-wood" strokeWidth="3" strokeLinecap="round" />
      <path
        d={cord.d}
        fill="none"
        className="stroke-wood-ink"
        strokeWidth="3"
        strokeDasharray="1.2 2.6"
        opacity="0.6"
      />
      <g data-fuse-spark={`${x},${y}`} transform={`translate(${x} ${y})`}>
        <g
          className={cn(!reducedMotion && "animate-fuse-spark")}
          style={{ transformBox: "fill-box", transformOrigin: "center" }}
        >
          <path
            d="M0 -11L2.6 -3.4L10 -4.6L4.4 1L8.4 8L0 4.2L-8.4 8L-4.4 1L-10 -4.6L-2.6 -3.4Z"
            className="fill-house-lemon"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle r="2.6" className="fill-pumpkin-hot" />
        </g>
      </g>
    </g>
  );
}

function Face({ stage, popped }: { stage: BalloonStage; popped: boolean }) {
  const stroke = { stroke: "currentColor", strokeWidth: 3, strokeLinecap: "round" as const };
  if (popped) {
    return (
      <g data-face="popped" {...stroke} fill="none">
        <path d="M34 40l10 10m0-10L34 50M56 40l10 10m0-10L56 50" />
        <path d="M40 68q10-8 20 0" />
      </g>
    );
  }
  const eye = stage === "calm" ? 3 : stage === "wobbling" ? 5 : stage === "worried" ? 6 : 6.5;
  const pupil = stage === "panicked" ? 1 : 1.8;
  return (
    <g data-face={stage} {...stroke} fill="none">
      <circle cx="38" cy="46" r={eye} className="fill-card" />
      <circle cx="62" cy="46" r={eye} className="fill-card" />
      <circle cx="38" cy="46" r={pupil} fill="currentColor" />
      <circle cx="62" cy="46" r={pupil} fill="currentColor" />
      {stage === "worried" || stage === "panicked" ? <path d="M30 36l12 4M70 36l-12 4" /> : null}
      {stage === "calm" ? <path d="M40 64q10 9 20 0" /> : null}
      {stage === "wobbling" ? <path d="M42 66h16" /> : null}
      {stage === "worried" ? <path d="M40 70q10-7 20 0" /> : null}
      {stage === "panicked" ? (
        <ellipse cx="50" cy="70" rx="6" ry="5" fill="currentColor" stroke="none" />
      ) : null}
    </g>
  );
}

/** When the fuse stops, the pumpkin settles from its last size to rest. */
const SETTLE_MS = 200;
const SETTLE_EASING = "cubic-bezier(0.4, 0, 0.2, 1)";

/**
 * Inflates the element with one browser animation over the whole fuse, placed at the time already
 * burnt, so growing the pumpkin needs no React render.
 */
function useInflation(
  ref: RefObject<HTMLDivElement | null>,
  live: boolean,
  startedAt: number,
  fuseMs: number,
  reducedMotion: boolean,
) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!live || !el || typeof el.animate !== "function") return;
    const track = inflateTrack(reducedMotion);
    const inflate = el.animate(track.keyframes, {
      duration: Math.max(1, fuseMs),
      easing: track.easing,
      fill: "forwards",
    });
    inflate.currentTime = Math.max(0, performance.now() - startedAt);
    return () => {
      const from = getComputedStyle(el).scale;
      inflate.cancel();
      if (reducedMotion || !el.isConnected) return;
      el.animate([{ scale: from === "none" ? "1" : from }, { scale: "1" }], {
        duration: SETTLE_MS,
        easing: SETTLE_EASING,
      });
    };
  }, [ref, live, startedAt, fuseMs, reducedMotion]);
}

/**
 * The fuse as a crayon pumpkin balloon. It inflates with the share of the fuse used, and its
 * face, cracks and motion change by stage, so colour is never the only signal. A seconds number
 * shows only under reduced motion, beside a bar that steps once a second.
 */
export function FuseBalloon({
  share,
  fuseMs,
  seq = 0,
  outcome = "running",
  reducedMotion = false,
  startedAt,
  showSeconds = true,
  className,
}: FuseBalloonProps) {
  const timed = startedAt !== undefined;
  const live = outcome === "running" && timed;
  // Only the smooth cord needs a fast clock; under reduced motion it steps with the seconds.
  const now = useNow(live && !reducedMotion);
  const inflateRef = useRef<HTMLDivElement>(null);
  useInflation(inflateRef, live, startedAt ?? 0, fuseMs, reducedMotion);
  const used =
    live && !reducedMotion
      ? Math.min(1, Math.max(0, (now - (startedAt ?? 0)) / Math.max(1, fuseMs)))
      : share;
  const stage = balloonStage(used);
  const popped = outcome === "popped";
  const scale = outcome === "running" ? balloonScale(used, reducedMotion) : 1;
  const hot = stage === "worried" || stage === "panicked";
  const left = secondsLeft(fuseMs, used);
  const cracks = outcome === "running" ? CRACKS_BY_STAGE[stage] : 0;
  // Under reduced motion the cord steps once a second instead of burning smoothly.
  const cordShare = reducedMotion ? 1 - (left * 1000) / Math.max(1, fuseMs) : used;
  const label = popped
    ? "The pumpkin popped"
    : outcome === "passed"
      ? "The turn passed"
      : stageLabel[stage];
  const lobeFill = hot || popped ? "fill-pumpkin-hot" : "fill-pumpkin";
  const middleFill =
    hot || popped ? "fill-pumpkin-hot" : "fill-[color-mix(in_oklch,var(--pumpkin),white_35%)]";

  return (
    <div
      data-fuse-balloon
      data-fuse-seq={seq}
      data-fuse-share={used.toFixed(3)}
      className={cn("flex flex-col items-center gap-1", className)}
    >
      <div
        role="img"
        aria-label={label}
        className="relative flex size-[150px] items-center justify-center min-[900px]:size-[210px]"
      >
        <div
          key={seq}
          ref={inflateRef}
          className={cn(
            "size-full origin-center",
            !timed && "transition-[scale] duration-200 motion-reduce:transition-none",
          )}
          style={live ? undefined : { scale }}
        >
          <div
            className={cn(
              "size-full origin-center",
              outcome === "running" && !reducedMotion && stageMotion[stage],
              popped && !reducedMotion && "animate-balloon-pop",
              outcome === "passed" && !reducedMotion && "animate-balloon-deflate",
            )}
          >
            <svg
              viewBox="0 0 100 100"
              className="size-full overflow-visible text-border"
              aria-hidden="true"
            >
              <path
                d="M50 24q-2-9 5-13"
                fill="none"
                className="stroke-house-green"
                strokeWidth="5"
                strokeLinecap="round"
              />
              <path
                d="M54 16q9-8 16-2q-9 7-16 2z"
                className="fill-house-green"
                stroke="currentColor"
                strokeWidth="2.5"
              />
              {outcome === "running" ? (
                <FuseCord share={cordShare} reducedMotion={reducedMotion} />
              ) : null}
              <g
                className={lobeFill}
                stroke="currentColor"
                strokeWidth="4"
                transform={
                  popped ? "translate(50 55) scale(1.2 0.7) translate(-50 -55)" : undefined
                }
              >
                <ellipse cx="30" cy="56" rx="19" ry="30" />
                <ellipse cx="70" cy="56" rx="19" ry="30" />
              </g>
              <ellipse
                cx="50"
                cy="55"
                rx="23"
                ry="34"
                className={middleFill}
                stroke="currentColor"
                strokeWidth="4"
                transform={
                  popped ? "translate(50 55) scale(1.2 0.7) translate(-50 -55)" : undefined
                }
              />
              <path
                d="M38 26q-6 29 0 58M62 26q6 29 0 58"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                opacity="0.5"
              />
              <Face stage={stage} popped={popped} />
              <path d="M50 88q-6 8 2 10" fill="none" stroke="currentColor" strokeWidth="2" />
              {CRACK_PATHS.slice(0, cracks).map((d) => (
                <path
                  key={d}
                  data-crack
                  d={d}
                  pathLength={1}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray="1"
                  strokeDashoffset="0"
                >
                  {reducedMotion ? null : (
                    <animate
                      attributeName="stroke-dashoffset"
                      from="1"
                      to="0"
                      dur={`${CRACK_DRAW_MS}ms`}
                      fill="freeze"
                    />
                  )}
                </path>
              ))}
              {outcome === "running" && stage === "panicked" && !reducedMotion ? (
                <g className="fill-sky-scene" stroke="currentColor" strokeWidth="1.5">
                  <path d="M22 30q3 6 0 9t-3-9z" className="animate-sweat-drop" />
                  <path
                    d="M80 28q3 6 0 9t-3-9z"
                    className="animate-sweat-drop [animation-delay:-0.35s]"
                  />
                </g>
              ) : null}
            </svg>
          </div>
        </div>
        {popped ? (
          <span
            className="absolute top-2 font-heading text-6xl text-pumpkin-ink"
            aria-hidden="true"
          >
            POP!
          </span>
        ) : null}
      </div>
      {showSeconds && reducedMotion && outcome === "running" ? (
        <div className="flex w-28 flex-col items-center gap-1">
          <span className="font-heading text-3xl leading-none">{left}</span>
          <TimerBar
            secondsLeft={left}
            totalSeconds={Math.max(1, Math.ceil(fuseMs / 1000))}
            className="h-3"
          />
        </div>
      ) : null}
    </div>
  );
}
