"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fitScale } from "../geometry";

/** Measures a container and returns the whole-number scale at which the canvas fits it. */
export function useFitScale(): { containerRef: (el: HTMLElement | null) => void; scale: number } {
  const [scale, setScale] = useState(1);
  const observerRef = useRef<ResizeObserver | null>(null);

  const containerRef = useCallback((el: HTMLElement | null) => {
    observerRef.current?.disconnect();
    observerRef.current = null;
    if (!el) return;
    setScale(fitScale(el.clientWidth, el.clientHeight));
    const observer = new ResizeObserver(() => setScale(fitScale(el.clientWidth, el.clientHeight)));
    observer.observe(el);
    observerRef.current = observer;
  }, []);

  useEffect(() => () => observerRef.current?.disconnect(), []);

  return { containerRef, scale };
}
