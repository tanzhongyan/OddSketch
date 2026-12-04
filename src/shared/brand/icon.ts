import type { TokenName } from "@repo/shared/tokens";
import { tokenRgb } from "./colour";

// TEMPLATE-BRAND(icon): this drawing is the source of every icon file; `make icons` renders them.

type Part = "halo" | "ink" | "crayon" | "wrap";

/** Token per part: the crayon is scribble crayon 1, purple by day and pumpkin by night. */
const parts: Record<Part, { light: TokenName; dark: TokenName }> = {
  halo: { light: "card", dark: "background" },
  ink: { light: "foreground", dark: "foreground" },
  crayon: { light: "scribble-1", dark: "scribble-1" },
  wrap: { light: "house-lilac", dark: "house-peach" },
};

function rules(theme: "light" | "dark"): string {
  const colour = (part: Part) => tokenRgb(parts[part][theme], theme);
  return [
    `.h{stroke:${colour("halo")}}`,
    `.i{stroke:${colour("ink")}}`,
    `.c{fill:${colour("crayon")}}`,
    `.s{stroke:${colour("crayon")}}`,
    `.w{fill:${colour("wrap")}}`,
  ].join("");
}

/** The crayon in its own frame: tip at the origin, body along +x. */
const CRAYON = "M0 -1.3L5 -3.6H18.6a1.4 1.4 0 0 1 1.4 1.4V2.2a1.4 1.4 0 0 1-1.4 1.4H5L0 1.3Z";
/** The wave the crayon just drew, ending under its tip. */
const MARK = "M2.6 24.6C4 19 7.4 19 8.4 23.6S12.6 29 14.6 25.4";

/** The drawing on a 32 by 32 grid. A halo in the paper colour keeps it legible on any background. */
const ART = [
  `<path class="h" d="${MARK}" fill="none" stroke-width="5.4" stroke-linecap="round"/>`,
  `<path class="s" d="${MARK}" fill="none" stroke-width="3" stroke-linecap="round"/>`,
  `<g transform="translate(14.6 25.4) rotate(-52)">`,
  `<path class="h" d="${CRAYON}" fill="none" stroke-width="4.4" stroke-linejoin="round"/>`,
  `<path class="c" d="${CRAYON}"/>`,
  `<rect class="w" x="8.5" y="-3.6" width="7.5" height="7.2"/>`,
  `<path class="i" d="M8.5 -3.6V3.6M16 -3.6V3.6" stroke-width="1"/>`,
  `<path class="i" d="${CRAYON}" fill="none" stroke-width="1.6" stroke-linejoin="round"/>`,
  `</g>`,
].join("");

function svg(style: string, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><title>OddSketch</title><style>${style}</style>${body}</svg>\n`;
}

/**
 * The browser favicon: a crayon drawing a wave. It follows the browser theme through
 * `prefers-color-scheme`, so it stays legible on light and dark tab strips.
 */
export function faviconSvg(): string {
  return svg(`${rules("light")}@media (prefers-color-scheme:dark){${rules("dark")}}`, ART);
}

/** The light drawing with its halo on a transparent background, for raster icons and logos. */
export function iconSvg(): string {
  return svg(rules("light"), ART);
}

/**
 * The drawing on a full paper square, for platforms that mask or round the icon. `scale` is the
 * share of the square the drawing fills; a maskable icon keeps it inside the 80% safe circle.
 */
export function iconTileSvg(scale: number): string {
  const offset = 16 - 16 * scale;
  return svg(
    rules("light"),
    `<rect width="32" height="32" fill="${tokenRgb("background")}"/><g transform="translate(${offset} ${offset}) scale(${scale})">${ART}</g>`,
  );
}

/** An SVG as a `data:` URL, for an `<img>` in a share card. */
export function svgDataUrl(markup: string): string {
  return `data:image/svg+xml;base64,${Buffer.from(markup).toString("base64")}`;
}

/** Every icon file the app serves, all rendered from this drawing by `make icons`. */
export const iconFiles = {
  favicon: { path: "src/app/favicon.ico", url: "/favicon.ico", sizes: [48, 32, 16] },
  svg: { path: "src/app/icon.svg", url: "/icon.svg" },
  apple: { path: "src/app/apple-icon.png", size: 180, tileScale: 0.8 },
  any192: { path: "public/icon-192.png", url: "/icon-192.png", size: 192 },
  /** Also the stable logo URL in the `Organization` JSON-LD. */
  any512: { path: "public/icon-512.png", url: "/icon-512.png", size: 512 },
  maskable: {
    path: "public/icon-maskable-512.png",
    url: "/icon-maskable-512.png",
    size: 512,
    tileScale: 0.62,
  },
} as const;
