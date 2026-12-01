"use client";

import {
  type ComponentProps,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "../constants";
import { pointToLogical } from "../geometry";
import { createOpBatcher, type OpBatcher } from "../live/batcher";
import { indexBufferToRgba, rasterizeStroke, rasterizeStrokes } from "../raster";
import { DrawingRecorder } from "../recorder";
import type { ShortcutAction } from "../shortcuts";
import {
  initialToolState,
  selectColor,
  selectSize,
  selectTool,
  strokeColor,
  type ToolState,
} from "../tool-state";
import type {
  CanvasOp,
  Drawing,
  LimitHit,
  PaletteIndex,
  PenSize,
  Point,
  Stroke,
  Tool,
} from "../types";
import { useShortcuts } from "./use-shortcuts";

/** A live read-only view of the drawing, for a recognizer that polls it. */
export type DrawingSource = {
  /** Increases on every change, including each point added mid-stroke. */
  version(): number;
  /** True while no ink stroke (any colour but 0, the eraser) holds a point. */
  isEmpty(): boolean;
  /** The recorder's live stroke list, not a copy; read it when a run starts. */
  strokes(): readonly Stroke[];
};

export type DrawingController = {
  /** Spread onto a `<canvas>`: ref, size, pointer handlers and `touch-action: none`. */
  canvasProps: ComponentProps<"canvas">;
  tool: Tool;
  setTool(tool: Tool): void;
  color: PaletteIndex;
  /** Only 1 to 15 are accepted; 0 is the eraser and is ignored. */
  setColor(color: PaletteIndex): void;
  size: PenSize;
  setSize(size: PenSize): void;
  strokes: readonly Drawing[number][];
  canUndo: boolean;
  undo(): void;
  clear(): void;
  /** The last refusal (a drawing limit), cleared by undo, clear and reset. */
  limit: LimitHit | null;
  /** True when input is switched off, for example when it is not this player's turn. */
  disabled: boolean;
  /** A deep copy to submit. */
  snapshot(): Drawing;
  /** Empties the drawing and restarts its clock. Not sent to live viewers. */
  reset(): void;
  /** Stable for the life of the hook; read it from timers, not from render. */
  recognitionSource: DrawingSource;
};

export type DrawingCanvasOptions = {
  /** Live rooms: called by the batcher with each stroke message. */
  onOp?: (op: CanvasOp) => void;
  /** True when it is not this player's turn; ends any open stroke. */
  disabled?: boolean;
  /** Keyboard shortcuts, on by default. */
  shortcuts?: boolean;
  /** Clock in milliseconds, `performance.now` by default. */
  now?: () => number;
};

type StrokeStyle = { color: PaletteIndex; size: PenSize };

export function useDrawingCanvas(options: DrawingCanvasOptions = {}): DrawingController {
  const { onOp, disabled = false, shortcuts = true, now } = options;

  const onOpRef = useRef(onOp);
  const nowRef = useRef(now);
  const disabledRef = useRef(disabled);
  useEffect(() => {
    onOpRef.current = onOp;
    nowRef.current = now;
    disabledRef.current = disabled;
  });

  const [recorder] = useState(
    () => new DrawingRecorder(() => (nowRef.current ?? (() => performance.now()))()),
  );
  const [buf] = useState(() => new Uint8Array(CANVAS_WIDTH * CANVAS_HEIGHT));
  const [version, setVersion] = useState(0);
  // Counts every change, including points added mid-stroke that never re-render.
  const changesRef = useRef(0);
  const bump = useCallback(() => {
    changesRef.current++;
    setVersion((v) => v + 1);
  }, []);

  const [toolState, setToolState] = useState<ToolState>(initialToolState);
  const toolRef = useRef<ToolState>(initialToolState);
  const [limit, setLimit] = useState<LimitHit | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<ImageData | null>(null);
  const frameRef = useRef<number | null>(null);
  const batcherRef = useRef<OpBatcher | null>(null);
  const pointerRef = useRef<number | null>(null);
  const styleRef = useRef<StrokeStyle | null>(null);
  const openRef = useRef(false);

  useEffect(() => {
    const batcher = createOpBatcher({ send: (op) => onOpRef.current?.(op) });
    batcherRef.current = batcher;
    return () => {
      batcher.dispose();
      batcherRef.current = null;
    };
  }, []);

  const paint = useCallback(() => {
    frameRef.current = null;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    imageRef.current ??= ctx.createImageData(CANVAS_WIDTH, CANVAS_HEIGHT);
    indexBufferToRgba(buf, imageRef.current.data);
    ctx.putImageData(imageRef.current, 0, 0);
  }, [buf]);

  const schedulePaint = useCallback(() => {
    if (frameRef.current === null) frameRef.current = requestAnimationFrame(paint);
  }, [paint]);

  const setCanvas = useCallback(
    (element: HTMLCanvasElement | null) => {
      canvasRef.current = element;
      imageRef.current = null;
      if (element) schedulePaint();
    },
    [schedulePaint],
  );

  useEffect(
    () => () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    },
    [],
  );

  // Live messages only flow when a room supplied `onOp`.
  const live = useCallback(() => (onOpRef.current ? batcherRef.current : null), []);

  const endStroke = useCallback(() => {
    if (!openRef.current) return;
    openRef.current = false;
    styleRef.current = null;
    recorder.end();
    live()?.end();
    bump();
  }, [recorder, live, bump]);

  useEffect(() => {
    if (disabled) endStroke();
  }, [disabled, endStroke]);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      if (!event.isPrimary || disabledRef.current || openRef.current) return;
      const canvas = event.currentTarget;
      const [x, y] = pointToLogical(event.clientX, event.clientY, canvas.getBoundingClientRect());
      const style: StrokeStyle = {
        color: strokeColor(toolRef.current),
        size: toolRef.current.size,
      };
      const result = recorder.begin(style.color, style.size, x, y);
      if (!result.ok) {
        setLimit(result.limit);
        return;
      }
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic or already-released pointers cannot be captured; the stroke still works.
      }
      pointerRef.current = event.pointerId;
      styleRef.current = style;
      openRef.current = true;
      const stroke = recorder.strokes[recorder.strokes.length - 1];
      if (stroke) {
        rasterizeStroke(buf, stroke, 0);
        const first = stroke.points[0];
        if (first) live()?.point(style.color, style.size, first);
      }
      schedulePaint();
      bump();
    },
    [recorder, buf, live, schedulePaint, bump],
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      const style = styleRef.current;
      if (!openRef.current || !style || event.pointerId !== pointerRef.current) return;
      const stroke = recorder.strokes[recorder.strokes.length - 1];
      if (!stroke) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const native = event.nativeEvent;
      const coalesced =
        typeof native.getCoalescedEvents === "function" ? native.getCoalescedEvents() : [];
      const samples = coalesced.length > 0 ? coalesced : [native];
      const before = stroke.points.length;
      let refused = false;
      for (const sample of samples) {
        const [x, y] = pointToLogical(sample.clientX, sample.clientY, rect);
        const result = recorder.extend(x, y);
        if (!result.ok) {
          setLimit(result.limit);
          refused = true;
          break;
        }
        if (result.added) live()?.point(style.color, style.size, result.added);
      }
      if (stroke.points.length > before) {
        changesRef.current++;
        rasterizeStroke(buf, stroke, before);
        schedulePaint();
      }
      if (refused) endStroke();
    },
    [recorder, buf, live, schedulePaint, endStroke],
  );

  const onPointerEnd = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      if (event.pointerId !== pointerRef.current) return;
      pointerRef.current = null;
      endStroke();
    },
    [endStroke],
  );

  const applyTool = useCallback(
    (next: ToolState) => {
      if (next === toolRef.current) return;
      // A style change never lands mid-stroke: finish the stroke first.
      endStroke();
      toolRef.current = next;
      setToolState(next);
    },
    [endStroke],
  );

  const setTool = useCallback(
    (tool: Tool) => applyTool(selectTool(toolRef.current, tool)),
    [applyTool],
  );
  const setColor = useCallback(
    (color: PaletteIndex) => applyTool(selectColor(toolRef.current, color)),
    [applyTool],
  );
  const setSize = useCallback(
    (size: PenSize) => applyTool(selectSize(toolRef.current, size)),
    [applyTool],
  );

  const undo = useCallback(() => {
    if (disabledRef.current || openRef.current) return;
    setLimit(null);
    if (!recorder.undo()) return;
    rasterizeStrokes(recorder.strokes, buf);
    live()?.undo();
    schedulePaint();
    bump();
  }, [recorder, buf, live, schedulePaint, bump]);

  const clear = useCallback(() => {
    if (disabledRef.current || openRef.current) return;
    setLimit(null);
    if (!recorder.clear()) return;
    rasterizeStrokes(recorder.strokes, buf);
    live()?.clear();
    schedulePaint();
    bump();
  }, [recorder, buf, live, schedulePaint, bump]);

  const reset = useCallback(() => {
    pointerRef.current = null;
    endStroke();
    setLimit(null);
    recorder.clear();
    rasterizeStrokes(recorder.strokes, buf);
    schedulePaint();
    bump();
  }, [recorder, buf, endStroke, schedulePaint, bump]);

  const snapshot = useCallback(
    (): Drawing =>
      recorder.strokes.map((s) => ({
        color: s.color,
        size: s.size,
        points: s.points.map((p): Point => [p[0], p[1], p[2]]),
      })),
    [recorder],
  );

  useShortcuts((action: ShortcutAction) => {
    if (action.type === "tool") setTool(action.tool);
    else if (action.type === "undo") undo();
    else setColor(action.index);
  }, shortcuts && !disabled);

  const [recognitionSource] = useState<DrawingSource>(() => ({
    version: () => changesRef.current,
    isEmpty: () => !recorder.strokes.some((s) => s.color !== 0 && s.points.length > 0),
    strokes: () => recorder.strokes,
  }));

  // biome-ignore lint/correctness/useExhaustiveDependencies: version marks recorder changes
  const strokes = useMemo(() => recorder.strokes.slice(), [recorder, version]);
  const canvasProps = useMemo<ComponentProps<"canvas">>(
    () => ({
      ref: setCanvas,
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      "aria-hidden": true,
      style: { touchAction: "none", imageRendering: "pixelated" },
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
      onLostPointerCapture: onPointerEnd,
    }),
    [setCanvas, onPointerDown, onPointerMove, onPointerEnd],
  );

  return {
    canvasProps,
    tool: toolState.tool,
    setTool,
    color: toolState.color,
    setColor,
    size: toolState.size,
    setSize,
    strokes,
    canUndo: strokes.length > 0 && !recorder.open,
    undo,
    clear,
    limit,
    disabled,
    snapshot,
    reset,
    recognitionSource,
  };
}
