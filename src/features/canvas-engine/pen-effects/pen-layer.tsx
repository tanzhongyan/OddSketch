"use client";

import { useEffect, useRef } from "react";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "../constants";
import type { Stroke } from "../types";
import { penMarks } from "./pen-effects";

/**
 * A transparent layer over a drawing that paints the pen's dots. It covers the base canvas
 * exactly and takes no pointer events, so drawing still reaches the base canvas.
 */
export function PenEffectLayer({ pen, strokes }: { pen: string; strokes: readonly Stroke[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    for (const mark of penMarks(pen, strokes)) {
      ctx.globalAlpha = mark.alpha;
      ctx.fillStyle = mark.colour;
      ctx.beginPath();
      ctx.arc(mark.x, mark.y, mark.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }, [pen, strokes]);

  return (
    // biome-ignore lint/a11y/noAriaHiddenOnFocusable: a canvas is not focusable; it is decorative output
    <canvas
      ref={canvasRef}
      width={CANVAS_WIDTH}
      height={CANVAS_HEIGHT}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={{ width: "100%", height: "100%", imageRendering: "pixelated" }}
    />
  );
}
