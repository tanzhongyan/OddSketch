"use client";

import { useEffect, useMemo, useRef } from "react";
import { StaticCanvas, type Stroke } from "~/features/canvas-engine";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import { Button } from "~/shared/components/ui/button";
import { usePrefersReducedMotion } from "~/shared/hooks/use-reduced-motion";
import { cn } from "~/shared/lib/utils";
import { layerOf, type RunResult } from "../run/model";
import { FAIL_LINES, resultAnnouncement, seededRandom } from "../run/view";
import { digAt, planDig } from "./dig-plan";
import {
  BADGE_TILT_DEG,
  DIG_HOLD_MS,
  DIG_SKIP_HOLD_MS,
  FAIL_SHAKE_PX,
  FAIL_SHAKE_PX_PHONE,
  LAYER_SWIPE_MS,
  RM_FADE_MS,
  RM_SHAFT_FADE_MS,
  SHAFT_PX_PER_METRE,
} from "./motion";
import { Shaft } from "./shaft";
import { TierBadge } from "./tier-badge";
import { useTimedProgress } from "./use-timed-progress";

export interface DigTool {
  id: string;
  name: string;
  breakQuirk: string;
}

export interface DigSceneProps {
  result: RunResult;
  previousTotal: number;
  drawing: readonly Stroke[] | null;
  tool: DigTool;
  /** The date, so the shaft decorations match the summary. */
  seed: string;
  onDone: () => void;
  /** Forces the reduced-motion version; by default the visitor's setting decides. */
  reduceMotion?: boolean;
  className?: string;
}

const VIEWPORT_PX = 288;

function shakeAmplitude(): number {
  return window.matchMedia("(max-width: 699px)").matches ? FAIL_SHAKE_PX_PHONE : FAIL_SHAKE_PX;
}

/** Block-by-block dig to the new total, the tier stamp, the core break and the fail beat. */
export function DigScene({
  result,
  previousTotal,
  drawing,
  tool,
  seed,
  onDone,
  reduceMotion,
  className,
}: DigSceneProps) {
  const system = usePrefersReducedMotion();
  const reduced = reduceMotion ?? system;
  const plan = useMemo(() => planDig(result, previousTotal), [result, previousTotal]);
  const { progress, done, skip } = useTimedProgress(plan.durationMs, reduced);
  const onDoneRef = useRef(onDone);
  const skippedRef = useRef(false);
  useEffect(() => {
    onDoneRef.current = onDone;
  });

  useEffect(() => {
    if (!done) return;
    const hold = reduced ? RM_FADE_MS : skippedRef.current ? DIG_SKIP_HOLD_MS : DIG_HOLD_MS;
    const timer = setTimeout(() => onDoneRef.current(), hold);
    return () => clearTimeout(timer);
  }, [done, reduced]);

  // One tap skips to the end state, a second moves on (R15.6).
  const tap = () => {
    if (!done) {
      skippedRef.current = true;
      skip();
    } else {
      onDoneRef.current();
    }
  };

  const { metres, blocksBroken } = digAt(plan, progress);
  const layer = layerOf(metres);
  const tilt = (seededRandom(`${seed}:${result.round}`)() - 0.5) * 2 * BADGE_TILT_DEG;
  const failLine = FAIL_LINES[result.round % FAIL_LINES.length];
  const shakeX =
    !reduced && plan.kind === "fail" && !done
      ? Math.sin(progress * 8 * Math.PI) * shakeAmplitude() * (1 - progress)
      : 0;
  const cameraY = VIEWPORT_PX * 0.4 - metres * SHAFT_PX_PER_METRE;
  const broken = done && plan.breaksTool;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a tap anywhere skips; the button below is the keyboard path
    // biome-ignore lint/a11y/useKeyWithClickEvents: Enter and Space on the skip button do the same
    <div
      onClick={tap}
      className={cn("relative flex flex-col gap-3 select-none", className)}
      style={{ transform: `translateX(${shakeX}px)` }}
    >
      <div className="flex items-start gap-3">
        <div
          className="relative w-44 shrink-0 overflow-hidden rounded-[10px_16px_10px_14px] border-3 border-border bg-background"
          style={{ height: VIEWPORT_PX }}
        >
          <div
            className="absolute top-0 left-0 w-full"
            style={{
              transform: `translateY(${cameraY}px)`,
              transition: reduced ? `transform ${RM_SHAFT_FADE_MS}ms ease-out` : undefined,
            }}
          >
            <Shaft totalMetres={result.totalMetres} seed={seed} />
            <div
              aria-hidden="true"
              className="absolute"
              style={{
                left: "30%",
                width: "40%",
                top: metres * SHAFT_PX_PER_METRE,
                height: (result.totalMetres - metres) * SHAFT_PX_PER_METRE + 60,
                background: `var(--color-stratum-${layer.index})`,
              }}
            />
            <div
              aria-hidden="true"
              className="absolute left-1/2 -translate-x-1/2 text-center text-4xl leading-none"
              style={{
                top: metres * SHAFT_PX_PER_METRE - 36,
                rotate: `${blocksBroken * 47}deg`,
              }}
            >
              {broken ? null : "⛏"}
            </div>
            {broken ? (
              <>
                <span
                  aria-hidden="true"
                  className="absolute left-1/2 -translate-x-9 -rotate-45 text-3xl"
                  style={{ top: metres * SHAFT_PX_PER_METRE - 30 }}
                >
                  🪵
                </span>
                <span
                  aria-hidden="true"
                  className="absolute left-1/2 translate-x-4 rotate-45 text-3xl"
                  style={{ top: metres * SHAFT_PX_PER_METRE - 24 }}
                >
                  🔨
                </span>
              </>
            ) : null}
            {!reduced && !done && blocksBroken > 0 ? (
              <span
                key={blocksBroken}
                aria-hidden="true"
                className="absolute left-1/2 size-3 -translate-x-1/2 animate-ping rounded-sm bg-foreground/60"
                style={{ top: metres * SHAFT_PX_PER_METRE }}
              />
            ) : null}
          </div>
          {plan.kind === "fail" && done ? (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-[40%] text-center font-heading text-7xl text-destructive"
            >
              ✕
            </span>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-1 flex-col items-start gap-3">
          {drawing ? (
            <div className="w-28 rotate-2 border-3 border-border bg-card shadow-[3px_3px_0_var(--color-shadow)]">
              <StaticCanvas strokes={drawing} />
            </div>
          ) : null}
          <p className="m-0 font-pixel text-5xl leading-none tabular-nums">{metres} m</p>
          <LabelTag
            key={layer.id}
            tilt="right"
            className="animate-in fade-in slide-in-from-left-4 font-heading text-xl"
            style={{ animationDuration: reduced ? undefined : `${LAYER_SWIPE_MS}ms` }}
          >
            {layer.name}
          </LabelTag>
          {done && result.tier !== null ? (
            <TierBadge tier={result.tier} tiltDeg={tilt} className="animate-in zoom-in-50" />
          ) : null}
          {done && result.tier === null ? (
            <LabelTag tilt="left" className="font-heading text-2xl">
              Nothing dug up
              <span className="block font-sans text-sm text-muted-foreground">{failLine}</span>
            </LabelTag>
          ) : null}
          {broken ? (
            <p className="m-0 text-sm text-muted-foreground">
              {tool.name}: {tool.breakQuirk}
            </p>
          ) : null}
        </div>
      </div>
      <Button
        type="button"
        variant="link"
        onClick={(event) => {
          event.stopPropagation();
          tap();
        }}
        className="min-h-11 self-start text-base font-bold text-brand-purple-ink underline decoration-wavy underline-offset-4"
      >
        {done ? "Continue" : "Skip dig"}
      </Button>
      {done ? null : <p className="m-0 text-sm text-muted-foreground">Tap anywhere to skip</p>}
      <span role="status" aria-live="polite" className="sr-only">
        {done ? resultAnnouncement(result) : ""}
      </span>
    </div>
  );
}
