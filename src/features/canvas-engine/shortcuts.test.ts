import { describe, expect, it } from "vitest";
import { keyToAction } from "./shortcuts";

const plain = { target: { tagName: "CANVAS" } };
const k = (key: string, extra: Record<string, unknown> = {}) =>
  keyToAction({ key, ...plain, ...extra } as Parameters<typeof keyToAction>[0]);

describe("keyToAction", () => {
  it.each([
    ["b", "pen"],
    ["B", "pen"],
    ["e", "eraser"],
  ] as const)("maps %s to the %s tool", (key, tool) => {
    expect(k(key)).toEqual({ type: "tool", tool });
  });

  it("maps z to undo, and keys 1..9 and 0 to the ten shown colours in order", () => {
    expect(k("z")).toEqual({ type: "undo" });
    // Ink, Mist, Red, Orange, Gold, Lime, Blue, Purple, Pink, Brown
    const shown = [1, 3, 4, 5, 6, 7, 10, 12, 13, 14];
    for (const [i, index] of shown.slice(0, 9).entries()) {
      expect(k(String(i + 1))).toEqual({ type: "color", index });
    }
    expect(k("0")).toEqual({ type: "color", index: 14 });
  });

  it("maps no key to a hidden colour index", () => {
    const hidden = new Set([2, 8, 9, 11, 15]);
    for (const key of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"]) {
      const action = k(key);
      expect(action?.type === "color" && hidden.has(action.index)).toBe(false);
    }
  });

  it("treats a lower-case tagName as a text field too", () => {
    expect(k("b", { target: { tagName: "input" } })).toBeNull();
  });

  it("returns null in input, textarea, select and contentEditable targets, for every mapped key", () => {
    const targets = [
      { tagName: "INPUT" },
      { tagName: "TEXTAREA" },
      { tagName: "SELECT" },
      { tagName: "DIV", isContentEditable: true },
    ];
    for (const target of targets) {
      for (const key of ["b", "e", "z", "5", "0"]) {
        expect(keyToAction({ key, target })).toBeNull();
      }
    }
  });

  it("returns null with ctrl, meta or alt held, so Ctrl+Z and Cmd+B are not hijacked", () => {
    expect(k("z", { ctrlKey: true })).toBeNull();
    expect(k("b", { metaKey: true })).toBeNull();
    expect(k("e", { altKey: true })).toBeNull();
  });

  it("returns null for a repeated keydown, so holding Z does not undo the whole drawing", () => {
    expect(k("z", { repeat: true })).toBeNull();
  });

  it("returns null for unmapped keys and Enter (submit belongs to the screen)", () => {
    expect(k("x")).toBeNull();
    expect(k("Enter")).toBeNull();
  });

  it("works with a null target (focus on body)", () => {
    expect(keyToAction({ key: "b", target: null })).toEqual({ type: "tool", tool: "pen" });
  });
});
