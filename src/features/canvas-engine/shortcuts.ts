import type { PaletteIndex, Tool } from "./types";

export type ShortcutAction =
  | { type: "tool"; tool: Tool }
  | { type: "undo" }
  | { type: "color"; index: PaletteIndex };

export type KeyInput = {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  repeat?: boolean;
  target: { tagName?: string; isContentEditable?: boolean } | null;
};

const TEXT_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

// Maps a keydown to a canvas action. Returns null when the key belongs to someone else: typing
// in a text field, a modifier chord, an auto-repeat, or an unmapped key.
export function keyToAction(input: KeyInput): ShortcutAction | null {
  if (input.ctrlKey || input.metaKey || input.altKey || input.repeat) return null;
  const target = input.target;
  if (target && (TEXT_TAGS.has((target.tagName ?? "").toUpperCase()) || target.isContentEditable))
    return null;
  const key = input.key.toLowerCase();
  if (key === "b") return { type: "tool", tool: "pen" };
  if (key === "e") return { type: "tool", tool: "eraser" };
  if (key === "z") return { type: "undo" };
  if (key === "0") return { type: "color", index: 10 };
  if (key.length === 1 && key >= "1" && key <= "9") {
    return { type: "color", index: Number(key) };
  }
  return null;
}
