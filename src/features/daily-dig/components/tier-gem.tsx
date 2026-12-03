"use client";

import { useEffect, useRef } from "react";
import { cn } from "~/shared/lib/utils";
import type { Tier } from "../run/model";
import { GEM_SPARKS, REVEAL_MS } from "./motion";
import { tierDot } from "./tier-badge";

/** Spark flight distance in px from the gem's centre. */
const SPARK_PX = 28;
const GEM_BURST_MS = 300;
const SPARK_MS = 500;

/**
 * The tier's gem at the dig face: it bursts out with a ring of sparks and a glow that lasts
 * `REVEAL_MS[tier]`. Reduced motion (or a skipped dig) only fades it in.
 */
export function TierGem({ tier, reduced }: { tier: Tier; reduced: boolean }) {
  const gem = useRef<HTMLDivElement>(null);
  const glow = useRef<HTMLSpanElement>(null);
  const sparks = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduced) return;
    gem.current?.animate(
      [{ transform: "scale(0)" }, { transform: "scale(1.2)" }, { transform: "scale(1)" }],
      { duration: GEM_BURST_MS, easing: "ease-out" },
    );
    glow.current?.animate([{ opacity: 0.9 }, { opacity: 0.3 }], {
      duration: REVEAL_MS[tier],
      fill: "forwards",
    });
    Array.from(sparks.current?.children ?? []).forEach((spark, i) => {
      const angle = (i / GEM_SPARKS) * 2 * Math.PI;
      const x = Math.cos(angle) * SPARK_PX;
      const y = Math.sin(angle) * SPARK_PX;
      spark.animate(
        [
          { transform: "translate(0px, 0px)", opacity: 1 },
          { transform: `translate(${x}px, ${y}px)`, opacity: 0 },
        ],
        { duration: SPARK_MS, easing: "ease-out", fill: "forwards" },
      );
    });
  }, [tier, reduced]);

  return (
    <div
      data-dig-gem=""
      className={cn(
        "pointer-events-none absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2",
        reduced && "animate-in fade-in",
      )}
      style={reduced ? { animationDuration: `${REVEAL_MS[tier]}ms` } : undefined}
    >
      <span
        ref={glow}
        aria-hidden="true"
        className={cn("absolute -inset-3 rounded-full blur-md", tierDot[tier])}
      />
      <div
        ref={gem}
        aria-hidden="true"
        className={cn(
          "relative size-6 rotate-45 rounded-[3px] border-[2.5px] border-border",
          tierDot[tier],
        )}
      />
      <div ref={sparks} aria-hidden="true" className="absolute top-0 left-0">
        {Array.from({ length: GEM_SPARKS }, (_, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: sparks are a fixed ring
            key={i}
            className={cn(
              "absolute -top-[3px] -left-[3px] block size-1.5 rounded-full",
              tierDot[tier],
            )}
          />
        ))}
      </div>
    </div>
  );
}
