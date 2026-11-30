"use client";

import { cn } from "~/shared/lib/utils";
import type { DrawingController } from "../hooks/use-drawing-canvas";
import { CanvasFrame, canvasClassName } from "./canvas-frame";

/** The paper the player draws on. All state and input handling comes from the controller. */
export function DrawingCanvas({
  controller,
  className,
}: {
  controller: DrawingController;
  className?: string;
}) {
  const { style, ...canvasProps } = controller.canvasProps;
  return (
    <CanvasFrame className={className}>
      {(size) => (
        <canvas
          {...canvasProps}
          className={cn(
            canvasClassName,
            controller.disabled ? "cursor-not-allowed" : "cursor-crosshair",
          )}
          style={{ ...style, ...size }}
        />
      )}
    </CanvasFrame>
  );
}
