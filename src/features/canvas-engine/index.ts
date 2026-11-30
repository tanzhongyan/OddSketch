// Pure exports: safe for server code (routers, scripts) and client code alike.

// UI exports
export { DrawingCanvas } from "./components/drawing-canvas";
export { ReplayCanvas } from "./components/replay-canvas";
export { StaticCanvas } from "./components/static-canvas";
export { ToolDock } from "./components/tool-dock";
export { CANVAS_HEIGHT, CANVAS_WIDTH, LIMITS, PALETTE, PEN_SIZES, REPLAY } from "./constants";
export { fitScale, pointToLogical } from "./geometry";
export {
  type DrawingController,
  type DrawingSource,
  useDrawingCanvas,
} from "./hooks/use-drawing-canvas";
export { useRemoteCanvas } from "./hooks/use-remote-canvas";
export { useReplay } from "./hooks/use-replay";
export { useShortcuts } from "./hooks/use-shortcuts";
export { createOpBatcher, type OpBatcher } from "./live/batcher";
export { type ApplyStatus, applyOp, createRemoteState, type RemoteState } from "./live/receiver";
export {
  type IndexBuffer,
  indexBufferToRgba,
  rasterizeStroke,
  rasterizeStrokes,
  strokesToImageData,
} from "./raster";
export { DrawingRecorder } from "./recorder";
export { replayDurationMs, shouldAnimateReplay, strokesAtReplayTime, truncateAt } from "./replay";
export {
  canvasOpSchema,
  drawingByteSize,
  drawingSchema,
  strokeSchema,
  validateDrawing,
} from "./schemas/drawing";
export { keyToAction, type ShortcutAction } from "./shortcuts";
export { makeFakeDrawing } from "./testing/fake-drawing";
export {
  initialToolState,
  selectColor,
  selectSize,
  selectTool,
  strokeColor,
  type ToolState,
} from "./tool-state";
export type {
  CanvasOp,
  Drawing,
  LimitHit,
  PaletteIndex,
  PenSize,
  Point,
  Stroke,
  Tool,
} from "./types";
