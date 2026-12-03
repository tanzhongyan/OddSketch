"use client";

import { type CSSProperties, useMemo } from "react";
import { confettiFor } from "./confetti";
import { CONFETTI_MS } from "./summary-motion";

// Written out in full so the theme variables are emitted (see shaft.tsx).
const COLOURS = [
  "var(--color-tier-1)",
  "var(--color-tier-2)",
  "var(--color-tier-3)",
  "var(--color-tier-4)",
  "var(--color-tier-5)",
  "var(--color-tier-6)",
] as const;

// Each bit bursts out to (dx, dy), then falls past the bottom of its box and fades.
const KEYFRAMES = `@keyframes dig-confetti {
  0% { transform: translate(0, 0) rotate(0deg); opacity: 1; }
  35% { transform: translate(var(--dx), var(--dy)) rotate(calc(var(--rot) / 2)); }
  100% { transform: translate(calc(var(--dx) * 1.2), 520px) rotate(var(--rot)); opacity: 0; }
}`;

/**
 * Confetti bits thrown from the total. Decorative: it clips to its box and never takes a tap.
 * Renders nothing unless `play` is set.
 */
export function ConfettiBurst({
  seed,
  count,
  play,
}: {
  seed: string;
  count: number;
  play: boolean;
}) {
  const bits = useMemo(() => confettiFor(seed, count), [seed, count]);
  if (!play) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <style>{KEYFRAMES}</style>
      {bits.map((bit, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: bits are fixed for a seed and never reorder
          key={i}
          className="absolute top-14 left-1/2 size-2.5 rounded-[2px] border-[1.5px] border-border"
          style={
            {
              background: COLOURS[bit.colourIndex],
              animation: `dig-confetti ${CONFETTI_MS - bit.delayMs}ms ease-in ${bit.delayMs}ms both`,
              "--dx": `${bit.dx}px`,
              "--dy": `${bit.dy}px`,
              "--rot": `${bit.rotateDeg}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
