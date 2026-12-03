"use client";

import type { ReactNode } from "react";
import { cn } from "~/shared/lib/utils";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "../constants";
import { useFitScale } from "../hooks/use-fit-scale";

export const canvasClassName = "block bg-card";

/** The paper sticker around a canvas: 3 px outline, uneven corners and a hard offset shadow. */
const frameClassName =
  "relative overflow-hidden rounded-[6px_10px_6px_12px] border-3 border-border bg-card leading-none shadow-[4px_5px_0_var(--color-shadow)]";

/** Outline on both sides plus the shadow offset, so the framed canvas still fits its box. */
const FRAME_INSET_PX = 11;

/**
 * A 4:3 box that centres the canvas in its paper frame and passes it the scale that fits. With `fill`, the canvas stretches to the box width instead, for thumbnails smaller than
 * the logical size. The caller's `className` can size the box; by default it fills its parent.
 */
export function CanvasFrame({
  className,
  fill = false,
  whole = true,
  children,
}: {
  className?: string;
  fill?: boolean;
  /** Keep the scale a whole number (crisp pixels); off lets the canvas use all the room. */
  whole?: boolean;
  children: (size: { width: number | string; height: number | string }) => ReactNode;
}) {
  const { containerRef, scale } = useFitScale(FRAME_INSET_PX, whole);
  if (fill) {
    return (
      <div className={cn("w-full", frameClassName, className)}>
        {children({ width: "100%", height: "auto" })}
      </div>
    );
  }
  return (
    <div
      ref={containerRef}
      className={cn("flex aspect-[4/3] w-full items-center justify-center", className)}
    >
      <div className={frameClassName}>
        {children({ width: CANVAS_WIDTH * scale, height: CANVAS_HEIGHT * scale })}
      </div>
    </div>
  );
}
