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

  it("maps z to undo, 1..9 to colours 1..9 and 0 to colour 10", () => {
    expect(k("z")).toEqual({ type: "undo" });
    for (let i = 1; i <= 9; i++) expect(k(String(i))).toEqual({ type: "color", index: i });
    expect(k("0")).toEqual({ type: "color", index: 10 });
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
