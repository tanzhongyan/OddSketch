"use client";

import { seededRandom } from "@repo/shared/contract";
import { type ReactNode, useId, useMemo } from "react";
import { cn } from "~/shared/lib/utils";
import { LAYERS, MAX_TOTAL_METRES } from "../layers";
import { shaftLabel } from "../run/view";
import {
  HEART_ROCK_PULSE_MS,
  SHAFT_EXTRA_METRES,
  SHAFT_PX_PER_METRE,
  SHAFT_SCALE_STEP_METRES,
  SHAFT_VIEW_WIDTH,
} from "./motion";

export interface ShaftMarker {
  metres: number;
  node: ReactNode;
}

export interface ShaftProps {
  totalMetres: number;
  markers?: readonly ShaftMarker[];
  /** The UTC date, so every player sees the same wall decorations. */
  seed: string;
  showScale?: boolean;
  /** Where the drawing ends; `totalMetres + SHAFT_EXTRA_METRES` by default. */
  floorMetres?: number;
  /** Lets decorations sway. Off for static views; always off under reduced motion. */
  animate?: boolean;
  /** Draws the dug hole down to `totalMetres`. Off when the caller draws a hole that moves. */
  hole?: boolean;
  className?: string;
}

// Written out in full so the theme variables are emitted: a built name like
// `--color-stratum-${n}` is invisible to the class scanner.
const STRATUM_FILL = [
  "var(--color-stratum-1)",
  "var(--color-stratum-2)",
  "var(--color-stratum-3)",
  "var(--color-stratum-4)",
  "var(--color-stratum-5)",
  "var(--color-stratum-6)",
  "var(--color-stratum-7)",
  "var(--color-stratum-8)",
  "var(--color-stratum-9)",
] as const;
const STRATUM_HATCH = [
  "var(--color-stratum-hatch-1)",
  "var(--color-stratum-hatch-2)",
  "var(--color-stratum-hatch-3)",
  "var(--color-stratum-hatch-4)",
  "var(--color-stratum-hatch-5)",
  "var(--color-stratum-hatch-6)",
  "var(--color-stratum-hatch-7)",
  "var(--color-stratum-hatch-8)",
  "var(--color-stratum-hatch-9)",
] as const;

/** The fill colour of layer `index` (1 to 9). */
export function stratumFill(index: number): string {
  return STRATUM_FILL[index - 1] ?? STRATUM_FILL[0];
}

function stratumHatch(index: number): string {
  return STRATUM_HATCH[index - 1] ?? STRATUM_HATCH[0];
}

const PATH_LEFT = 90;
const PATH_RIGHT = 210;
/** The dug hole's left edge and width, as CSS percentages of the shaft's width. */
export const HOLE_LEFT = `${(PATH_LEFT / SHAFT_VIEW_WIDTH) * 100}%`;
export const HOLE_WIDTH = `${((PATH_RIGHT - PATH_LEFT) / SHAFT_VIEW_WIDTH) * 100}%`;

/** 3, 4 or 5 wall decorations per layer by layer group (layers 1 to 3, 4 to 6, 7 to 9). */
function decorationCount(layerIndex: number): number {
  return layerIndex <= 3 ? 3 : layerIndex <= 6 ? 4 : 5;
}

function wavy(y: number, rand: () => number): string {
  const steps = 12;
  const w = SHAFT_VIEW_WIDTH / steps;
  let d = `M0 ${y}`;
  for (let i = 1; i <= steps; i++) d += ` L${i * w} ${y + (rand() - 0.5) * 6}`;
  return d;
}

/** The giant glowing heart rock under the Candy Core: candy rings that beat. */
function HeartRock({ top, bottom, clipId }: { top: number; bottom: number; clipId: string }) {
  const cx = SHAFT_VIEW_WIDTH / 2;
  const cy = top + (bottom - top) * 0.6;
  const rings = [1, 0.78, 0.56, 0.34];
  return (
    <g data-heart-rock="">
      <clipPath id={clipId}>
        <rect x="0" y={top} width={SHAFT_VIEW_WIDTH} height={bottom - top} />
      </clipPath>
      <rect x="0" y={top} width={SHAFT_VIEW_WIDTH} height={bottom - top} fill={stratumFill(9)} />
      <g clipPath={`url(#${clipId})`}>
        <g
          className="origin-center animate-heart-beat motion-reduce:animate-none"
          style={{ transformBox: "fill-box", animationDuration: `${HEART_ROCK_PULSE_MS}ms` }}
        >
          {rings.map((k, i) => (
            <ellipse
              key={k}
              cx={cx}
              cy={cy}
              rx={SHAFT_VIEW_WIDTH * 0.62 * k}
              ry={Math.max(bottom - top, 40) * 0.9 * k}
              fill={i % 2 === 0 ? stratumHatch(9) : stratumFill(9)}
              stroke="var(--color-border)"
              strokeWidth="2"
            />
          ))}
        </g>
      </g>
    </g>
  );
}

/** The vertical cut-through of the nine layers, then the heart rock, down to `floorMetres`. */
export function Shaft({
  totalMetres,
  markers = [],
  seed,
  showScale = false,
  floorMetres,
  animate = false,
  hole = true,
  className,
}: ShaftProps) {
  const uid = useId();
  const depth = floorMetres ?? totalMetres + SHAFT_EXTRA_METRES;
  const coreEnd = Math.min(depth, MAX_TOTAL_METRES);
  const height = depth * SHAFT_PX_PER_METRE;

  const art = useMemo(() => {
    const rand = seededRandom(seed);
    const bands = LAYERS.filter((l) => l.fromMetres < coreEnd).map((layer, i, all) => {
      const next = all[i + 1];
      const top = layer.fromMetres * SHAFT_PX_PER_METRE;
      const bottom = (next ? next.fromMetres : coreEnd) * SHAFT_PX_PER_METRE;
      const decorations = Array.from({ length: decorationCount(i + 1) }, (_, k) => {
        const left = k % 2 === 0;
        return {
          key: `${layer.id}-${k}`,
          x: left ? 14 + rand() * (PATH_LEFT - 40) : PATH_RIGHT + 24 + rand() * (PATH_LEFT - 40),
          y: top + 14 + rand() * Math.max(1, bottom - top - 28),
          r: 5 + rand() * 5,
          sides: 3 + Math.floor(rand() * 3),
          rot: rand() * 60,
          sway: k % 2 === 0,
        };
      });
      return {
        layer,
        index: i + 1,
        top,
        bottom,
        decorations,
        edge: next || depth > coreEnd ? wavy(bottom, rand) : null,
      };
    });
    return bands;
  }, [seed, coreEnd, depth]);

  const ticks: number[] = [];
  if (showScale) {
    for (let m = SHAFT_SCALE_STEP_METRES; m <= depth; m += SHAFT_SCALE_STEP_METRES) ticks.push(m);
  }

  // The ground only changes with the day and the depth drawn, so a strike that moves only the
  // label never rebuilds it.
  const holeMetres = hole ? totalMetres : null;
  const svg = useMemo(
    () => (
      <svg
        viewBox={`0 0 ${SHAFT_VIEW_WIDTH} ${height}`}
        preserveAspectRatio="none"
        className="absolute inset-0 size-full"
        aria-hidden="true"
      >
        <defs>
          {art.map(({ layer, index }) => (
            <pattern
              key={layer.id}
              id={`${uid}-hatch-${index}`}
              width="8"
              height="8"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(35)"
            >
              <line x1="0" y1="0" x2="0" y2="8" strokeWidth="2" stroke={stratumHatch(index)} />
            </pattern>
          ))}
        </defs>
        {art.map(({ layer, index, top, bottom, decorations, edge }) => (
          <g key={layer.id}>
            <rect
              x="0"
              y={top}
              width={SHAFT_VIEW_WIDTH}
              height={bottom - top}
              fill={stratumFill(index)}
            />
            <rect
              x="0"
              y={top}
              width={SHAFT_VIEW_WIDTH}
              height={bottom - top}
              fill={`url(#${uid}-hatch-${index})`}
              opacity="0.55"
            />
            {decorations.map((d) => (
              <polygon
                key={d.key}
                points={Array.from({ length: d.sides }, (_, s) => {
                  const a = ((d.rot + (360 / d.sides) * s) * Math.PI) / 180;
                  // Math.cos and Math.sin may differ in the last digit between server and browser.
                  return `${(d.x + Math.cos(a) * d.r).toFixed(2)},${(d.y + Math.sin(a) * d.r).toFixed(2)}`;
                }).join(" ")}
                fill={stratumHatch(index)}
                stroke="var(--color-border)"
                strokeWidth="2"
                className={cn(
                  animate && d.sway && "origin-center animate-pulse motion-reduce:animate-none",
                )}
                style={{ transformBox: "fill-box" }}
              />
            ))}
            {edge ? (
              <path d={edge} fill="none" stroke="var(--color-border)" strokeWidth="3" />
            ) : null}
          </g>
        ))}
        {depth > coreEnd ? (
          <HeartRock top={coreEnd * SHAFT_PX_PER_METRE} bottom={height} clipId={`${uid}-heart`} />
        ) : null}
        {holeMetres !== null ? (
          <rect
            x={PATH_LEFT}
            y="0"
            width={PATH_RIGHT - PATH_LEFT}
            height={(holeMetres ?? 0) * SHAFT_PX_PER_METRE}
            fill="var(--color-hole)"
            stroke="var(--color-border)"
            strokeWidth="3"
          />
        ) : null}
      </svg>
    ),
    [art, uid, height, depth, coreEnd, holeMetres, animate],
  );

  return (
    <div
      className={cn("relative w-full max-w-xs", className)}
      style={{ aspectRatio: `${SHAFT_VIEW_WIDTH} / ${height}` }}
    >
      {/* The picture is its own image so the markers' buttons stay outside it. */}
      <div role="img" aria-label={shaftLabel(totalMetres)} className="absolute inset-0">
        {svg}
        {ticks.map((m) => (
          <span
            key={m}
            aria-hidden="true"
            className="absolute left-2 -translate-y-1/2 rounded-[5px_8px_5px_8px] border-[2.5px] border-border bg-card px-1.5 py-0.5 font-pixel text-sm leading-none whitespace-nowrap text-foreground"
            style={{ top: `${((m * SHAFT_PX_PER_METRE) / height) * 100}%` }}
          >
            {m} m
          </span>
        ))}
      </div>
      {markers.map((marker, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: markers are positional and never reorder
          key={i}
          className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2"
          style={{ top: `${((marker.metres * SHAFT_PX_PER_METRE) / height) * 100}%` }}
        >
          {marker.node}
        </div>
      ))}
    </div>
  );
}
