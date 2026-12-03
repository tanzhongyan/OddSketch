"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "~/shared/lib/utils";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "../constants";
import { PenEffectLayer } from "../pen-effects/pen-layer";
import { indexBufferToRgba, rasterizeStrokes } from "../raster";
import type { Stroke } from "../types";
import { CanvasFrame, canvasClassName } from "./canvas-frame";

/** Paints any stroke list: a stored drawing, a room viewer's remote strokes or a replay frame. */
export function StaticCanvas({
  strokes,
  fill = false,
  className,
  pen,
}: {
  strokes: readonly Stroke[];
  /** Stretch to the box width instead of a whole-number scale, for small thumbnails. */
  fill?: boolean;
  className?: string;
  /** The pen the drawing was made with; its effect is drawn over the strokes. */
  pen?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [buf] = useState(() => new Uint8Array(CANVAS_WIDTH * CANVAS_HEIGHT));

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const image = ctx.createImageData(CANVAS_WIDTH, CANVAS_HEIGHT);
    indexBufferToRgba(rasterizeStrokes(strokes, buf), image.data);
    ctx.putImageData(image, 0, 0);
  }, [strokes, buf]);

  return (
    <CanvasFrame className={className} fill={fill}>
      {(size) => (
        <>
          {/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: a canvas is not focusable; it is decorative output */}
          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            aria-hidden="true"
            className={cn(canvasClassName)}
            style={{ imageRendering: "pixelated", touchAction: "none", ...size }}
          />
          {pen ? <PenEffectLayer pen={pen} strokes={strokes} /> : null}
        </>
      )}
    </CanvasFrame>
  );
}
