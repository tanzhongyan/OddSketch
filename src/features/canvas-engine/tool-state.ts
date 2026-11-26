import { PEN_SIZES } from "./constants";
import type { PaletteIndex, PenSize, Tool } from "./types";

export type ToolState = { tool: Tool; color: PaletteIndex; size: PenSize };

export const initialToolState: ToolState = { tool: "pen", color: 1, size: PEN_SIZES.thin };

// Eraser keeps the last pen colour in state; only strokeColor() reads it as 0.
export function selectTool(s: ToolState, tool: Tool): ToolState {
  return s.tool === tool ? s : { ...s, tool };
}

// Colour 0 is the eraser, not a pen, so it is refused. Picking a pen switches back to the pen.
export function selectColor(s: ToolState, color: number): ToolState {
  if (!Number.isInteger(color) || color < 1 || color > 15) return s;
  return { ...s, tool: "pen", color };
}

export function selectSize(s: ToolState, size: number): ToolState {
  if (size !== PEN_SIZES.thin && size !== PEN_SIZES.thick) return s;
  return { ...s, size };
}

export function strokeColor(s: ToolState): PaletteIndex {
  return s.tool === "eraser" ? 0 : s.color;
}
