"use client";

import { seededRandom } from "@repo/shared/contract";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { StaticCanvas, type Stroke } from "~/features/canvas-engine";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import { guessText } from "~/shared/components/crayon/submit-state";
import { Button } from "~/shared/components/ui/button";
import { usePrefersReducedMotion } from "~/shared/hooks/use-reduced-motion";
import { cn } from "~/shared/lib/utils";
import { LAYERS, layerById, layerOf } from "../layers";
import { type RunResult, TIERS } from "../run/model";
import { FAIL_LINES, resultAnnouncement } from "../run/view";
import { DigCrumbs, DigPuff } from "./dig-crumbs";
import { metresPerHit, moveStyleOf, powerFor } from "./dig-fx";
import { digAt, planDig } from "./dig-plan";
import { digSound } from "./dig-sound";
import { DigToolSprite } from "./dig-tool";
import {
  BADGE_TILT_DEG,
  DIG_HOLD_MS,
  DIG_SKIP_HOLD_MS,
  FAIL_SHAKE_PX,
  FAIL_SHAKE_PX_PHONE,
  METRE_POP_MS,
  RM_FADE_MS,
  RM_SHAFT_FADE_MS,
  TOOL_PX,
} from "./motion";
import { stratumFill } from "./shaft";
import { ShaftView } from "./shaft-column";
import { TierBadge } from "./tier-badge";
import { TierGem } from "./tier-gem";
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
  /**
   * Places the shaft and the result panel. The daily board puts the shaft in its left column;
   * by default they sit side by side.
   */
  layout?: (parts: { shaft: ReactNode; panel: ReactNode }) => ReactNode;
  className?: string;
}

function sideBySide({ shaft, panel }: { shaft: ReactNode; panel: ReactNode }) {
  return (
    <div className="flex items-stretch gap-3">
      <div className="flex h-80 w-48 shrink-0 flex-col">{shaft}</div>
      <div className="min-w-0 flex-1">{panel}</div>
    </div>
  );
}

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
  layout = sideBySide,
  className,
}: DigSceneProps) {
  const system = usePrefersReducedMotion();
  const reduced = reduceMotion ?? system;
  const plan = useMemo(() => planDig(result, previousTotal), [result, previousTotal]);
  const shares = useMemo(() => metresPerHit(plan), [plan]);
  const { progress, done, skip } = useTimedProgress(plan.durationMs, reduced);
  const onDoneRef = useRef(onDone);
  // A tap that skips the dig. State, not a ref, so the render reads it.
  const [skipped, setSkipped] = useState(false);
  useEffect(() => {
    onDoneRef.current = onDone;
  });

  useEffect(() => {
    if (!done) return;
    const hold = reduced ? RM_FADE_MS : skipped ? DIG_SKIP_HOLD_MS : DIG_HOLD_MS;
    const timer = setTimeout(() => onDoneRef.current(), hold);
    return () => clearTimeout(timer);
  }, [done, reduced, skipped]);

  // One tap skips to the end state, a second moves on (R15.6).
  const tap = () => {
    if (!done) {
      setSkipped(true);
      skip();
    } else {
      onDoneRef.current();
    }
  };

  const { metres, blocksBroken } = digAt(plan, progress);
  // A skip stops the remaining hit effects; reduced motion has none (R7.2).
  const live = !reduced && !skipped;
  const hitNow = live ? blocksBroken : 0;
  const total = plan.toMetres - plan.fromMetres;
  // Reduced motion shows the round's metres once, fading in; otherwise each hit shows its share.
  const metreLabel = reduced
    ? done && plan.kind === "dig"
      ? total
      : null
    : hitNow > 0
      ? (shares[hitNow - 1] ?? null)
      : null;
  const popLayer = live && plan.crossings.some((c) => progress >= c.at);
  const crossed = live ? plan.crossings.filter((c) => progress >= c.at).length : 0;
  const voice = tool.id === "duck-scoop" ? "duck" : moveStyleOf(tool.id);
  // Build-up (R5) and pitch (R8): each hit sits 6% higher than the last, capped at x1.5.
  const power = hitNow ? powerFor(hitNow, plan.blocks) : 1;
  const pitch = Math.min(1.5, 1.06 ** Math.max(0, hitNow - 1));
  useEffect(() => {
    if (hitNow) digSound.hit(voice, pitch);
  }, [hitNow, voice, pitch]);
  useEffect(() => {
    if (crossed) digSound.boom();
  }, [crossed]);
  // A skip plays no end sound (R7.1); reduced motion still plays sound.
  useEffect(() => {
    if (!done || skipped) return;
    if (plan.kind === "fail") digSound.bonk();
    else if (result.tier !== null) digSound.sparkle(TIERS.indexOf(result.tier));
  }, [done, plan, result.tier, skipped]);
  const layerIndex = LAYERS.indexOf(layerById(layerOf(metres))) + 1;
  const tilt = (seededRandom(`${seed}:${result.round}`)() - 0.5) * 2 * BADGE_TILT_DEG;
  const failLine = FAIL_LINES[result.round % FAIL_LINES.length];
  const shakeX =
    !reduced && plan.kind === "fail" && !done
      ? Math.sin(progress * 8 * Math.PI) * shakeAmplitude() * (1 - progress)
      : 0;
  const broken = done && plan.breaksTool;

  const faceTool = broken ? (
    <span className="flex gap-1 text-3xl">
      <span className="-rotate-45">🪵</span>
      <span className="rotate-45">🔨</span>
    </span>
  ) : (
    <DigToolSprite tool={tool} style={moveStyleOf(tool.id)} hit={hitNow} reduced={reduced} />
  );

  const overlay = (
    <>
      <DigPuff hit={hitNow} reduced={reduced} />
      <DigCrumbs
        seed={`${seed}:${result.round}`}
        hit={hitNow}
        power={power}
        colour={stratumFill(layerIndex)}
        reduced={reduced}
      />
      {metreLabel !== null ? (
        <span
          key={hitNow}
          className={
            reduced
              ? "pointer-events-none absolute whitespace-nowrap font-pixel text-xl animate-in fade-in"
              : "pointer-events-none absolute whitespace-nowrap font-pixel text-xl animate-in fade-in slide-in-from-bottom-2"
          }
          style={{
            left: TOOL_PX / 2 + 6,
            top: -TOOL_PX / 2 - 8,
            animationDuration: `${METRE_POP_MS}ms`,
          }}
        >
          +{metreLabel} m
        </span>
      ) : null}
      {done && result.tier !== null ? (
        <TierGem tier={result.tier} reduced={reduced || skipped} />
      ) : null}
    </>
  );

  const shaft = (
    // biome-ignore lint/a11y/noStaticElementInteractions: a tap anywhere skips; the button below is the keyboard path
    // biome-ignore lint/a11y/useKeyWithClickEvents: Enter and Space on the skip button do the same
    <div
      onClick={tap}
      className="relative flex min-h-0 flex-1 flex-col select-none"
      style={{ transform: `translateX(${shakeX}px)` }}
    >
      <ShaftView
        metres={metres}
        targetMetres={result.totalMetres}
        seed={seed}
        tool={faceTool}
        hit={hitNow}
        power={power}
        popLayer={popLayer}
        overlay={overlay}
        cameraTransitionMs={reduced ? RM_SHAFT_FADE_MS : undefined}
      />
      {plan.kind === "fail" && done ? (
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-[40%] text-center font-heading text-7xl text-destructive"
        >
          ✕
        </span>
      ) : null}
    </div>
  );

  const panel = (
    // biome-ignore lint/a11y/noStaticElementInteractions: a tap anywhere skips; the button below is the keyboard path
    // biome-ignore lint/a11y/useKeyWithClickEvents: Enter and Space on the skip button do the same
    <div
      onClick={tap}
      className={cn(
        "flex h-full flex-col items-center justify-center gap-3 px-4 py-5 text-center select-none",
        className,
      )}
    >
      {drawing ? (
        <div className="w-full max-w-[300px] -rotate-2">
          <StaticCanvas strokes={drawing} fill />
        </div>
      ) : null}
      {result.label ? (
        <p className="m-0 font-heading text-2xl leading-none">{guessText(result.label)}</p>
      ) : null}
      <p className="m-0 font-pixel text-6xl leading-none tabular-nums min-[700px]:text-7xl">
        {metres}
        <small className="text-[28px]"> m</small>
      </p>
      {done && result.tier !== null ? (
        <TierBadge tier={result.tier} tiltDeg={tilt - 3} className="animate-in zoom-in-50" />
      ) : null}
      {done && result.tier === null ? (
        <LabelTag tilt="left" className="border-dashed font-heading text-2xl text-destructive">
          Nothing dug up
          <span className="block font-sans text-sm text-muted-foreground">{failLine}</span>
        </LabelTag>
      ) : null}
      {broken ? (
        <p className="m-0 text-sm text-muted-foreground">
          {tool.name}: {tool.breakQuirk}
        </p>
      ) : null}
      {done ? (
        <CrayonButton
          tone="daily"
          onClick={(event) => {
            event.stopPropagation();
            tap();
          }}
        >
          See what others drew
        </CrayonButton>
      ) : (
        <>
          <p className="m-0 text-sm text-muted-foreground">Tap anywhere to skip the dig.</p>
          <Button
            type="button"
            variant="link"
            onClick={(event) => {
              event.stopPropagation();
              tap();
            }}
            className="min-h-11 text-base font-bold text-brand-purple-ink underline decoration-wavy underline-offset-4"
          >
            Skip dig
          </Button>
        </>
      )}
      <span role="status" aria-live="polite" className="sr-only">
        {done ? resultAnnouncement(result) : ""}
      </span>
    </div>
  );

  return layout({ shaft, panel });
}
