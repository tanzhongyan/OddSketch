import type { TokenName } from "@repo/shared/tokens";
import { tokenRgb } from "~/shared/brand/colour";
import { type OgDoodle, ogDoodles } from "./og-doodles";

export const CARD = { width: 1200, height: 630 } as const;
/** Top of the grass line. */
const GROUND_Y = 532;

const c = (name: TokenName) => tokenRgb(name);
const ink = () => c("foreground");

const WOBBLE = `<filter id="wob" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3"/></filter>`;

/** A wavy line across the card at height `y`, as the start of a closed band path. */
function wave(y: number, amplitude: number, step: number): string {
  let d = `M-20 ${y}`;
  for (let x = -20, i = 0; x < CARD.width + 20; x += step, i++) {
    d += `q${step / 2} ${i % 2 === 0 ? -amplitude : amplitude} ${step} 0`;
  }
  return d;
}

function band(top: number, fill: TokenName, edge: TokenName): string {
  const line = wave(top, 4, 60);
  return `<path d="${line}V${CARD.height + 20}H-20Z" fill="${c(fill)}"/><path d="${line}" fill="none" stroke="${c(edge)}" stroke-width="3"/>`;
}

function hatch(top: number, bottom: number, colour: TokenName, kind: "grass" | "slant"): string {
  let d = "";
  for (let x = 6; x < CARD.width; x += kind === "grass" ? 17 : 26) {
    const jitter = (x * 7) % 5;
    d +=
      kind === "grass"
        ? `M${x} ${top + 10 + jitter}l${2 - (x % 4)} -12`
        : `M${x} ${bottom - 4 - jitter}l14 -${bottom - top - 14}`;
  }
  return `<path d="${d}" fill="none" stroke="${c(colour)}" stroke-width="3" stroke-linecap="round"/>`;
}

/** The ground: grass on top of the first crayon earth layers, as in the Daily Dig shaft. */
function ground(): string {
  return [
    band(GROUND_Y, "stratum-1", "stratum-hatch-1"),
    hatch(GROUND_Y, GROUND_Y + 30, "stratum-hatch-1", "grass"),
    band(GROUND_Y + 30, "stratum-2", "stratum-hatch-2"),
    hatch(GROUND_Y + 30, GROUND_Y + 62, "stratum-hatch-2", "slant"),
    band(GROUND_Y + 62, "stratum-3", "stratum-hatch-3"),
    `<path d="${wave(GROUND_Y, 4, 60)}" fill="none" stroke="${ink()}" stroke-width="4"/>`,
  ].join("");
}

/** The notebook page: blue rules and the red margin line. */
function paper(): string {
  let rules = "";
  for (let y = 46; y < GROUND_Y; y += 46) rules += `M0 ${y}H${CARD.width}`;
  return `<rect width="${CARD.width}" height="${CARD.height}" fill="${c("background")}"/><path d="${rules}" stroke="${c("paper-line")}" stroke-width="2"/><path d="M96 0V${GROUND_Y}" stroke="${c("paper-margin")}" stroke-width="3"/>`;
}

const GHOST = "M34 118V64a35 35 0 0170 0v54l-9-8-9 8-8-8-9 8-8-8-9 8-9-8z";

/** The ghost with its shovel beside a dug hole, from the home page dig site, at `scale`. */
function digSite(x: number, scale: number): string {
  const y = GROUND_Y - 121 * scale;
  return `<g transform="translate(${x} ${y}) scale(${scale})" stroke="${ink()}" stroke-linejoin="round" stroke-linecap="round">
<path d="M186 121q6-28 26-32t30 12 14 20z" fill="${c("stratum-2")}" stroke-width="2.4"/>
<ellipse cx="155" cy="121" rx="44" ry="11" fill="${c("stratum-2")}" stroke-width="2.4"/>
<ellipse cx="155" cy="121" rx="31" ry="6.5" fill="${c("hole")}" stroke-width="2.4"/>
<path d="${GHOST}" fill="${c("house-white")}" stroke-width="2.6"/>
<ellipse cx="58" cy="66" rx="4" ry="6" fill="${ink()}" stroke="none"/>
<ellipse cx="80" cy="66" rx="4" ry="6" fill="${ink()}" stroke="none"/>
<path d="M60 82q9 7 18 0" fill="none" stroke-width="2.6"/>
<g transform="rotate(30 122 66)" stroke-width="2.6"><path d="M118 30v42" stroke="${c("pole")}" stroke-width="6"/><path d="M118 30v42" fill="none" stroke-width="1.4"/><path d="M108 72h20l-3 22q-7 6-14 0z" fill="${c("pumpkin")}"/><path d="M112 26h12" stroke-width="4"/></g>
</g>`;
}

/** A small ghost peeking from behind the right edge of the content, for the room card. */
function peekGhost(x: number, scale: number, flip: boolean): string {
  const y = GROUND_Y - 118 * scale;
  const mirror = flip ? `translate(${138 * scale} 0) scale(-1 1)` : "";
  return `<g transform="translate(${x} ${y}) ${mirror}"><g transform="scale(${scale})" stroke="${ink()}" stroke-linejoin="round" stroke-linecap="round">
<path d="${GHOST}" fill="${c("house-white")}" stroke-width="2.6"/>
<ellipse cx="58" cy="66" rx="4" ry="6" fill="${ink()}" stroke="none"/>
<ellipse cx="80" cy="66" rx="4" ry="6" fill="${ink()}" stroke="none"/>
<ellipse cx="69" cy="84" rx="5" ry="6" fill="${ink()}" stroke="none"/>
</g></g>`;
}

export type OgScene = "dig" | "room";

/** The background of every share card: paper, ground and the digging ghost; text sits above it. */
export function sceneSvg(scene: OgScene): string {
  const cast =
    scene === "room" ? `${digSite(-12, 1.9)}${peekGhost(1010, 1.25, true)}` : digSite(-12, 1.9);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD.width}" height="${CARD.height}" viewBox="0 0 ${CARD.width} ${CARD.height}"><defs>${WOBBLE}</defs>${paper()}<g filter="url(#wob)">${ground()}${cast}</g></svg>`;
}

/** One Quick, Draw! doodle in crayon ink on a transparent square. */
export function doodleSvg(doodle: OgDoodle): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-14 -14 284 284"><path d="${ogDoodles[doodle]}" fill="none" stroke="${ink()}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/** A core sample of the nine layers, cut at the reached one, for the Daily result card. */
export function coreSampleSvg(reached: number, layers: readonly TokenName[]): string {
  const height = 46;
  const width = 150;
  let bands = "";
  layers.forEach((token, i) => {
    const y = i * height;
    const dim = i > reached ? ` opacity="0.28"` : "";
    bands += `<rect x="0" y="${y}" width="${width}" height="${height}" fill="${c(token)}"${dim}/>`;
    if (i > 0)
      bands += `<path d="M0 ${y}q37 -5 75 0t75 0" fill="none" stroke="${ink()}" stroke-width="2"${dim}/>`;
  });
  const markY = reached * height + height / 2;
  const total = layers.length * height;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width + 60}" height="${total + 8}" viewBox="-4 -4 ${width + 60} ${total + 8}"><defs>${WOBBLE}<clipPath id="core"><rect width="${width}" height="${total}" rx="18"/></clipPath></defs><g filter="url(#wob)"><g clip-path="url(#core)">${bands}</g><rect width="${width}" height="${total}" rx="18" fill="none" stroke="${ink()}" stroke-width="4"/><path d="M${width + 50} ${markY}h-34m0 0l12 -10m-12 10l12 10" fill="none" stroke="${ink()}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><rect x="-2" y="${reached * height + 2}" width="${width + 4}" height="${height - 4}" fill="none" stroke="${c("brand-purple")}" stroke-width="5" rx="8"/></g></svg>`;
}
