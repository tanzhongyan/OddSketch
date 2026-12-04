"use client";

import { useEffect, useRef } from "react";
import type { MoveStyle } from "./dig-fx";
import { hitKeyframes } from "./dig-tool-moves";
import { digToolFor } from "./dig-tools";
import { HIT_STOP_MS, SWING_MS, TOOL_PX } from "./motion";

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
    // Hit-stop (R1): the strike pose is held for HIT_STOP_MS, then the move plays out.
    ref.current?.animate(hitKeyframes(style), {
      duration: HIT_STOP_MS + SWING_MS,
      easing: "ease-out",
    });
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
