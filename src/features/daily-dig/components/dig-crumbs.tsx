"use client";

import { useEffect, useMemo, useRef } from "react";
import { crumbsFor } from "./dig-fx";
import { CRUMB_MS, HIT_STOP_MS, PUFF_MS } from "./motion";

/**
 * Dirt crumbs that fly up from the dig face, arc and fall while fading (R3). The outer element
 * carries the sideways move and the fade; the inner element carries the up-then-down arc.
 * Nothing when reduced or no hit.
 */
export function DigCrumbs({
  seed,
  hit,
  power,
  colour,
  reduced,
}: {
  seed: string;
  hit: number;
  /** Build-up for this hit (R5); more and wider crumbs at a higher power. */
  power: number;
  colour: string;
  reduced: boolean;
}) {
  const crumbs = useMemo(
    () => (hit && !reduced ? crumbsFor(seed, hit, power) : []),
    [seed, hit, power, reduced],
  );
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const outers = Array.from(ref.current?.children ?? []);
    crumbs.forEach((c, i) => {
      const outer = outers[i];
      const inner = outer?.firstElementChild;
      outer?.animate(
        [
          { transform: "translate(0px, 0px) rotate(0deg)", opacity: 1 },
          { transform: `translate(${c.dx}px, 0px) rotate(${c.rotateDeg}deg)`, opacity: 0 },
        ],
        { duration: CRUMB_MS, delay: HIT_STOP_MS, easing: "linear", fill: "both" },
      );
      inner?.animate(
        [
          { transform: "translateY(0px)", offset: 0, easing: "ease-out" },
          { transform: `translateY(${c.apexY}px)`, offset: 0.35, easing: "ease-in" },
          { transform: `translateY(${c.fallY}px)`, offset: 1 },
        ],
        { duration: CRUMB_MS, delay: HIT_STOP_MS, fill: "both" },
      );
    });
  }, [crumbs]);
  if (crumbs.length === 0) return null;
  return (
    <div
      key={hit}
      ref={ref}
      data-dig-crumbs=""
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0"
    >
      {crumbs.map((c, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: crumbs are a fixed list for one hit
          key={i}
          className="absolute left-0 top-0 block"
        >
          <span
            className="absolute block rounded-[2px] border border-border"
            style={{ width: c.sizePx, height: c.sizePx, background: colour }}
          />
        </span>
      ))}
    </div>
  );
}

/**
 * One light ring and three dust clouds that roll out sideways at the dig face (R4). Gone within
 * `PUFF_MS`. Nothing when reduced or no hit.
 */
export function DigPuff({ hit, reduced }: { hit: number; reduced: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!hit || reduced) return;
    const [ring, ...clouds] = Array.from(ref.current?.children ?? []) as HTMLElement[];
    ring?.animate(
      [
        { transform: "translate(-50%, -50%) scale(0.3)", opacity: 0.8 },
        { transform: "translate(-50%, -50%) scale(1.6)", opacity: 0 },
      ],
      { duration: PUFF_MS, delay: HIT_STOP_MS, easing: "ease-out", fill: "both" },
    );
    clouds.forEach((cloud, i) => {
      const side = i === 1 ? 0 : i === 0 ? -1 : 1;
      cloud.animate(
        [
          { transform: "translate(-50%, -50%) scale(0.4)", opacity: 0.9 },
          {
            transform: `translate(calc(-50% + ${side * 36}px), -50%) scale(1.2)`,
            opacity: 0,
          },
        ],
        { duration: PUFF_MS, delay: HIT_STOP_MS, easing: "ease-out", fill: "both" },
      );
    });
  }, [hit, reduced]);
  if (!hit || reduced) return null;
  return (
    <div
      key={hit}
      ref={ref}
      data-dig-puff=""
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0"
    >
      <span className="absolute left-0 top-0 block size-10 rounded-full border-2 border-white/80" />
      <span className="absolute left-0 top-0 block size-5 rounded-full bg-white/70" />
      <span className="absolute left-0 top-0 block size-5 rounded-full bg-white/70" />
      <span className="absolute left-0 top-0 block size-4 rounded-full bg-white/70" />
    </div>
  );
}
