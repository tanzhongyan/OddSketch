"use client";

import { useEffect, useRef } from "react";
import type { MoveStyle } from "./dig-fx";
import { digToolFor } from "./dig-tools";
import { HIT_STOP_MS, SWING_MS, TOOL_PX } from "./motion";

const MOVES: Record<MoveStyle, Keyframe[]> = {
  scoop: [
    { transform: "rotate(-40deg)" },
    { transform: "rotate(12deg) translateY(4px)" },
    { transform: "rotate(0deg)" },
  ],
  pick: [
    { transform: "rotate(-70deg) translateX(-6px)" },
    { transform: "rotate(25deg) translateX(6px)" },
    { transform: "rotate(0deg)" },
  ],
  drill: [
    { transform: "rotate(0deg)" },
    { transform: "rotate(180deg)" },
    { transform: "rotate(360deg)" },
  ],
  hammer: [
    { transform: "translateY(0)" },
    { transform: "translateY(-3px)" },
    { transform: "translateY(0)" },
    { transform: "translateY(-3px)" },
    { transform: "translateY(0)" },
  ],
  truck: [
    { transform: "translateY(0)" },
    { transform: "translateY(-8px)" },
    { transform: "translateY(0)" },
    { transform: "translateY(-3px)" },
    { transform: "translateY(0)" },
  ],
};

/** The equipped tool at the dig face. Replays its move each time `hit` changes. */
export function DigToolSprite({
  tool,
  style,
  hit,
  reduced = false,
}: {
  tool: { id: string };
  style: MoveStyle;
  /** The hit that just landed; 0 or undefined draws the tool still. */
  hit?: number;
  reduced?: boolean;
}) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!hit || reduced) return;
    // Hit-stop (R1): the contact pose is held for HIT_STOP_MS, then the swing plays out.
    const total = HIT_STOP_MS + SWING_MS;
    const [contact, ...swing] = MOVES[style];
    ref.current?.animate(
      [{ ...contact, offset: 0 }, { ...contact, offset: HIT_STOP_MS / total }, ...swing],
      { duration: total, easing: "ease-out" },
    );
  }, [hit, style, reduced]);
  return (
    <>
      {/* biome-ignore lint/performance/noImgElement: fixed vector art served from /public, animated by ref */}
      <img
        ref={ref}
        src={`/cosmetics/${digToolFor(tool.id).id}.svg`}
        alt=""
        height={TOOL_PX}
        className="block"
        style={{ height: TOOL_PX }}
      />
    </>
  );
}
