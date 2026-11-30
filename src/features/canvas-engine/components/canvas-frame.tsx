"use client";

import type { ReactNode } from "react";
import { cn } from "~/shared/lib/utils";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "../constants";
import { useFitScale } from "../hooks/use-fit-scale";

export const canvasClassName = "block bg-card ring-3 ring-border";

/**
 * A 4:3 box that centres the canvas and passes it the whole-number scale that fits. The caller's
 * `className` can size the box; by default it fills its parent's width.
 */
export function CanvasFrame({
  className,
  children,
}: {
  className?: string;
  children: (size: { width: number; height: number }) => ReactNode;
}) {
  const { containerRef, scale } = useFitScale();
  return (
    <div
      ref={containerRef}
      className={cn("flex aspect-[4/3] w-full items-center justify-center", className)}
    >
      {children({ width: CANVAS_WIDTH * scale, height: CANVAS_HEIGHT * scale })}
    </div>
  );
}
