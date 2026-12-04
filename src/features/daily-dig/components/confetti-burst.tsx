"use client";

import { type CSSProperties, type RefObject, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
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

/** Time for a bit to reach its peak. About 8% of CONFETTI_MS. */
const BURST_MS = 128;
const FALL_PX = 190;
const RING_MS = 400;
const RING_PX = 120;

// Bits burst out to (--dx, --dy), then fall and fade. Ring grows from its centre and fades.
const KEYFRAMES = `@keyframes dig-confetti-burst {
  from { transform: translate(0, 0); }
  to { transform: translate(var(--dx), var(--dy)); }
}
@keyframes dig-confetti-fall {
  from { transform: translateY(0) rotate(0deg); opacity: 1; }
  to { transform: translateY(${FALL_PX}px) rotate(var(--rot)); opacity: 0; }
}
@keyframes dig-confetti-ring {
  from { transform: translate(-50%, -50%) scale(0.1); opacity: 1; }
  to { transform: translate(-50%, -50%) scale(1.6); opacity: 0; }
}`;

type Origin = { left: number | string; top: number | string };
type Layout = {
  /** False when no anchor was measured: bits then burst from the in-column point. */
  anchored: boolean;
  origin: Origin;
  spread: number;
  vw: number;
  vh: number;
} | null;

/** Measures the anchor and the viewport once, when play turns on. Renders nothing under reduced motion. */
function useBurstLayout(play: boolean, anchor?: RefObject<HTMLElement | null>): Layout {
  const [layout, setLayout] = useState<Layout>(null);
  useEffect(() => {
    if (!play || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setLayout(null);
      return;
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const spread = vw >= 700 ? 300 : 150;
    const rect = anchor?.current?.getBoundingClientRect();
    setLayout(
      rect
        ? {
            anchored: true,
            origin: { left: rect.left + rect.width / 2, top: rect.top + rect.height / 2 },
            spread,
            vw,
            vh,
          }
        : { anchored: false, origin: { left: "50%", top: "3.5rem" }, spread, vw, vh },
    );
  }, [play, anchor]);
  return layout;
}

/**
 * Confetti from the total. Decorative: never takes a tap, and is hidden from assistive tech.
 * With `anchor`, it bursts from that element's centre on a fixed full-screen layer, with
 * two cannons from the bottom corners when `big`. Without it, it bursts from the top of its
 * own column, as before. Renders nothing unless `play` is set.
 */
export function ConfettiBurst({
  seed,
  count,
  play,
  big = false,
  anchor,
}: {
  seed: string;
  count: number;
  play: boolean;
  big?: boolean;
  anchor?: RefObject<HTMLElement | null>;
}) {
  const layout = useBurstLayout(play, anchor);
  const spread = layout?.spread ?? 0;
  const bits = useMemo(() => {
    const all = confettiFor(seed, count, { spreadPx: spread, big });
    // Cannons need the viewport corners, so they only exist on the anchored layer.
    return layout?.anchored ? all : all.filter((b) => !b.wave.startsWith("cannon"));
  }, [seed, count, spread, big, layout?.anchored]);

  if (!layout) return null;

  const layer = (
    <div
      aria-hidden="true"
      className={
        layout.anchored
          ? "pointer-events-none fixed inset-0 z-50 overflow-hidden"
          : "pointer-events-none absolute inset-0 overflow-hidden"
      }
    >
      <style>{KEYFRAMES}</style>
      <span
        className="absolute rounded-full border-2 border-[var(--color-tier-4)]"
        style={
          {
            left: layout.origin.left,
            top: layout.origin.top,
            width: RING_PX,
            height: RING_PX,
            animation: `dig-confetti-ring ${RING_MS}ms ease-out both`,
          } as CSSProperties
        }
      />
      {bits.map((bit, i) => {
        const from =
          bit.wave === "cannon-left"
            ? { left: 0, top: layout.vh }
            : bit.wave === "cannon-right"
              ? { left: layout.vw, top: layout.vh }
              : layout.origin;
        return (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: bits are fixed for a seed and never reorder
            key={i}
            className="absolute"
            style={
              {
                left: from.left,
                top: from.top,
                marginLeft: -bit.widthPx / 2,
                marginTop: -bit.heightPx / 2,
              } as CSSProperties
            }
          >
            <span
              className="block"
              style={
                {
                  animation: `dig-confetti-burst ${BURST_MS}ms cubic-bezier(0.2, 0.7, 0.3, 1) ${bit.delayMs}ms both`,
                  "--dx": `${bit.dx}px`,
                  "--dy": `${bit.dy}px`,
                } as CSSProperties
              }
            >
              <span
                className="block border-[1.5px] border-border"
                style={
                  {
                    width: bit.widthPx,
                    height: bit.heightPx,
                    background: COLOURS[bit.colourIndex],
                    borderRadius: bit.strip ? 1 : 2,
                    animation: `dig-confetti-fall ${CONFETTI_MS - bit.delayMs - BURST_MS}ms ease-in ${bit.delayMs + BURST_MS}ms both`,
                    "--rot": `${bit.rotateDeg}deg`,
                  } as CSSProperties
                }
              />
            </span>
          </span>
        );
      })}
    </div>
  );
  return layout.anchored ? createPortal(layer, document.body) : layer;
}
