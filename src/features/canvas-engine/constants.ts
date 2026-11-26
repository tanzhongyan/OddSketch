export const CANVAS_WIDTH = 320;
export const CANVAS_HEIGHT = 240;
export const PEN_SIZES = { thin: 2, thick: 5 } as const;
export const LIMITS = {
  maxPointsPerStroke: 2000,
  maxStrokes: 200,
  maxBytes: 131072,
  maxT: 600000,
  maxBatchPoints: 100,
} as const;
export const REPLAY = { minMs: 2000, maxMs: 3000 } as const;

// The palette is drawing data the stroke format depends on (design "Palette"), not brand chrome,
// so it stays here. Each hex line is exempt from brand-no-raw-hex; the owner may move it to tokens.
export const PALETTE: readonly {
  name: string;
  hex: string;
  rgb: readonly [number, number, number];
}[] = [
  // ast-grep-ignore: no-raw-hex
  { name: "Paper", hex: "#f4ead2", rgb: [244, 234, 210] },
  // ast-grep-ignore: no-raw-hex
  { name: "Ink", hex: "#1d1b2e", rgb: [29, 27, 46] },
  // ast-grep-ignore: no-raw-hex
  { name: "Slate", hex: "#4a4660", rgb: [74, 70, 96] },
  // ast-grep-ignore: no-raw-hex
  { name: "Mist", hex: "#807c94", rgb: [128, 124, 148] },
  // ast-grep-ignore: no-raw-hex
  { name: "Red", hex: "#c0392b", rgb: [192, 57, 43] },
  // ast-grep-ignore: no-raw-hex
  { name: "Orange", hex: "#d9600f", rgb: [217, 96, 15] },
  // ast-grep-ignore: no-raw-hex
  { name: "Gold", hex: "#a67c00", rgb: [166, 124, 0] },
  // ast-grep-ignore: no-raw-hex
  { name: "Lime", hex: "#4a8c1c", rgb: [74, 140, 28] },
  // ast-grep-ignore: no-raw-hex
  { name: "Forest", hex: "#1d5c3a", rgb: [29, 92, 58] },
  // ast-grep-ignore: no-raw-hex
  { name: "Teal", hex: "#1a8a7a", rgb: [26, 138, 122] },
  // ast-grep-ignore: no-raw-hex
  { name: "Blue", hex: "#3f78d0", rgb: [63, 120, 208] },
  // ast-grep-ignore: no-raw-hex
  { name: "Navy", hex: "#1f2a6b", rgb: [31, 42, 107] },
  // ast-grep-ignore: no-raw-hex
  { name: "Purple", hex: "#7b4fb5", rgb: [123, 79, 181] },
  // ast-grep-ignore: no-raw-hex
  { name: "Pink", hex: "#d1478a", rgb: [209, 71, 138] },
  // ast-grep-ignore: no-raw-hex
  { name: "Brown", hex: "#7a4a2b", rgb: [122, 74, 43] },
  // ast-grep-ignore: no-raw-hex
  { name: "Cyan", hex: "#0a8bb5", rgb: [10, 139, 181] },
];
