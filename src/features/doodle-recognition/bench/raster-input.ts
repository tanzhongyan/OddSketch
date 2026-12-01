import { PALETTE } from "~/features/canvas-engine";
import { MODEL_INPUT_SIZE } from "../constants";

/** RGBA pixels, row-major, as in `ImageData`. */
export interface RasterImage {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
}

const [PAPER_R, PAPER_G, PAPER_B] = PALETTE[0]?.rgb ?? [0, 0, 0];

/**
 * The canvas pixels as a 28x28 input, for the S1 bench comparison only: crop to the ink, pad
 * to a centred square with a 10% margin and area-average each cell's ink coverage. Null with
 * no ink.
 */
export function rasterInput(image: RasterImage): Float32Array | null {
  const { data, width, height } = image;
  const isInk = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= width || y >= height) return false;
    const i = (y * width + x) * 4;
    return data[i] !== PAPER_R || data[i + 1] !== PAPER_G || data[i + 2] !== PAPER_B;
  };

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!isInk(x, y)) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return null;

  const boxW = maxX - minX + 1;
  const boxH = maxY - minY + 1;
  const side = Math.max(boxW, boxH);
  const margin = Math.max(1, Math.ceil(side * 0.1));
  const square = side + 2 * margin;
  const originX = minX - margin - Math.floor((side - boxW) / 2);
  const originY = minY - margin - Math.floor((side - boxH) / 2);

  const out = new Float32Array(MODEL_INPUT_SIZE * MODEL_INPUT_SIZE);
  const cell = square / MODEL_INPUT_SIZE;
  for (let cy = 0; cy < MODEL_INPUT_SIZE; cy++) {
    for (let cx = 0; cx < MODEL_INPUT_SIZE; cx++) {
      const x0 = cx * cell;
      const x1 = x0 + cell;
      const y0 = cy * cell;
      const y1 = y0 + cell;
      let covered = 0;
      for (let sy = Math.floor(y0); sy < Math.ceil(y1); sy++) {
        const wy = Math.min(y1, sy + 1) - Math.max(y0, sy);
        for (let sx = Math.floor(x0); sx < Math.ceil(x1); sx++) {
          if (!isInk(originX + sx, originY + sy)) continue;
          covered += (Math.min(x1, sx + 1) - Math.max(x0, sx)) * wy;
        }
      }
      out[cy * MODEL_INPUT_SIZE + cx] = covered / (cell * cell);
    }
  }
  return out;
}
