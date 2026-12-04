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
import { ConfettiBurst } from "./confetti-burst";
import { DigCrumbs, DigPuff } from "./dig-crumbs";
import { metresPerHit, moveStyleOf, powerFor } from "./dig-fx";
import { BuildUpLine, CheerStamp, FinaleFlash, FinaleGlow } from "./dig-payoff";
import { digAt, planDig, strikeShakePx } from "./dig-plan";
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
import { useDigBeats } from "./use-dig-beats";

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
   * by default they sit side by side. `metres` is the depth dug so far, for a header beside it.
   */
  layout?: (parts: { shaft: ReactNode; panel: ReactNode; metres: number }) => ReactNode;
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

/** The fail beat's sideways shake: 8 swings that die away, transform only. */
function failShakeFrames(amp: number): Keyframe[] {
  const steps = 16;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const p = i / steps;
    return { transform: `translateX(${Math.sin(p * 8 * Math.PI) * amp * (1 - p)}px)` };
  });
}

/**
 * Strike-by-strike dig to the new total, with a payoff that grows with the tier: the tier stamp,
 * the core break and the fail beat. The scene redraws only on a strike, a build-up and the end.
 */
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
  const { beat, skip } = useDigBeats(plan);
  const { strikes, buildUp, landed, done } = beat;
  const onDoneRef = useRef(onDone);
  const shaftRef = useRef<HTMLDivElement>(null);
  const faceRef = useRef<HTMLSpanElement>(null);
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

  const payoff = plan.payoff;
  const tier = result.tier;
  const lastAt = plan.strikeAt.at(-1) ?? 1;
  const reachedAt = strikes > 0 ? (plan.strikeAt[strikes - 1] ?? 1) : 0;
  const { metres } = digAt(plan, done ? 1 : reachedAt);
  // A skip stops the remaining effects and sounds; reduced motion keeps sounds and text only.
  const hitNow = skipped ? 0 : strikes;
  const motion = !reduced && !skipped;
  const final = plan.kind === "dig" && hitNow === plan.blocks;
  const found = plan.kind === "dig" && landed && tier !== null;
  const metreLabel = hitNow > 0 ? (shares[hitNow - 1] ?? null) : null;
  const popLayer = !skipped && plan.crossings.some((c) => reachedAt >= c.at);
  const crossed = skipped ? 0 : plan.crossings.filter((c) => reachedAt >= c.at).length;
  const voice = tool.id === "duck-scoop" ? "duck" : moveStyleOf(tool.id);
  // Build-up (R5) and pitch (R8): each hit sits 6% higher than the last, capped at x1.5.
  // The final strike throws the tier's extra dirt.
  const power = hitNow ? powerFor(hitNow, plan.blocks) * (final ? (payoff?.burst ?? 1) : 1) : 1;
  const pitch = Math.min(1.5, 1.06 ** Math.max(0, hitNow - 1));
  const tierIndex = tier === null ? -1 : TIERS.indexOf(tier);
  const buildUpMs =
    plan.buildUpAt === null ? 0 : Math.round((lastAt - plan.buildUpAt) * plan.durationMs);
  const holding = buildUp && !skipped;
  const finale = payoff?.finale === true;

  useEffect(() => {
    if (!hitNow) return;
    digSound.hit(voice, pitch);
    // Tiers 4 to 6 land their final strike with a boom under the crunch.
    if (hitNow === plan.blocks && tierIndex >= 3) digSound.boom();
  }, [hitNow, voice, pitch, plan.blocks, tierIndex]);
  useEffect(() => {
    if (crossed) digSound.boom();
  }, [crossed]);
  useEffect(() => {
    if (holding && buildUpMs > 0) digSound.rumble(buildUpMs / 1000);
  }, [holding, buildUpMs]);
  // A skip plays no end sound (R7.1); reduced motion still plays sound.
  useEffect(() => {
    if (!found || skipped) return;
    if (finale) digSound.kaboom();
    else digSound.sparkle(tierIndex);
  }, [found, skipped, finale, tierIndex]);
  useEffect(() => {
    if (done && !skipped && plan.kind === "fail") digSound.bonk();
  }, [done, skipped, plan.kind]);
  useEffect(() => {
    if (plan.kind !== "fail" || reduced) return;
    const shake = shaftRef.current?.animate(failShakeFrames(shakeAmplitude()), {
      duration: plan.durationMs,
    });
    return () => shake?.cancel();
  }, [plan, reduced]);

  const layerIndex = LAYERS.indexOf(layerById(layerOf(metres))) + 1;
  const reached = layerById(layerOf(plan.toMetres));
  const tilt = (seededRandom(`${seed}:${result.round}`)() - 0.5) * 2 * BADGE_TILT_DEG;
  const failLine = FAIL_LINES[result.round % FAIL_LINES.length];
  const broken = done && plan.breaksTool;

  const faceTool = broken ? (
    <span className="flex gap-1 text-3xl">
      <span className="-rotate-45">🪵</span>
      <span className="rotate-45">🔨</span>
    </span>
  ) : (
    <DigToolSprite
      tool={tool}
      style={moveStyleOf(tool.id)}
      hit={hitNow}
      reduced={reduced}
      windUpMs={holding ? buildUpMs : 0}
      slow={finale && final}
    />
  );

  const overlay = (
    <>
      <span ref={faceRef} aria-hidden="true" className="absolute top-0 left-0 size-0" />
      {holding && finale && !reduced ? <FinaleGlow ms={buildUpMs} /> : null}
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
            left: `calc(var(--dig-tool, ${TOOL_PX}px) / 2 + 6px)`,
            top: `calc(var(--dig-tool, ${TOOL_PX}px) / -2 - 8px)`,
            animationDuration: `${METRE_POP_MS}ms`,
          }}
        >
          +{metreLabel} m
        </span>
      ) : null}
      {found && tier !== null ? <TierGem tier={tier} reduced={reduced || skipped} /> : null}
    </>
  );

  const shaft = (
    // biome-ignore lint/a11y/noStaticElementInteractions: a tap anywhere skips; the button below is the keyboard path
    // biome-ignore lint/a11y/useKeyWithClickEvents: Enter and Space on the skip button do the same
    <div ref={shaftRef} onClick={tap} className="relative flex min-h-0 flex-1 flex-col select-none">
      <ShaftView
        metres={metres}
        seed={seed}
        tool={faceTool}
        hit={hitNow}
        power={power}
        shakePx={hitNow ? strikeShakePx(plan, hitNow) : undefined}
        rumble={holding}
        reduceMotion={reduced}
        popLayer={popLayer}
        overlay={overlay}
        cameraTransitionMs={reduced ? RM_SHAFT_FADE_MS : undefined}
      />
      {holding && payoff?.buildUpLine ? (
        <BuildUpLine text={payoff.buildUpLine} reduced={reduced} />
      ) : null}
      {found && !skipped && tier !== null && payoff?.cheer ? (
        <CheerStamp
          tier={tier}
          cheer={payoff.cheer}
          detail={`${plan.toMetres} m · ${reached.name}`}
          finale={finale}
          reduced={reduced}
        />
      ) : null}
      {found && finale && motion ? <FinaleFlash /> : null}
      <ConfettiBurst
        seed={`${seed}:${result.round}:dig`}
        count={payoff?.confetti ?? 0}
        play={found && motion && (payoff?.confetti ?? 0) > 0}
        big={finale}
        anchor={faceRef}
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
      {found && tier !== null ? (
        <TierBadge
          tier={tier}
          tiltDeg={tilt - 3}
          className={reduced ? "animate-in fade-in" : "animate-in zoom-in-50"}
        />
      ) : null}
      {done && tier === null ? (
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
        {holding && payoff?.buildUpLine ? payoff.buildUpLine : ""}
        {done ? resultAnnouncement(result) : ""}
      </span>
    </div>
  );

  return layout({ shaft, panel, metres });
}
