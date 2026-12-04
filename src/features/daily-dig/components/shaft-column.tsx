"use client";

import { Shovel } from "lucide-react";
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { cn } from "~/shared/lib/utils";
import { LAYERS, layerById, layerOf } from "../layers";
import { coverScaleFor, rocksFor } from "./dig-fx";
import {
  CAMERA_STEP_MS,
  HIT_FLASH_MS,
  HIT_SHAKE_MS,
  HIT_SHAKE_PX,
  HIT_STOP_MS,
  LAYER_POP_MS,
  LAYER_SWIPE_MS,
  ROCK_MS,
  RUMBLE_PX,
  RUMBLE_STEP_MS,
  SHAFT_FLOOR_METRES,
  SHAFT_PX_PER_METRE,
  SHAFT_VIEW_WIDTH,
  TOOL_PX,
  TOOL_SHAFT_SHARE,
} from "./motion";
import { HOLE_LEFT, HOLE_WIDTH, Shaft, type ShaftMarker, stratumFill } from "./shaft";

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
  /** How deep the hole is dug right now. During a dig it steps once per strike. */
  metres: number;
  seed: string;
  markers?: readonly ShaftMarker[];
  /** What sits at the dig face; the shovel by default. */
  tool?: ReactNode;
  /** The hit that just landed: shakes the shaft down and back and flashes the dig face. */
  hit?: number;
  /** Build-up of the hit that just landed (R5): scales the shake. 1 by default. */
  power?: number;
  /** Peak shake of the hit that just landed, in px; overrides the build-up scaled default. */
  shakePx?: number;
  /** The held beat before a rare final strike: the shaft trembles until it turns off. */
  rumble?: boolean;
  /** No shake, flash, tremble or layer break; the camera glides gently. */
  reduceMotion?: boolean;
  /** The dig just crossed into this layer: the layer name pops and a crack flashes at the border. */
  popLayer?: boolean;
  /** Drawn at the dig face, beside the tool: "+N m", dirt bits, the tier gem. */
  overlay?: ReactNode;
  /** How long the camera glides to a new dig face. */
  cameraTransitionMs?: number;
  className?: string;
}

/** The layer name tag. It mounts once per layer and pops bigger when `pop` is set. */
function LayerName({ name, pop, still }: { name: string; pop: boolean; still: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pop && !still) {
      ref.current?.animate(
        [{ transform: "scale(1)" }, { transform: "scale(1.25)" }, { transform: "scale(1)" }],
        {
          duration: LAYER_POP_MS,
        },
      );
    }
  }, [pop, still]);
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="absolute top-2 right-2 animate-in fade-in slide-in-from-right-4 motion-reduce:animate-none"
      style={{ animationDuration: `${LAYER_SWIPE_MS}ms` }}
    >
      <LabelTag tilt="left" className="px-3 py-0.5 font-heading text-xl">
        {name}
      </LabelTag>
    </div>
  );
}

/** Jagged crack zigzag across the shaft width, drawn in SVG units. */
const CRACK_POINTS =
  "0,6 22,2 40,9 61,3 79,8 100,2 121,7 142,3 163,9 184,2 205,7 226,3 247,8 268,2 300,6";

/**
 * A layer break (R6): jagged cracks draw across the border and fade, and 6 to 10 rocks in the new
 * layer's colour blast out. It mounts once per border.
 */
function LayerBreak({
  top,
  seed,
  crossing,
  colour,
}: {
  top: number;
  seed: string;
  /** The 1-based index of the layer entered. */
  crossing: number;
  colour: string;
}) {
  const cracks = useRef<SVGSVGElement>(null);
  const rocks = useRef<HTMLDivElement>(null);
  const pieces = useMemo(() => rocksFor(seed, crossing), [seed, crossing]);
  useEffect(() => {
    cracks.current?.animate(
      [
        { transform: "scaleX(0)", opacity: 1 },
        { transform: "scaleX(1)", opacity: 1, offset: 0.4 },
        { transform: "scaleX(1)", opacity: 0 },
      ],
      { duration: LAYER_POP_MS, delay: HIT_STOP_MS, fill: "both" },
    );
    Array.from(rocks.current?.children ?? []).forEach((rock, i) => {
      const r = pieces[i];
      if (!r) return;
      rock.animate(
        [
          { transform: "translate(0px, 0px) rotate(0deg)", opacity: 1 },
          { transform: `translate(${r.dx}px, ${r.dy}px) rotate(${r.rotateDeg}deg)`, opacity: 0 },
        ],
        { duration: ROCK_MS, delay: HIT_STOP_MS, easing: "ease-out", fill: "both" },
      );
    });
  }, [pieces]);
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0" style={{ top }}>
      <svg
        ref={cracks}
        aria-hidden="true"
        viewBox="0 0 300 12"
        preserveAspectRatio="none"
        className="absolute inset-x-0 -top-1.5 h-3 w-full overflow-visible"
        style={{ transformOrigin: "center" }}
      >
        <polyline
          points={CRACK_POINTS}
          fill="none"
          stroke="var(--color-border)"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div ref={rocks} className="absolute left-1/2 top-0 size-0">
        {pieces.map((r, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: rocks are a fixed list for one break
            key={i}
            className="absolute block rounded-[2px] border border-border"
            style={{ left: 0, top: 0, width: r.sizePx, height: r.sizePx, background: colour }}
          />
        ))}
      </div>
    </div>
  );
}

/** The cut-through of the ground with a sky on top, scrolled so the dig face stays in view. */
export function ShaftView({
  metres,
  seed,
  markers = [],
  tool,
  hit,
  power = 1,
  shakePx,
  rumble = false,
  reduceMotion = false,
  popLayer = false,
  overlay,
  cameraTransitionMs = CAMERA_STEP_MS,
  className,
}: ShaftViewProps) {
  const [viewRef, viewHeight] = useHeight();
  const [contentRef, contentWidth] = useWidth();
  // Holds the sky and the ground together, so a shake never opens a gap at the edge (R9).
  const joltRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const scale = contentWidth > 0 ? contentWidth / SHAFT_VIEW_WIDTH : 1;
  // Depth `m` measured from the top of the sky, where the face, tool and effects are placed.
  const metresToPx = (m: number) => SKY_PX + m * SHAFT_PX_PER_METRE * scale;
  const facePx = metresToPx(metres);
  const contentPx = metresToPx(SHAFT_FLOOR_METRES);
  const camera = Math.min(
    Math.max(0, facePx - viewHeight * FACE_AT),
    Math.max(0, contentPx - viewHeight),
  );
  const layer = layerById(layerOf(metres));

  const toolPx = Math.max(TOOL_PX, Math.round((contentWidth || 0) * TOOL_SHAFT_SHARE));
  // The camera glides only once the view is measured, so it never slides in from the top on mount.
  const [glide, setGlide] = useState(false);
  const measured = viewHeight > 0 && contentWidth > 0;
  useEffect(() => {
    if (!measured) return;
    const frame = requestAnimationFrame(() => setGlide(true));
    return () => cancelAnimationFrame(frame);
  }, [measured]);

  useEffect(() => {
    if (!rumble || reduceMotion) return;
    const cover = coverScaleFor(RUMBLE_PX, contentWidth || SHAFT_VIEW_WIDTH);
    const at = (x: number) => ({ transform: `translateX(${x}px) scale(${cover})` });
    const tremble = joltRef.current?.animate([at(0), at(-RUMBLE_PX), at(RUMBLE_PX), at(0)], {
      duration: RUMBLE_STEP_MS,
      iterations: Number.POSITIVE_INFINITY,
    });
    return () => tremble?.cancel();
  }, [rumble, reduceMotion, contentWidth]);

  useEffect(() => {
    if (!hit || reduceMotion) return;
    // Hit-stop first (R1): the shake and flash start after the contact pose is held.
    // Scaled up just enough that the moving edges never uncover the view (R9).
    const amp = shakePx ?? HIT_SHAKE_PX * power;
    const cover = coverScaleFor(amp, contentWidth || SHAFT_VIEW_WIDTH);
    joltRef.current?.animate(
      [
        { transform: `translateY(0px) scale(${cover})` },
        { transform: `translateY(${amp}px) scale(${cover})`, offset: 0.25 },
        { transform: `translateY(0px) scale(${cover})` },
      ],
      { duration: HIT_SHAKE_MS, delay: HIT_STOP_MS, easing: "ease-out" },
    );
    flashRef.current?.animate([{ opacity: 0.85 }, { opacity: 0 }], {
      duration: HIT_FLASH_MS,
      delay: HIT_STOP_MS,
    });
  }, [hit, power, shakePx, reduceMotion, contentWidth]);

  return (
    <div
      ref={viewRef}
      data-shaft-view=""
      className={cn(
        "relative min-h-0 flex-1 overflow-hidden rounded-[8px_12px_8px_14px] border-3 border-border bg-sky-scene",
        className,
      )}
    >
      <div
        ref={contentRef}
        className="absolute inset-x-0 top-0 will-change-transform"
        style={
          {
            transform: `translateY(${-camera}px)`,
            transition: glide ? `transform ${cameraTransitionMs}ms ease-out` : undefined,
            "--dig-tool": `${toolPx}px`,
          } as CSSProperties
        }
      >
        <div ref={joltRef} className="relative">
          <div aria-hidden="true" className="relative bg-sky-scene" style={{ height: SKY_PX }}>
            <span className="absolute top-5 left-8 size-12 rounded-full border-3 border-border bg-mode-daily" />
            <span className="absolute inset-x-0 bottom-0 h-4 border-t-3 border-border bg-hill-front" />
          </div>
          <Shaft
            totalMetres={metres}
            floorMetres={SHAFT_FLOOR_METRES}
            seed={seed}
            showScale
            markers={markers}
            hole={false}
            className="max-w-none"
          />
          {/* The hole is its own box, so a strike never repaints the whole ground. */}
          <div
            aria-hidden="true"
            data-dig-hole=""
            className="absolute border-3 border-t-0 border-border"
            style={{
              left: HOLE_LEFT,
              width: HOLE_WIDTH,
              top: SKY_PX,
              height: facePx - SKY_PX,
              background: "var(--color-hole)",
            }}
          />
          {popLayer && !reduceMotion ? (
            <LayerBreak
              key={layer.id}
              top={metresToPx(layer.fromMetres)}
              seed={seed}
              crossing={LAYERS.indexOf(layer) + 1}
              colour={stratumFill(LAYERS.indexOf(layer) + 1)}
            />
          ) : null}
          <div
            ref={flashRef}
            aria-hidden="true"
            className="pointer-events-none absolute h-3 bg-white opacity-0"
            style={{ left: HOLE_LEFT, width: HOLE_WIDTH, top: facePx - 6 }}
          />
          <div
            aria-hidden="true"
            className="absolute left-1/2 -translate-x-1/2 -translate-y-full text-pumpkin"
            style={{ top: facePx }}
          >
            {tool ?? <Shovel className="size-10 rotate-[135deg]" strokeWidth={2.5} />}
          </div>
          <div aria-hidden="true" className="absolute left-1/2 size-0" style={{ top: facePx }}>
            {overlay}
          </div>
        </div>
      </div>
      <LayerName key={layer.id} name={layer.name} pop={popLayer} still={reduceMotion} />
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
  headerSlot,
  className,
}: {
  metres: number;
  children: ReactNode;
  /** Sits in the title row between "The Shaft" and the depth (the sound button). */
  headerSlot?: ReactNode;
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
        {headerSlot}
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
