"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "../constants";
import { fitScale } from "../geometry";

/** The exact scale that fits, never below half size. Unrounded, so the board reaches the full box. */
function looseScale(width: number, height: number): number {
  const fit = Math.min(width / CANVAS_WIDTH, height / CANVAS_HEIGHT);
  return Number.isFinite(fit) ? Math.max(0.5, fit) : 1;
}

/**
 * Measures a container and returns the scale at which the canvas fits it, after taking `insetPx`
 * (a frame around the canvas) off both sides. `whole` keeps the scale a whole number.
 */
export function useFitScale(
  insetPx = 0,
  whole = true,
): {
  containerRef: (el: HTMLElement | null) => void;
  scale: number;
} {
  const [scale, setScale] = useState(1);
  const observerRef = useRef<ResizeObserver | null>(null);

  const containerRef = useCallback(
    (el: HTMLElement | null) => {
      observerRef.current?.disconnect();
      observerRef.current = null;
      if (!el) return;
      const pick = whole ? fitScale : looseScale;
      const measure = () => setScale(pick(el.clientWidth - insetPx, el.clientHeight - insetPx));
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      observerRef.current = observer;
    },
    [insetPx, whole],
  );

  useEffect(() => () => observerRef.current?.disconnect(), []);

  return { containerRef, scale };
}
