import fc from "fast-check";
import { CANVAS_HEIGHT, CANVAS_WIDTH, LIMITS } from "../constants";
import type { DrawingRecorder } from "../recorder";
import type { Drawing, Point } from "../types";

// Strokes with non-decreasing t across the whole drawing: each point adds a non-negative
// delta to a running clock, capped at LIMITS.maxT.
export const drawingArb: fc.Arbitrary<Drawing> = fc
  .array(
    fc.record({
      color: fc.integer({ min: 0, max: 15 }),
      size: fc.constantFrom(2 as const, 5 as const),
      points: fc.array(
        fc.tuple(
          fc.integer({ min: 0, max: CANVAS_WIDTH - 1 }),
          fc.integer({ min: 0, max: CANVAS_HEIGHT - 1 }),
          fc.nat({ max: 1000 }),
        ),
        { minLength: 1, maxLength: 30 },
      ),
    }),
    { maxLength: 8 },
  )
  .map((strokes) => {
    let clock = 0;
    return strokes.map((stroke) => ({
      color: stroke.color,
      size: stroke.size,
      points: stroke.points.map(([x, y, delta]): Point => {
        clock = Math.min(LIMITS.maxT, clock + delta);
        return [x, y, clock];
      }),
    }));
  });

export type RecorderAction =
  | { type: "begin"; color: number; size: 2 | 5; x: number; y: number }
  | { type: "extend"; x: number; y: number }
  | { type: "end" }
  | { type: "undo" }
  | { type: "clear" }
  | { type: "advance"; ms: number };

const coord = (max: number) => fc.integer({ min: 0, max });

export const recorderActionArb: fc.Arbitrary<RecorderAction> = fc.oneof(
  {
    weight: 3,
    arbitrary: fc.record({
      type: fc.constant("begin" as const),
      color: fc.integer({ min: 0, max: 15 }),
      size: fc.constantFrom(2 as const, 5 as const),
      x: coord(CANVAS_WIDTH - 1),
      y: coord(CANVAS_HEIGHT - 1),
    }),
  },
  {
    weight: 6,
    arbitrary: fc.record({
      type: fc.constant("extend" as const),
      x: coord(CANVAS_WIDTH - 1),
      y: coord(CANVAS_HEIGHT - 1),
    }),
  },
  { weight: 2, arbitrary: fc.constant<RecorderAction>({ type: "end" }) },
  { weight: 1, arbitrary: fc.constant<RecorderAction>({ type: "undo" }) },
  { weight: 1, arbitrary: fc.constant<RecorderAction>({ type: "clear" }) },
  {
    weight: 2,
    arbitrary: fc.record({
      type: fc.constant("advance" as const),
      ms: fc.integer({ min: 0, max: 700000 }),
    }),
  },
);

// Applies actions in order. "advance" moves the injected clock; every other action calls the
// recorder method of the same name. onResult sees each action with the method's return value.
export function runRecorderActions(
  actions: readonly RecorderAction[],
  recorder: DrawingRecorder,
  clock: { now: number },
  onResult?: (action: RecorderAction, result: unknown) => void,
): void {
  for (const action of actions) {
    let result: unknown;
    switch (action.type) {
      case "begin":
        result = recorder.begin(action.color, action.size, action.x, action.y);
        break;
      case "extend":
        result = recorder.extend(action.x, action.y);
        break;
      case "end":
        recorder.end();
        break;
      case "undo":
        result = recorder.undo();
        break;
      case "clear":
        result = recorder.clear();
        break;
      case "advance":
        clock.now += action.ms;
        break;
    }
    onResult?.(action, result);
  }
}
