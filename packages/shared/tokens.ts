/**
 * Brand color tokens: the single source of truth for every color in the product.
 *
 * Each token holds a light and a dark value as an `oklch()` color. `make tokens`
 * generates `src/styles/generated/tokens.css` from this file; never edit the
 * generated file by hand. `make contrast` fails any text pair below WCAG 2.2 AA
 * in either theme.
 *
 * Values are the Crayon World palette of DESIGN.md section 2,
 * converted from hex to `oklch()`. The tokens unit test fails when the two disagree.
 */
export interface ThemeValues {
  light: string;
  dark: string;
}

export const tokens = {
  background: { light: "oklch(0.973 0.0245 91.61)", dark: "oklch(0.2286 0.014 304.72)" },
  foreground: { light: "oklch(0.2531 0.0504 294.45)", dark: "oklch(0.9483 0.0136 78.26)" },
  card: { light: "oklch(0.9937 0.0095 93.57)", dark: "oklch(0.2726 0.0173 305.38)" },
  "card-foreground": { light: "oklch(0.2531 0.0504 294.45)", dark: "oklch(0.9483 0.0136 78.26)" },
  popover: { light: "oklch(0.9937 0.0095 93.57)", dark: "oklch(0.2726 0.0173 305.38)" },
  "popover-foreground": {
    light: "oklch(0.2531 0.0504 294.45)",
    dark: "oklch(0.9483 0.0136 78.26)",
  },
  primary: { light: "oklch(0.8457 0.1616 89.48)", dark: "oklch(0.7751 0.1643 61.57)" },
  "primary-foreground": {
    light: "oklch(0.2531 0.0504 294.45)",
    dark: "oklch(0.2286 0.014 304.72)",
  },
  secondary: { light: "oklch(0.943 0.0328 91.67)", dark: "oklch(0.3109 0.0205 305.78)" },
  "secondary-foreground": {
    light: "oklch(0.2531 0.0504 294.45)",
    dark: "oklch(0.9483 0.0136 78.26)",
  },
  muted: { light: "oklch(0.943 0.0328 91.67)", dark: "oklch(0.3109 0.0205 305.78)" },
  "muted-foreground": { light: "oklch(0.4124 0.0551 295)", dark: "oklch(0.8181 0.0194 75.29)" },
  accent: { light: "oklch(0.943 0.0328 91.67)", dark: "oklch(0.3109 0.0205 305.78)" },
  "accent-foreground": {
    light: "oklch(0.2531 0.0504 294.45)",
    dark: "oklch(0.9483 0.0136 78.26)",
  },
  destructive: { light: "oklch(0.5013 0.1783 28.7)", dark: "oklch(0.7771 0.1305 26.14)" },
  "destructive-foreground": {
    light: "oklch(0.9937 0.0095 93.57)",
    dark: "oklch(0.2726 0.0173 305.38)",
  },
  border: { light: "oklch(0.2531 0.0504 294.45)", dark: "oklch(0.755 0.0239 78.17)" },
  input: { light: "oklch(0.2531 0.0504 294.45)", dark: "oklch(0.755 0.0239 78.17)" },
  ring: { light: "oklch(0.4477 0.2223 291.46)", dark: "oklch(0.8103 0.1131 300.76)" },
  info: { light: "oklch(0.4477 0.2223 291.46)", dark: "oklch(0.8103 0.1131 300.76)" },
  success: { light: "oklch(0.4786 0.1189 149.63)", dark: "oklch(0.8464 0.1176 152.34)" },
  warning: { light: "oklch(0.4841 0.1357 45.24)", dark: "oklch(0.8249 0.1342 67.73)" },
  error: { light: "oklch(0.5013 0.1783 28.7)", dark: "oklch(0.7771 0.1305 26.14)" },
  "chart-1": { light: "oklch(0.8712 0.161 94.29)", dark: "oklch(0.8712 0.161 94.29)" },
  "chart-2": { light: "oklch(0.5897 0.2545 295.76)", dark: "oklch(0.5897 0.2545 295.76)" },
  "chart-3": { light: "oklch(0.7693 0.132 354.48)", dark: "oklch(0.7693 0.132 354.48)" },
  "chart-4": { light: "oklch(0.7349 0.1613 58.77)", dark: "oklch(0.7751 0.1643 61.57)" },
  "chart-5": { light: "oklch(0.7073 0.1173 205.64)", dark: "oklch(0.7073 0.1173 205.64)" },
  sidebar: { light: "oklch(0.9937 0.0095 93.57)", dark: "oklch(0.2726 0.0173 305.38)" },
  "sidebar-foreground": {
    light: "oklch(0.2531 0.0504 294.45)",
    dark: "oklch(0.9483 0.0136 78.26)",
  },
  "sidebar-primary": { light: "oklch(0.8457 0.1616 89.48)", dark: "oklch(0.7751 0.1643 61.57)" },
  "sidebar-primary-foreground": {
    light: "oklch(0.2531 0.0504 294.45)",
    dark: "oklch(0.2286 0.014 304.72)",
  },
  "sidebar-accent": { light: "oklch(0.943 0.0328 91.67)", dark: "oklch(0.3109 0.0205 305.78)" },
  "sidebar-accent-foreground": {
    light: "oklch(0.2531 0.0504 294.45)",
    dark: "oklch(0.9483 0.0136 78.26)",
  },
  "sidebar-border": { light: "oklch(0.2531 0.0504 294.45)", dark: "oklch(0.755 0.0239 78.17)" },
  "sidebar-ring": { light: "oklch(0.4477 0.2223 291.46)", dark: "oklch(0.8103 0.1131 300.76)" },
  "paper-line": { light: "oklch(0.8862 0.0333 248.2)", dark: "oklch(0.293 0.017 305.45)" },
  "paper-margin": { light: "oklch(0.8219 0.0702 18.69)", dark: "oklch(0.3422 0.039 4.2)" },
  shadow: { light: "oklch(0.2531 0.0504 294.45)", dark: "oklch(0.154 0.009 307.81)" },
  chip: { light: "oklch(0.943 0.0328 91.67)", dark: "oklch(0.9643 0.0314 91.02)" },
  "brand-purple": { light: "oklch(0.5897 0.2545 295.76)", dark: "oklch(0.5897 0.2545 295.76)" },
  "brand-purple-ink": { light: "oklch(0.4477 0.2223 291.46)", dark: "oklch(0.8103 0.1131 300.76)" },
  "brand-purple-foreground": { light: "oklch(1 0 0)", dark: "oklch(1 0 0)" },
  pumpkin: { light: "oklch(0.7349 0.1613 58.77)", dark: "oklch(0.7751 0.1643 61.57)" },
  "pumpkin-hot": { light: "oklch(0.6184 0.2008 31.92)", dark: "oklch(0.6845 0.2058 32.53)" },
  "pumpkin-ink": { light: "oklch(0.4841 0.1357 45.24)", dark: "oklch(0.8249 0.1342 67.73)" },
  "mode-daily": { light: "oklch(0.8712 0.161 94.29)", dark: "oklch(0.8712 0.161 94.29)" },
  "mode-daily-ink": { light: "oklch(0.2531 0.0504 294.45)", dark: "oklch(0.2531 0.0504 294.45)" },
  "mode-multiplayer": { light: "oklch(0.5897 0.2545 295.76)", dark: "oklch(0.5897 0.2545 295.76)" },
  "mode-multiplayer-ink": { light: "oklch(1 0 0)", dark: "oklch(1 0 0)" },
  "mode-draw": { light: "oklch(0.7693 0.132 354.48)", dark: "oklch(0.7693 0.132 354.48)" },
  "mode-draw-ink": { light: "oklch(0.2531 0.0504 294.45)", dark: "oklch(0.2531 0.0504 294.45)" },
  "sky-scene": { light: "oklch(0.9035 0.0491 230.26)", dark: "oklch(0.2713 0.024 288.21)" },
  hole: { light: "oklch(0.3628 0.0282 53.6)", dark: "oklch(0.154 0.009 307.81)" },
  "stratum-1": { light: "oklch(0.8082 0.1682 131.49)", dark: "oklch(0.5441 0.1211 135.15)" },
  "stratum-2": { light: "oklch(0.6235 0.0968 63.88)", dark: "oklch(0.4815 0.0738 61.61)" },
  "stratum-3": { light: "oklch(0.5044 0.0831 51.5)", dark: "oklch(0.3899 0.0607 50.47)" },
  "stratum-4": { light: "oklch(0.7027 0.0395 254.63)", dark: "oklch(0.5078 0.0394 253.9)" },
  "stratum-5": { light: "oklch(0.7059 0.1129 48.79)", dark: "oklch(0.5407 0.0849 51.54)" },
  "stratum-6": { light: "oklch(0.8791 0.0343 304.51)", dark: "oklch(0.6399 0.0512 297.06)" },
  "stratum-7": { light: "oklch(0.4351 0.1483 284.12)", dark: "oklch(0.3305 0.1095 282.06)" },
  "stratum-8": { light: "oklch(0.7803 0.146 86.61)", dark: "oklch(0.6321 0.1191 86.73)" },
  "stratum-9": { light: "oklch(0.7266 0.1757 41.2)", dark: "oklch(0.5975 0.16 37.51)" },
  "stratum-hatch-1": { light: "oklch(0.675 0.1778 136.12)", dark: "oklch(0.443 0.0983 135.17)" },
  "stratum-hatch-2": { light: "oklch(0.5108 0.0881 62.34)", dark: "oklch(0.3824 0.0629 57.83)" },
  "stratum-hatch-3": { light: "oklch(0.6448 0.1218 58)", dark: "oklch(0.5015 0.0942 55.88)" },
  "stratum-hatch-4": { light: "oklch(0.6009 0.0456 256.3)", dark: "oklch(0.4154 0.0351 254.87)" },
  "stratum-hatch-5": { light: "oklch(0.5923 0.1219 45.93)", dark: "oklch(0.4432 0.0768 50.51)" },
  "stratum-hatch-6": { light: "oklch(0.7611 0.0625 299.81)", dark: "oklch(0.5254 0.0567 295.86)" },
  "stratum-hatch-7": { light: "oklch(0.5911 0.1596 287.27)", dark: "oklch(0.4492 0.1577 282.42)" },
  "stratum-hatch-8": { light: "oklch(0.8951 0.1216 95.4)", dark: "oklch(0.7379 0.1252 89.79)" },
  "stratum-hatch-9": { light: "oklch(0.694 0.2217 356.39)", dark: "oklch(0.5838 0.1917 355.52)" },
  "tier-1": { light: "oklch(0.5129 0.0784 53.78)", dark: "oklch(0.5129 0.0784 53.78)" },
  "tier-2": { light: "oklch(0.6149 0.0296 271.62)", dark: "oklch(0.6149 0.0296 271.62)" },
  "tier-3": { light: "oklch(0.834 0.1584 88.96)", dark: "oklch(0.834 0.1584 88.96)" },
  "tier-4": { light: "oklch(0.7073 0.1173 205.64)", dark: "oklch(0.7073 0.1173 205.64)" },
  "tier-5": { light: "oklch(0.737 0.1498 75.04)", dark: "oklch(0.737 0.1498 75.04)" },
  "tier-6": { light: "oklch(0.5897 0.2545 295.76)", dark: "oklch(0.5897 0.2545 295.76)" },
  wood: { light: "oklch(0.84 0.0806 76.22)", dark: "oklch(0.84 0.0806 76.22)" },
  "wood-ink": { light: "oklch(0.2531 0.0504 294.45)", dark: "oklch(0.2531 0.0504 294.45)" },
  "sponsor-gold": { light: "oklch(0.8439 0.1513 87.87)", dark: "oklch(0.8439 0.1513 87.87)" },
  "hill-far": { light: "oklch(0.7542 0.1572 133.28)", dark: "oklch(0.3337 0.034 143.19)" },
  "hill-far-hatch": { light: "oklch(0.6344 0.1524 135.11)", dark: "oklch(0.4135 0.0483 140.55)" },
  "hill-back": { light: "oklch(0.6314 0.158 135.93)", dark: "oklch(0.3897 0.0889 139.59)" },
  "hill-back-hatch": { light: "oklch(0.5202 0.1372 136.82)", dark: "oklch(0.3142 0.073 140.03)" },
  "hill-back-dot": { light: "oklch(0.9008 0.0935 125.8)", dark: "oklch(0.6984 0.0664 131.68)" },
  "hill-front": { light: "oklch(0.8321 0.1589 129.7)", dark: "oklch(0.5371 0.1199 135.94)" },
  "hill-front-hatch": { light: "oklch(0.6838 0.1651 133.01)", dark: "oklch(0.4214 0.097 136.31)" },
  "hill-front-dot": { light: "oklch(0.9813 0.0511 121.6)", dark: "oklch(0.8582 0.0686 121.41)" },
  river: { light: "oklch(0.7872 0.1174 228.41)", dark: "oklch(0.5047 0.0726 240.09)" },
  "river-highlight": { light: "oklch(0.9693 0.0193 225.71)", dark: "oklch(0.8183 0.0452 234.71)" },
  road: { light: "oklch(0.8012 0.0667 76.48)", dark: "oklch(0.8012 0.0667 76.48)" },
  "road-rut": { light: "oklch(0.6588 0.0775 71.15)", dark: "oklch(0.6588 0.0775 71.15)" },
  cork: { light: "oklch(0.7797 0.0922 72.25)", dark: "oklch(0.4837 0.0683 63.41)" },
  pole: { light: "oklch(0.5533 0.1044 56.63)", dark: "oklch(0.5533 0.1044 56.63)" },
  window: { light: "oklch(0.8914 0.1588 93.22)", dark: "oklch(0.8729 0.1613 89.54)" },
  "house-white": { light: "oklch(1 0 0)", dark: "oklch(1 0 0)" },
  "house-red": { light: "oklch(0.6083 0.209 27.03)", dark: "oklch(0.6083 0.209 27.03)" },
  "house-blue": { light: "oklch(0.4836 0.1908 262.93)", dark: "oklch(0.4836 0.1908 262.93)" },
  "house-green": { light: "oklch(0.5234 0.1347 144.17)", dark: "oklch(0.5234 0.1347 144.17)" },
  "house-peach": { light: "oklch(0.9213 0.0687 77.49)", dark: "oklch(0.9213 0.0687 77.49)" },
  "house-wine": { light: "oklch(0.4666 0.1743 9.01)", dark: "oklch(0.4666 0.1743 9.01)" },
  "house-lilac": { light: "oklch(0.8706 0.0789 304.66)", dark: "oklch(0.8706 0.0789 304.66)" },
  "house-lemon": { light: "oklch(0.9588 0.1093 102.63)", dark: "oklch(0.9588 0.1093 102.63)" },
  "house-sky": { light: "oklch(0.9013 0.0486 224.97)", dark: "oklch(0.9013 0.0486 224.97)" },
  "rarity-common": { light: "oklch(0.8978 0.0346 84.59)", dark: "oklch(0.8978 0.0346 84.59)" },
  "rarity-rare": { light: "oklch(0.9013 0.0486 224.97)", dark: "oklch(0.9013 0.0486 224.97)" },
  "rarity-epic": { light: "oklch(0.8706 0.0789 304.66)", dark: "oklch(0.8706 0.0789 304.66)" },
  "rarity-limited": { light: "oklch(0.9 0.06 0)", dark: "oklch(0.9 0.06 0)" },
  "rarity-unobtainable": { light: "oklch(0.88 0.06 25)", dark: "oklch(0.88 0.06 25)" },
  "rarity-ink": { light: "oklch(0.2531 0.0504 294.45)", dark: "oklch(0.2531 0.0504 294.45)" },
  "rarity-common-edge": { light: "oklch(0.55 0.02 260)", dark: "oklch(0.72 0.02 260)" },
  "rarity-rare-edge": { light: "oklch(0.55 0.18 255)", dark: "oklch(0.7 0.15 255)" },
  "rarity-epic-edge": { light: "oklch(0.52 0.2 295)", dark: "oklch(0.7 0.16 295)" },
  "rarity-limited-edge": { light: "oklch(0.58 0.21 0)", dark: "oklch(0.72 0.17 0)" },
  "rarity-unobtainable-edge": { light: "oklch(0.42 0.15 25)", dark: "oklch(0.62 0.17 25)" },
  "scribble-1": { light: "oklch(0.5897 0.2545 295.76)", dark: "oklch(0.7751 0.1643 61.57)" },
  "scribble-2": { light: "oklch(0.7657 0.1276 358.96)", dark: "oklch(0.7657 0.1276 358.96)" },
  "scribble-3": { light: "oklch(0.6216 0.1357 240.95)", dark: "oklch(0.7726 0.1268 231.11)" },
  "scribble-4": { light: "oklch(0.6118 0.1735 137.16)", dark: "oklch(0.7887 0.1425 129.77)" },
  "scribble-5": { light: "oklch(0.6649 0.1645 51.02)", dark: "oklch(0.8103 0.1131 300.76)" },
  "share-whatsapp": { light: "oklch(0.6426 0.1686 149.91)", dark: "oklch(0.6426 0.1686 149.91)" },
  "share-telegram": { light: "oklch(0.6623 0.1334 235.92)", dark: "oklch(0.6623 0.1334 235.92)" },
  "share-facebook": { light: "oklch(0.5641 0.2402 261.15)", dark: "oklch(0.5641 0.2402 261.15)" },
  "share-x": { light: "oklch(0 0 0)", dark: "oklch(0 0 0)" },
  "share-instagram": { light: "oklch(0.584 0.2124 0.12)", dark: "oklch(0.584 0.2124 0.12)" },
  "share-ink": { light: "oklch(1 0 0)", dark: "oklch(1 0 0)" },
} as const satisfies Record<string, ThemeValues>;

export type TokenName = keyof typeof tokens;

export interface ContrastPair {
  /** Token drawn as text or the meaningful foreground. */
  foreground: TokenName;
  /** Token it is drawn on. */
  background: TokenName;
  /** Minimum WCAG contrast ratio: 4.5 for text, 3.0 for large text and UI. */
  minimum: number;
}

/** Every pair `make contrast` checks in both themes. */
const contrastPairs: ContrastPair[] = [
  { foreground: "foreground", background: "background", minimum: 4.5 },
  { foreground: "card-foreground", background: "card", minimum: 4.5 },
  { foreground: "popover-foreground", background: "popover", minimum: 4.5 },
  { foreground: "primary-foreground", background: "primary", minimum: 4.5 },
  { foreground: "secondary-foreground", background: "secondary", minimum: 4.5 },
  { foreground: "muted-foreground", background: "muted", minimum: 4.5 },
  { foreground: "accent-foreground", background: "accent", minimum: 4.5 },
  { foreground: "destructive-foreground", background: "destructive", minimum: 4.5 },
  { foreground: "info", background: "background", minimum: 4.5 },
  { foreground: "success", background: "background", minimum: 4.5 },
  { foreground: "warning", background: "background", minimum: 4.5 },
  { foreground: "error", background: "background", minimum: 4.5 },
  { foreground: "sidebar-foreground", background: "sidebar", minimum: 4.5 },
  { foreground: "sidebar-primary-foreground", background: "sidebar-primary", minimum: 4.5 },
  { foreground: "sidebar-accent-foreground", background: "sidebar-accent", minimum: 4.5 },
  { foreground: "muted-foreground", background: "background", minimum: 4.5 },
  { foreground: "muted-foreground", background: "card", minimum: 4.5 },
  { foreground: "muted-foreground", background: "secondary", minimum: 4.5 },
  { foreground: "brand-purple-foreground", background: "brand-purple", minimum: 4.5 },
  { foreground: "mode-daily-ink", background: "mode-daily", minimum: 4.5 },
  { foreground: "mode-multiplayer-ink", background: "mode-multiplayer", minimum: 4.5 },
  { foreground: "mode-draw-ink", background: "mode-draw", minimum: 4.5 },
  { foreground: "brand-purple-ink", background: "card", minimum: 4.5 },
  { foreground: "error", background: "card", minimum: 4.5 },
  { foreground: "success", background: "card", minimum: 4.5 },
  { foreground: "pumpkin-ink", background: "card", minimum: 4.5 },
  { foreground: "wood-ink", background: "wood", minimum: 4.5 },
  { foreground: "border", background: "card", minimum: 3.0 },
  { foreground: "rarity-ink", background: "rarity-common", minimum: 4.5 },
  { foreground: "rarity-ink", background: "rarity-rare", minimum: 4.5 },
  { foreground: "rarity-ink", background: "rarity-epic", minimum: 4.5 },
  { foreground: "rarity-ink", background: "rarity-limited", minimum: 4.5 },
  { foreground: "rarity-ink", background: "rarity-unobtainable", minimum: 4.5 },
  { foreground: "rarity-common-edge", background: "card", minimum: 3.0 },
  { foreground: "rarity-rare-edge", background: "card", minimum: 3.0 },
  { foreground: "rarity-epic-edge", background: "card", minimum: 3.0 },
  { foreground: "rarity-limited-edge", background: "card", minimum: 3.0 },
  { foreground: "rarity-unobtainable-edge", background: "card", minimum: 3.0 },
  { foreground: "rarity-common-edge", background: "background", minimum: 3.0 },
  { foreground: "rarity-rare-edge", background: "background", minimum: 3.0 },
  { foreground: "rarity-epic-edge", background: "background", minimum: 3.0 },
  { foreground: "rarity-limited-edge", background: "background", minimum: 3.0 },
  { foreground: "rarity-unobtainable-edge", background: "background", minimum: 3.0 },
  { foreground: "rarity-ink", background: "sponsor-gold", minimum: 4.5 },
  { foreground: "ring", background: "card", minimum: 3.0 },
  { foreground: "share-ink", background: "share-whatsapp", minimum: 3.0 },
  { foreground: "share-ink", background: "share-telegram", minimum: 3.0 },
  { foreground: "share-ink", background: "share-facebook", minimum: 3.0 },
  { foreground: "share-ink", background: "share-x", minimum: 3.0 },
  { foreground: "share-ink", background: "share-instagram", minimum: 3.0 },
];

const oklchPattern = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/;

function parseOklch(color: string): { l: number; c: number; h: number } {
  const match = oklchPattern.exec(color);
  if (!match?.[1] || match[2] === undefined || match[3] === undefined) {
    throw new Error(`Token value is not oklch(): ${color}`);
  }
  return { l: Number(match[1]), c: Number(match[2]), h: Number(match[3]) };
}

/**
 * Convert an oklch() color to sRGB channels in 0..1, clamped to the gamut.
 * Alpha is ignored.
 */
export function oklchToSrgb(color: string): { r: number; g: number; b: number } {
  const { r, g, b } = oklchToLinearSrgb(color);
  const encode = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  return { r: encode(r), g: encode(g), b: encode(b) };
}

function oklchToLinearSrgb(color: string): { r: number; g: number; b: number } {
  const { l, c, h } = parseOklch(color);
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  // Oklab to linear sRGB.
  const lmsL = l + 0.3963377774 * a + 0.2158037573 * b;
  const lmsM = l - 0.1055613458 * a - 0.0638541728 * b;
  const lmsS = l - 0.0894841775 * a - 1.291485548 * b;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return {
    r: clamp(4.0767416621 * lmsL ** 3 - 3.3077115913 * lmsM ** 3 + 0.2309699292 * lmsS ** 3),
    g: clamp(-1.2684380046 * lmsL ** 3 + 2.6097574011 * lmsM ** 3 - 0.3413193965 * lmsS ** 3),
    b: clamp(-0.0041960863 * lmsL ** 3 - 0.7034186147 * lmsM ** 3 + 1.707614701 * lmsS ** 3),
  };
}

/** Relative luminance of an oklch() color, following the WCAG definition. */
function relativeLuminance(color: string): number {
  const { r, g, b } = oklchToLinearSrgb(color);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two oklch() colors, from 1 to 21. */
export function contrastRatio(foreground: string, background: string): number {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  const [lighter, darker] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (lighter + 0.05) / (darker + 0.05);
}

export interface PairResult extends ContrastPair {
  theme: "light" | "dark";
  ratio: number;
  pass: boolean;
}

/** Check every contrast pair in both themes. */
export function checkContrastPairs(): PairResult[] {
  const results: PairResult[] = [];
  for (const theme of ["light", "dark"] as const) {
    for (const pair of contrastPairs) {
      const ratio = contrastRatio(tokens[pair.foreground][theme], tokens[pair.background][theme]);
      results.push({ ...pair, theme, ratio, pass: ratio >= pair.minimum });
    }
  }
  return results;
}
