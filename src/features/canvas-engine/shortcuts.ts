import type { PaletteIndex, Tool } from "./types";

/** The ten colours the picker shows, in order: keys 1 to 9 and 0 pick them. Slate, Forest, Teal, Navy and Cyan stay in the palette for saved drawings. */
export const SHOWN_COLORS: readonly PaletteIndex[] = [1, 3, 4, 5, 6, 7, 10, 12, 13, 14];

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
  const slot = key.length === 1 ? "1234567890".indexOf(key) : -1;
  const index = SHOWN_COLORS[slot];
  if (slot >= 0 && index !== undefined) return { type: "color", index };
  return null;
}
