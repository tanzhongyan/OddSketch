"use client";

import { useEffect, useMemo, useRef } from "react";
import { crumbsFor } from "./dig-fx";
import { CRUMB_MS } from "./motion";

/** Dirt bits that fly out of the dig face on one hit and fade. Nothing when reduced or no hit. */
export function DigCrumbs({
  seed,
  hit,
  colour,
  reduced,
}: {
  seed: string;
  hit: number;
  colour: string;
  reduced: boolean;
}) {
  const crumbs = useMemo(() => (hit && !reduced ? crumbsFor(seed, hit) : []), [seed, hit, reduced]);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const parts = Array.from(ref.current?.children ?? []);
    crumbs.forEach((c, i) => {
      parts[i]?.animate(
        [
          { transform: "translate(0px, 0px) rotate(0deg)", opacity: 1 },
          { transform: `translate(${c.dx}px, ${c.dy}px) rotate(${c.rotateDeg}deg)`, opacity: 0 },
        ],
        { duration: CRUMB_MS, easing: "ease-out", fill: "forwards" },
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
          className="absolute block rounded-[2px] border border-border"
          style={{ width: c.sizePx, height: c.sizePx, background: colour }}
        />
      ))}
    </div>
  );
}
