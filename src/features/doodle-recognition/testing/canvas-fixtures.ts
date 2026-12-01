import { PALETTE } from "~/features/canvas-engine";
import type { RasterImage } from "../bench/raster-input";

const [PAPER_R, PAPER_G, PAPER_B] = PALETTE[0]?.rgb ?? [0, 0, 0];
const [INK_R, INK_G, INK_B] = PALETTE[1]?.rgb ?? [0, 0, 0];

/** A blank RGBA canvas of paper colour. */
export function blankImage(width = 320, height = 240): RasterImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set([PAPER_R, PAPER_G, PAPER_B, 255], i * 4);
  return { data, width, height };
}

/** Marks ink at each point, `radius` pixels thick. Points outside the canvas are skipped. */
export function paintPoints(
  image: RasterImage,
  points: readonly (readonly [number, number])[],
  radius = 1,
): RasterImage {
  const data = new Uint8ClampedArray(image.data);
  for (const [px, py] of points) {
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        const x = px + dx;
        const y = py + dy;
        if (x < 0 || y < 0 || x >= image.width || y >= image.height) continue;
        data.set([INK_R, INK_G, INK_B, 255], (y * image.width + x) * 4);
      }
    }
  }
  return { data, width: image.width, height: image.height };
}

/** Integer points along a straight line, dense enough to leave no gaps. */
export function linePoints(
  [x0, y0]: readonly [number, number],
  [x1, y1]: readonly [number, number],
): [number, number][] {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  return Array.from({ length: steps + 1 }, (_, i): [number, number] => [
    Math.round(x0 + ((x1 - x0) * i) / steps),
    Math.round(y0 + ((y1 - y0) * i) / steps),
  ]);
}

/** The outline of an axis-aligned rectangle. */
export function rectPoints(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  return [
    ...linePoints([x0, y0], [x1, y0]),
    ...linePoints([x1, y0], [x1, y1]),
    ...linePoints([x1, y1], [x0, y1]),
    ...linePoints([x0, y1], [x0, y0]),
  ];
}
