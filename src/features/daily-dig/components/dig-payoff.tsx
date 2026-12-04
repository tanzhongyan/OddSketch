"use client";

import { useEffect, useRef } from "react";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import { cn } from "~/shared/lib/utils";
import type { Tier } from "../run/model";
import { FINALE_FLASH_MS, REVEAL_MS } from "./motion";
import { tierDot } from "./tier-badge";

// The rarity payoff drawn over the shaft. Every animation here moves only transform and opacity.

/** The line held up during a rare dig's build-up beat. Text, so reduced motion keeps it. */
export function BuildUpLine({ text, reduced }: { text: string; reduced: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-2 bottom-3 flex justify-center"
    >
      <LabelTag
        tilt="right"
        className={cn(
          "px-3 py-1 text-center font-heading text-xl leading-tight",
          reduced ? "animate-in fade-in" : "animate-in fade-in zoom-in-75",
        )}
      >
        {text}
      </LabelTag>
    </div>
  );
}

/** The big line when a find of tier 3 or higher lands, with the depth and the layer reached. */
export function CheerStamp({
  tier,
  cheer,
  detail,
  finale,
  reduced,
}: {
  tier: Tier;
  cheer: string;
  detail: string;
  finale: boolean;
  reduced: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-2 top-[18%] z-10 flex justify-center"
    >
      <LabelTag
        tilt="left"
        className={cn(
          "flex flex-col items-center gap-0.5 px-4 py-2 text-center",
          reduced ? "animate-in fade-in" : "animate-in fade-in zoom-in-50 spin-in-6",
        )}
        style={{ animationDuration: `${Math.round(REVEAL_MS[tier] / 3)}ms` }}
      >
        <span
          className={cn(
            "flex items-center gap-2 font-heading leading-none",
            finale ? "text-5xl" : "text-3xl",
          )}
        >
          <span
            className={cn("size-4 rotate-45 rounded-[3px] border-2 border-border", tierDot[tier])}
          />
          {cheer}
        </span>
        <span className="font-pixel text-lg leading-none">{detail}</span>
      </LabelTag>
    </div>
  );
}

/** The rarest tier's own moment: the shaft fills with moonlight and a giant gem flashes through. */
export function FinaleFlash() {
  const glow = useRef<HTMLDivElement>(null);
  const gem = useRef<HTMLDivElement>(null);
  useEffect(() => {
    glow.current?.animate([{ opacity: 0 }, { opacity: 0.85, offset: 0.2 }, { opacity: 0 }], {
      duration: FINALE_FLASH_MS,
      easing: "ease-out",
      fill: "both",
    });
    gem.current?.animate(
      [
        { transform: "rotate(45deg) scale(0.2)", opacity: 1 },
        { transform: "rotate(45deg) scale(1)", opacity: 1, offset: 0.35 },
        { transform: "rotate(45deg) scale(2.2)", opacity: 0 },
      ],
      { duration: FINALE_FLASH_MS, easing: "ease-out", fill: "both" },
    );
  }, []);
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      <div
        ref={glow}
        className="absolute inset-0 opacity-0"
        style={{
          background:
            "radial-gradient(circle at 50% 60%, white 0%, var(--color-tier-6) 45%, transparent 80%)",
        }}
      />
      <div className="absolute top-[60%] left-1/2 size-0">
        <div
          ref={gem}
          className="absolute -top-14 -left-14 size-28 rounded-[10px] border-4 border-border bg-tier-6 opacity-0"
        />
      </div>
    </div>
  );
}

/** Moonlight pulsing up from under the dig face while the Moonstone build-up holds. */
export function FinaleGlow({ ms }: { ms: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    ref.current?.animate([{ opacity: 0.1 }, { opacity: 0.8 }, { opacity: 0.3 }, { opacity: 1 }], {
      duration: ms,
      fill: "forwards",
    });
  }, [ms]);
  return (
    <span
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute top-2 -left-20 h-32 w-40 opacity-0"
      style={{ background: "radial-gradient(closest-side, var(--color-tier-6), transparent)" }}
    />
  );
}
