"use client";

import { cn } from "~/shared/lib/utils";
import type { DrawingController } from "../hooks/use-drawing-canvas";
import { PenEffectLayer } from "../pen-effects/pen-layer";
import { CanvasFrame, canvasClassName } from "./canvas-frame";

/**
 * The paper the player draws on, scaled to all the room its box gives it. All state and input
 * handling comes from the controller.
 */
export function DrawingCanvas({
  controller,
  className,
  pen,
}: {
  controller: DrawingController;
  className?: string;
  /** The equipped pen; its effect is drawn over the strokes and takes no pointer input. */
  pen?: string;
}) {
  const { style, ...canvasProps } = controller.canvasProps;
  return (
    <CanvasFrame className={className} whole={false}>
      {(size) => (
        <>
          <canvas
            {...canvasProps}
            className={cn(
              canvasClassName,
              controller.disabled ? "cursor-not-allowed" : "cursor-crosshair",
            )}
            style={{ ...style, ...size }}
          />
          {pen ? <PenEffectLayer pen={pen} strokes={controller.strokes} /> : null}
        </>
      )}
    </CanvasFrame>
  );
}
