import { describe, expect, it } from "vitest";
import { initialToolState, selectColor, selectSize, selectTool, strokeColor } from "./tool-state";

describe("tool state", () => {
  it("starts with the pen, thin size and palette index 1", () => {
    expect(initialToolState).toEqual({ tool: "pen", color: 1, size: 2 });
  });

  it("records eraser strokes as colour 0 at the chosen size", () => {
    const s = selectTool(selectSize(initialToolState, 5), "eraser");
    expect(strokeColor(s)).toBe(0);
    expect(s.size).toBe(5);
  });

  it("keeps the last pen colour across a round trip through the eraser", () => {
    const s = selectTool(selectTool(selectColor(initialToolState, 7), "eraser"), "pen");
    expect(strokeColor(s)).toBe(7);
  });

  it("ignores colour 0 and out-of-range colours", () => {
    const s = selectColor(initialToolState, 7);
    expect(selectColor(s, 0)).toBe(s);
    expect(selectColor(s, 16)).toBe(s);
    expect(selectColor(s, 2.5)).toBe(s);
    expect(selectColor(s, -1)).toBe(s);
  });

  it("picking a colour while erasing returns to the pen", () => {
    const erasing = selectTool(initialToolState, "eraser");
    const s = selectColor(erasing, 9);
    expect(s.tool).toBe("pen");
    expect(strokeColor(s)).toBe(9);
  });

  it("accepts only the two pen sizes", () => {
    expect(selectSize(initialToolState, 5).size).toBe(5);
    expect(selectSize(initialToolState, 2).size).toBe(2);
    expect(selectSize(initialToolState, 3 as never)).toBe(initialToolState);
  });
});
