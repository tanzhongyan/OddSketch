"use client";

import { type ReactNode, useId, useMemo } from "react";
import { cn } from "~/shared/lib/utils";
import { LAYERS } from "../run/model";
import { seededRandom, shaftLabel } from "../run/view";
import {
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
  extraMetres?: number;
  /** Lets decorations sway. Off for static views; always off under reduced motion. */
  animate?: boolean;
  className?: string;
}

const PATH_LEFT = 90;
const PATH_RIGHT = 210;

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

/** The vertical cut-through of the nine layers down to `totalMetres` plus `extraMetres`. */
export function Shaft({
  totalMetres,
  markers = [],
  seed,
  showScale = false,
  extraMetres = SHAFT_EXTRA_METRES,
  animate = false,
  className,
}: ShaftProps) {
  const uid = useId();
  const depth = totalMetres + extraMetres;
  const height = depth * SHAFT_PX_PER_METRE;

  const art = useMemo(() => {
    const rand = seededRandom(seed);
    const bands = LAYERS.filter((l) => l.fromMetres < depth).map((layer, i, all) => {
      const next = all[i + 1];
      const top = layer.fromMetres * SHAFT_PX_PER_METRE;
      const bottom = next ? next.fromMetres * SHAFT_PX_PER_METRE : height;
      const decorations = Array.from({ length: decorationCount(layer.index) }, (_, k) => {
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
      return { layer, top, bottom, decorations, edge: next ? wavy(bottom, rand) : null };
    });
    return bands;
  }, [seed, depth, height]);

  const ticks: number[] = [];
  if (showScale) {
    for (let m = SHAFT_SCALE_STEP_METRES; m <= depth; m += SHAFT_SCALE_STEP_METRES) ticks.push(m);
  }

  return (
    <div
      role="img"
      aria-label={shaftLabel(totalMetres)}
      className={cn("relative w-full max-w-xs", className)}
      style={{ aspectRatio: `${SHAFT_VIEW_WIDTH} / ${height}` }}
    >
      <svg
        viewBox={`0 0 ${SHAFT_VIEW_WIDTH} ${height}`}
        preserveAspectRatio="none"
        className="absolute inset-0 size-full"
        aria-hidden="true"
      >
        <defs>
          {art.map(({ layer }) => (
            <pattern
              key={layer.id}
              id={`${uid}-hatch-${layer.index}`}
              width="8"
              height="8"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(35)"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="8"
                strokeWidth="2"
                stroke={`var(--color-stratum-hatch-${layer.index})`}
              />
            </pattern>
          ))}
        </defs>
        {art.map(({ layer, top, bottom, decorations, edge }) => (
          <g key={layer.id}>
            <rect
              x="0"
              y={top}
              width={SHAFT_VIEW_WIDTH}
              height={bottom - top}
              fill={`var(--color-stratum-${layer.index})`}
            />
            <rect
              x="0"
              y={top}
              width={SHAFT_VIEW_WIDTH}
              height={bottom - top}
              fill={`url(#${uid}-hatch-${layer.index})`}
              opacity="0.55"
            />
            {decorations.map((d) => (
              <polygon
                key={d.key}
                points={Array.from({ length: d.sides }, (_, s) => {
                  const a = ((d.rot + (360 / d.sides) * s) * Math.PI) / 180;
                  return `${d.x + Math.cos(a) * d.r},${d.y + Math.sin(a) * d.r}`;
                }).join(" ")}
                fill={`var(--color-stratum-hatch-${layer.index})`}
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
        <rect
          x={PATH_LEFT}
          y="0"
          width={PATH_RIGHT - PATH_LEFT}
          height={totalMetres * SHAFT_PX_PER_METRE}
          fill="var(--color-background)"
          opacity="0.82"
        />
      </svg>
      {ticks.map((m) => (
        <span
          key={m}
          aria-hidden="true"
          className="absolute left-0 -translate-y-1/2 border-t-3 border-border pr-1 pl-1 font-pixel text-xs leading-none text-foreground"
          style={{ top: `${((m * SHAFT_PX_PER_METRE) / height) * 100}%` }}
        >
          {m} m
        </span>
      ))}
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
