import { CANVAS_HEIGHT, CANVAS_WIDTH } from "./constants";

// Maps a client pointer position to logical canvas pixels, using the rendered rect so the
// canvas can be shown at any CSS size. Positions outside the canvas clamp to its edge.
export function pointToLogical(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): [number, number] {
  const x = Math.floor(((clientX - rect.left) / rect.width) * CANVAS_WIDTH);
  const y = Math.floor(((clientY - rect.top) / rect.height) * CANVAS_HEIGHT);
  return [Math.min(CANVAS_WIDTH - 1, Math.max(0, x)), Math.min(CANVAS_HEIGHT - 1, Math.max(0, y))];
}

// Largest whole-number scale at which the canvas fits the container, and at least 1.
export function fitScale(containerWidth: number, containerHeight: number): number {
  return Math.max(
    1,
    Math.min(
      Math.floor(containerWidth / CANVAS_WIDTH),
      Math.floor(containerHeight / CANVAS_HEIGHT),
    ),
  );
}
