"use client";

import { useEffect, useRef } from "react";
import type { MoveStyle } from "./dig-fx";
import { hitKeyframes, WIND_UP } from "./dig-tool-moves";
import { digToolFor } from "./dig-tools";
import { FINALE_SLOW_FACTOR, HIT_STOP_MS, SWING_MS, TOOL_PX } from "./motion";

/**
 * The equipped tool at the dig face. Replays its move each time `hit` changes. Its size follows
 * the shaft view (`--dig-tool`), and falls back to `TOOL_PX` elsewhere.
 */
export function DigToolSprite({
  tool,
  style,
  hit,
  reduced = false,
  windUpMs = 0,
  slow = false,
}: {
  tool: { id: string };
  style: MoveStyle;
  /** The hit that just landed; 0 or undefined draws the tool still. */
  hit?: number;
  reduced?: boolean;
  /** Raises the tool and holds it trembling for this long before a rare final strike. */
  windUpMs?: number;
  /** Plays the next hit in slow motion (the Moonstone finale). */
  slow?: boolean;
}) {
  const ref = useRef<HTMLImageElement>(null);
  const windUp = useRef<Animation | null>(null);
  const still = !hit;
  useEffect(() => {
    if (!windUpMs || reduced || still) return;
    const anim = ref.current?.animate(WIND_UP, { duration: windUpMs, fill: "forwards" }) ?? null;
    windUp.current = anim;
    return () => anim?.cancel();
  }, [windUpMs, reduced, still]);
  // `slow` turns on in the same render as the final hit, so it never replays a hit on its own.
  useEffect(() => {
    if (!hit || reduced) return;
    windUp.current?.cancel();
    windUp.current = null;
    // Hit-stop (R1): the strike pose is held for HIT_STOP_MS, then the move plays out.
    ref.current?.animate(hitKeyframes(style), {
      duration: (HIT_STOP_MS + SWING_MS) * (slow ? FINALE_SLOW_FACTOR : 1),
      easing: "ease-out",
    });
  }, [hit, style, reduced, slow]);
  return (
    <>
      {/* biome-ignore lint/performance/noImgElement: fixed vector art served from /public, animated by ref */}
      <img
        ref={ref}
        src={`/cosmetics/${digToolFor(tool.id).id}.svg`}
        alt=""
        height={TOOL_PX}
        className="block"
        style={{ height: `var(--dig-tool, ${TOOL_PX}px)`, width: "auto" }}
      />
    </>
  );
}
