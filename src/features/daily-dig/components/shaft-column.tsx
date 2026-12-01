"use client";

import { Shovel } from "lucide-react";
import { type ReactNode, useCallback, useRef, useState } from "react";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { cn } from "~/shared/lib/utils";
import { LAYERS, layerById, layerOf } from "../layers";
import { LAYER_SWIPE_MS, SHAFT_FLOOR_METRES, SHAFT_PX_PER_METRE, SHAFT_VIEW_WIDTH } from "./motion";
import { Shaft, type ShaftMarker, stratumFill } from "./shaft";

/** Sky and lawn above the first layer, in shaft pixels. */
const SKY_PX = 96;
/** The dig face sits this far down the visible window once the shaft scrolls. */
const FACE_AT = 0.6;

function useHeight(): [(el: HTMLElement | null) => void, number] {
  const [height, setHeight] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLElement | null) => {
    observer.current?.disconnect();
    if (!el) return;
    setHeight(el.clientHeight);
    observer.current = new ResizeObserver(() => setHeight(el.clientHeight));
    observer.current.observe(el);
  }, []);
  return [ref, height];
}

export interface ShaftViewProps {
  /** How deep the hole is dug right now (animates during a dig). */
  metres: number;
  /** The depth the hole reaches once the dig ends; ground between the two stays undug. */
  targetMetres?: number;
  seed: string;
  markers?: readonly ShaftMarker[];
  /** What sits at the dig face; the shovel by default. */
  tool?: ReactNode;
  /** Smooth camera moves for reduced motion. */
  cameraTransitionMs?: number;
  className?: string;
}

/** The cut-through of the ground with a sky on top, scrolled so the dig face stays in view. */
export function ShaftView({
  metres,
  targetMetres = metres,
  seed,
  markers = [],
  tool,
  cameraTransitionMs,
  className,
}: ShaftViewProps) {
  const [viewRef, viewHeight] = useHeight();
  const [contentRef, contentWidth] = useWidth();
  const scale = contentWidth > 0 ? contentWidth / SHAFT_VIEW_WIDTH : 1;
  const facePx = SKY_PX + metres * SHAFT_PX_PER_METRE * scale;
  const contentPx = SKY_PX + SHAFT_FLOOR_METRES * SHAFT_PX_PER_METRE * scale;
  const camera = Math.min(
    Math.max(0, facePx - viewHeight * FACE_AT),
    Math.max(0, contentPx - viewHeight),
  );
  const layer = layerById(layerOf(metres));
  const metresToPx = (m: number) => m * SHAFT_PX_PER_METRE * scale;

  return (
    <div
      ref={viewRef}
      data-shaft-view=""
      style={{ background: stratumFill(9) }}
      className={cn(
        "relative min-h-0 flex-1 overflow-hidden rounded-[8px_12px_8px_14px] border-3 border-border",
        className,
      )}
    >
      <div
        ref={contentRef}
        className="absolute inset-x-0 top-0"
        style={{
          transform: `translateY(${-camera}px)`,
          transition: cameraTransitionMs ? `transform ${cameraTransitionMs}ms ease-out` : undefined,
        }}
      >
        <div aria-hidden="true" className="relative bg-sky-scene" style={{ height: SKY_PX }}>
          <span className="absolute top-5 right-8 size-12 rounded-full border-3 border-border bg-mode-daily" />
          <span className="absolute inset-x-0 bottom-0 h-4 border-t-3 border-border bg-hill-front" />
        </div>
        <div className="relative">
          <Shaft
            totalMetres={targetMetres}
            floorMetres={SHAFT_FLOOR_METRES}
            seed={seed}
            showScale
            markers={markers}
            className="max-w-none"
          />
          {targetMetres > metres ? (
            <div
              aria-hidden="true"
              className="absolute"
              style={{
                left: "30%",
                width: "40%",
                top: metresToPx(metres),
                height: metresToPx(targetMetres - metres) + 2,
                background: stratumFill(LAYERS.indexOf(layer) + 1),
              }}
            />
          ) : null}
          <div
            aria-hidden="true"
            className="absolute left-1/2 -translate-x-1/2 -translate-y-full text-pumpkin"
            style={{ top: metresToPx(metres) }}
          >
            {tool ?? <Shovel className="size-10 rotate-[135deg]" strokeWidth={2.5} />}
          </div>
        </div>
      </div>
      <LabelTag
        key={layer.id}
        tilt="left"
        aria-hidden="true"
        className="absolute top-2 left-2 px-3 py-0.5 font-heading text-xl animate-in fade-in slide-in-from-left-4 motion-reduce:animate-none"
        style={{ animationDuration: `${LAYER_SWIPE_MS}ms` }}
      >
        {layer.name}
      </LabelTag>
    </div>
  );
}

function useWidth(): [(el: HTMLElement | null) => void, number] {
  const [width, setWidth] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLElement | null) => {
    observer.current?.disconnect();
    if (!el) return;
    setWidth(el.clientWidth);
    observer.current = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.current.observe(el);
  }, []);
  return [ref, width];
}

/** "The Shaft" sticker: title, the depth so far and the shaft view. */
export function ShaftColumn({
  metres,
  children,
  className,
}: {
  metres: number;
  children: ReactNode;
  className?: string;
}) {
  return (
    <StickerCard
      role="region"
      aria-label="Dig shaft"
      className={cn("min-h-0 gap-2 px-2.5 py-2.5", className)}
    >
      <div className="flex items-baseline justify-between gap-2 px-1">
        <h2 className="m-0 font-heading text-3xl leading-none">The Shaft</h2>
        <span className="font-pixel text-[26px] leading-none tabular-nums">{metres} m</span>
      </div>
      {children}
    </StickerCard>
  );
}

/** The phone strip that stands in for the shaft while drawing: depth, layer and a layer bar. */
export function DepthStrip({ metres, className }: { metres: number; className?: string }) {
  const layer = layerById(layerOf(metres));
  const last = LAYERS.at(-1)?.fromMetres ?? 1;
  const at = Math.min(100, (metres / (last + 60)) * 100);
  return (
    <StickerCard className={cn("gap-1.5 px-3 py-2", className)}>
      <p className="m-0 text-sm font-bold">
        {metres} m deep · {layer.name}
      </p>
      <div
        aria-hidden="true"
        className="relative flex h-4 overflow-hidden rounded-full border-[2.5px] border-border"
      >
        {LAYERS.map((l, i) => (
          <span key={l.id} className="h-full flex-1" style={{ background: stratumFill(i + 1) }} />
        ))}
        <span
          className="absolute inset-y-0 w-1 bg-foreground ring-2 ring-card"
          style={{ left: `${at}%` }}
        />
      </div>
    </StickerCard>
  );
}
