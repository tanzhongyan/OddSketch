import { PALETTE } from "~/features/canvas-engine";
import { INK_MARGIN, MODEL_INPUT_SIZE } from "./constants";
import type { RasterImage } from "./types";

const [PAPER_R, PAPER_G, PAPER_B] = PALETTE[0]?.rgb ?? [0, 0, 0];

/** Area-averaged ink coverage of the padded square, 28x28, or null when there is no ink. */
function downsample(image: RasterImage): Float32Array | null {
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
  const margin = Math.max(1, Math.ceil(side * INK_MARGIN));
  const square = side + 2 * margin;
  const originX = minX - margin - Math.floor((side - boxW) / 2);
  const originY = minY - margin - Math.floor((side - boxH) / 2);

  const out = new Float32Array(MODEL_INPUT_SIZE * MODEL_INPUT_SIZE);
  const cell = square / MODEL_INPUT_SIZE;
  for (let cy = 0; cy < MODEL_INPUT_SIZE; cy++) {
    for (let cx = 0; cx < MODEL_INPUT_SIZE; cx++) {
      // Area average in square-relative coordinates, so the sum ignores the box position.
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
      const value = covered / (cell * cell);
      out[cy * MODEL_INPUT_SIZE + cx] = value;
    }
  }
  return out;
}

/**
 * Turns the canvas into the classifier input: crop to the ink, pad to a square, flatten every
 * colour to white on black and downsample to 28x28 (R1.7). Returns null for a blank canvas.
 *
 * The result depends only on the shape of the ink, never on where it sits or how large the
 * canvas is shown, so a translated doodle gives identical numbers (R2.12, R7.7).
 */
export function preprocessDoodle(image: RasterImage): Float32Array | null {
  const grid = downsample(image);
  return grid === null ? null : normalise(grid);
}

/**
 * Scales the strongest cell to solid white, then lifts faint cells with a square root. A pixel
 * stroke covers only a share of a 28x28 cell, and without the lift the model reads it as rain
 * or stitches instead of a line.
 */
function normalise(grid: Float32Array): Float32Array {
  let peak = 0;
  for (const value of grid) if (value > peak) peak = value;
  return grid.map((value) => Math.sqrt(value / peak));
}
