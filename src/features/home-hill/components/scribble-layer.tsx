"use client";

import { useEffect, useRef } from "react";
import {
  addStroke,
  canStart,
  rasterize,
  SCRIBBLE_COLOURS,
  SCRIBBLE_PIXEL,
  type Stroke,
  strokeAlpha,
} from "../scribble";

/** How far a touch must travel before it counts as a sideways drag or a scroll. */
const TOUCH_SLOP_PX = 8;

interface PendingTouch {
  id: number;
  clientX: number;
  clientY: number;
  at: [number, number];
}

function pagePoint(event: PointerEvent): [number, number] {
  return [
    (event.clientX + window.scrollX) / SCRIBBLE_PIXEL,
    (event.clientY + window.scrollY) / SCRIBBLE_PIXEL,
  ];
}

function pageScrolls(): boolean {
  return document.documentElement.scrollHeight > window.innerHeight + 2;
}

/**
 * The home page's crayon layer: drag on bare paper to scribble, and each stroke fades after
 * 12 seconds. Its parent is the paper root, which takes the touch-action that decides whether a
 * touch drag scrolls or draws.
 */
export function ScribbleLayer() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    const root = canvas?.parentElement;
    const scratch = document.createElement("canvas");
    const scratchCtx = scratch.getContext("2d");
    if (!canvas || !ctx || !root || !scratchCtx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const colourOf = new WeakMap<Stroke, string>();
    let strokes: Stroke[] = [];
    let current: Stroke | null = null;
    let pointerId: number | null = null;
    let pending: PendingTouch | null = null;
    let nextColour = 0;
    let frame = 0;

    const paint = (now: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      strokes = strokes.filter((s) => s === current || strokeAlpha(s, now, reduced.matches) > 0);
      const offsetX = Math.round(window.scrollX / SCRIBBLE_PIXEL);
      const offsetY = Math.round(window.scrollY / SCRIBBLE_PIXEL);
      for (const stroke of strokes) {
        const alpha = stroke === current ? 1 : strokeAlpha(stroke, now, reduced.matches);
        // Overlapping squares would stack a fading alpha back to opaque, so a fading stroke is
        // drawn whole on the scratch canvas and laid down once at its alpha.
        const target = alpha < 1 ? scratchCtx : ctx;
        if (alpha < 1) scratchCtx.clearRect(0, 0, scratch.width, scratch.height);
        target.fillStyle = colourOf.get(stroke) ?? "currentColor";
        for (const [x, y] of rasterize(stroke, offsetX, offsetY))
          target.fillRect(x - 1, y - 1, 3, 3);
        if (alpha < 1) {
          ctx.globalAlpha = alpha;
          ctx.drawImage(scratch, 0, 0);
          ctx.globalAlpha = 1;
        }
      }
      // An empty canvas still costs a repaint of the page on every scroll in WebKit, so it is
      // hidden while there is nothing on it.
      canvas.style.visibility = strokes.length > 0 ? "visible" : "hidden";
      frame = strokes.length > 0 ? requestAnimationFrame(paint) : 0;
    };
    const kick = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    // With no strokes the canvas is clear and hidden, so scrolling has nothing to move.
    const onScroll = () => {
      if (strokes.length > 0) kick();
    };

    const fitTouch = () => {
      root.style.touchAction = pageScrolls() ? "pan-y" : "none";
    };
    const resize = () => {
      canvas.width = Math.ceil(window.innerWidth / SCRIBBLE_PIXEL);
      canvas.height = Math.ceil(window.innerHeight / SCRIBBLE_PIXEL);
      scratch.width = canvas.width;
      scratch.height = canvas.height;
      canvas.style.width = `${canvas.width * SCRIBBLE_PIXEL}px`;
      canvas.style.height = `${canvas.height * SCRIBBLE_PIXEL}px`;
      fitTouch();
      kick();
    };

    const begin = (id: number, at: [number, number]) => {
      const colour = (nextColour++ % SCRIBBLE_COLOURS) as Stroke["colour"];
      const stroke: Stroke = { colour, points: [at], lastAt: performance.now() };
      const value = getComputedStyle(document.documentElement)
        .getPropertyValue(`--scribble-${colour + 1}`)
        .trim();
      colourOf.set(stroke, value);
      strokes = addStroke(strokes, stroke);
      current = stroke;
      pointerId = id;
      kick();
    };

    const onDown = (event: PointerEvent) => {
      if (pointerId !== null || !(event.target instanceof Element)) return;
      if (event.pointerType !== "touch" && event.button !== 0) return;
      if (!canStart(event.target)) return;
      if (event.pointerType === "touch" && pageScrolls()) {
        pending = {
          id: event.pointerId,
          clientX: event.clientX,
          clientY: event.clientY,
          at: pagePoint(event),
        };
        return;
      }
      event.preventDefault();
      begin(event.pointerId, pagePoint(event));
    };

    const onMove = (event: PointerEvent) => {
      if (pending && event.pointerId === pending.id) {
        const dx = event.clientX - pending.clientX;
        const dy = event.clientY - pending.clientY;
        if (Math.hypot(dx, dy) < TOUCH_SLOP_PX) return;
        const sideways = Math.abs(dx) > Math.abs(dy);
        const start = pending.at;
        pending = null;
        if (!sideways) return;
        begin(event.pointerId, start);
      }
      if (event.pointerId !== pointerId || !current) return;
      current.points.push(pagePoint(event));
      current.lastAt = performance.now();
    };

    const onEnd = (event: PointerEvent) => {
      if (pending?.id === event.pointerId) pending = null;
      if (event.pointerId !== pointerId) return;
      if (current) current.lastAt = performance.now();
      current = null;
      pointerId = null;
    };

    resize();
    const layout = new ResizeObserver(fitTouch);
    layout.observe(root);
    root.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(frame);
      layout.disconnect();
      root.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", resize);
      root.style.touchAction = "";
      strokes = [];
    };
  }, []);

  return (
    // biome-ignore lint/a11y/noAriaHiddenOnFocusable: a canvas with no tabindex never takes focus
    <canvas
      ref={ref}
      aria-hidden="true"
      data-scribble-layer=""
      className="pointer-events-none fixed top-0 left-0 z-0 [image-rendering:pixelated] print:hidden"
    />
  );
}
