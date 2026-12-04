/**
 * The crayon wobble, baked into path points. It replaces the live SVG filter (feTurbulence plus
 * feDisplacementMap), which Safari redraws on the CPU on every theme switch.
 *
 * The noise is the SVG 1.1 reference feTurbulence code (fractalNoise, no stitching), read on its
 * alpha channel. Each point moves by -scale * (A - 0.5) on both axes, the inverse mapping that
 * feDisplacementMap applies when x and y use the same channel.
 */

export interface Crayon {
  baseFrequency: number;
  seed: number;
  /** feDisplacementMap scale, in the user units of the svg the shape sits in. */
  scale: number;
}

/** The hill art: baseFrequency 0.035, seed 3, scale 2.4. */
export const ART: Crayon = { baseFrequency: 0.035, seed: 3, scale: 2.4 };
/** The hill land (crest, river, road): baseFrequency 0.03, seed 5, scale 4. */
export const LAND: Crayon = { baseFrequency: 0.03, seed: 5, scale: 4 };

/** Target gap between the points that replace a segment, in user units. */
const STEP = 2;

// --- feTurbulence, SVG 1.1 reference implementation ---------------------------------------------

const BSIZE = 0x100;
const BM = 0xff;
const PERLIN_N = 0x1000;
const RAND_M = 2147483647;
const RAND_A = 16807;
const RAND_Q = 127773;
const RAND_R = 2836;

interface Lattice {
  /** Lattice selector, doubled so index + 1 never wraps. */
  sel: number[];
  /** Gradients of the alpha channel (channel 3), doubled: [x0, y0, x1, y1, ...]. */
  grad: number[];
}

function random(seed: number): number {
  let result = RAND_A * (seed % RAND_Q) - RAND_R * Math.trunc(seed / RAND_Q);
  if (result <= 0) result += RAND_M;
  return result;
}

function setupSeed(seed: number): number {
  let s = seed;
  if (s <= 0) s = -(s % (RAND_M - 1)) + 1;
  if (s > RAND_M - 1) s = RAND_M - 1;
  return s;
}

function buildLattice(seedIn: number): Lattice {
  let seed = setupSeed(seedIn);
  const sel = new Array<number>(BSIZE + BSIZE + 2).fill(0);
  // The random sequence must run through all four channels, as the reference does.
  let alphaGrad: number[] = [];
  for (let k = 0; k < 4; k++) {
    const grad = new Array<number>((BSIZE + BSIZE + 2) * 2).fill(0);
    for (let i = 0; i < BSIZE; i++) {
      sel[i] = i;
      for (let j = 0; j < 2; j++) {
        seed = random(seed);
        grad[i * 2 + j] = ((seed % (BSIZE + BSIZE)) - BSIZE) / BSIZE;
      }
      const gx = grad[i * 2] ?? 0;
      const gy = grad[i * 2 + 1] ?? 0;
      const s = Math.sqrt(gx * gx + gy * gy);
      grad[i * 2] = gx / s;
      grad[i * 2 + 1] = gy / s;
    }
    if (k === 3) alphaGrad = grad;
  }
  for (let i = BSIZE - 1; i > 0; i--) {
    const k = sel[i] ?? 0;
    seed = random(seed);
    const j = seed % BSIZE;
    sel[i] = sel[j] ?? 0;
    sel[j] = k;
  }
  for (let i = 0; i < BSIZE + 2; i++) {
    sel[BSIZE + i] = sel[i] ?? 0;
    alphaGrad[(BSIZE + i) * 2] = alphaGrad[i * 2] ?? 0;
    alphaGrad[(BSIZE + i) * 2 + 1] = alphaGrad[i * 2 + 1] ?? 0;
  }
  return { sel, grad: alphaGrad };
}

const lattices = new Map<number, Lattice>();

function latticeFor(seed: number): Lattice {
  let lat = lattices.get(seed);
  if (!lat) {
    lat = buildLattice(seed);
    lattices.set(seed, lat);
  }
  return lat;
}

const sCurve = (t: number) => t * t * (3 - 2 * t);
const lerp = (t: number, a: number, b: number) => a + t * (b - a);

function noise2(lat: Lattice, vx: number, vy: number): number {
  const { sel, grad } = lat;
  let t = vx + PERLIN_N;
  const bx0 = Math.trunc(t);
  const bx1 = bx0 + 1;
  const rx0 = t - Math.trunc(t);
  const rx1 = rx0 - 1;
  t = vy + PERLIN_N;
  const by0 = Math.trunc(t);
  const by1 = by0 + 1;
  const ry0 = t - Math.trunc(t);
  const ry1 = ry0 - 1;
  const i = sel[bx0 & BM] ?? 0;
  const j = sel[bx1 & BM] ?? 0;
  const b00 = sel[i + (by0 & BM)] ?? 0;
  const b10 = sel[j + (by0 & BM)] ?? 0;
  const b01 = sel[i + (by1 & BM)] ?? 0;
  const b11 = sel[j + (by1 & BM)] ?? 0;
  const sx = sCurve(rx0);
  const sy = sCurve(ry0);
  const g = (b: number, k: 0 | 1) => grad[b * 2 + k] ?? 0;
  const a = lerp(sx, rx0 * g(b00, 0) + ry0 * g(b00, 1), rx1 * g(b10, 0) + ry0 * g(b10, 1));
  const b = lerp(sx, rx0 * g(b01, 0) + ry1 * g(b01, 1), rx1 * g(b11, 0) + ry1 * g(b11, 1));
  return lerp(sy, a, b);
}

/** Alpha channel of feTurbulence fractalNoise (2 octaves), mapped to 0..1. */
function alphaAt(crayon: Crayon, x: number, y: number): number {
  const lat = latticeFor(crayon.seed);
  let vx = x * crayon.baseFrequency;
  let vy = y * crayon.baseFrequency;
  let sum = 0;
  let ratio = 1;
  for (let octave = 0; octave < 2; octave++) {
    sum += noise2(lat, vx, vy) / ratio;
    vx *= 2;
    vy *= 2;
    ratio *= 2;
  }
  return Math.min(1, Math.max(0, (sum + 1) / 2));
}

// --- path parsing and flattening ----------------------------------------------------------------

type Point = [number, number];
interface Sub {
  pts: Point[];
  closed: boolean;
}

const NUM = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;

class Reader {
  i = 0;
  constructor(private readonly s: string) {}

  skip() {
    while (this.i < this.s.length && /[\s,]/.test(this.s.charAt(this.i))) this.i++;
  }

  atEnd(): boolean {
    this.skip();
    return this.i >= this.s.length;
  }

  letter(): string | null {
    this.skip();
    const c = this.s.charAt(this.i);
    if (/[A-Za-z]/.test(c)) {
      this.i++;
      return c;
    }
    return null;
  }

  hasNumber(): boolean {
    this.skip();
    return /[-+.\d]/.test(this.s.charAt(this.i));
  }

  num(): number {
    this.skip();
    NUM.lastIndex = this.i;
    const m = NUM.exec(this.s);
    if (!m) throw new Error(`wobble: expected a number at ${this.i} in "${this.s}"`);
    this.i = NUM.lastIndex;
    return Number(m[0]);
  }

  /** Arc flags are single characters, so "0 0170 0" reads as flag 0, flag 1, x 70. */
  flag(): boolean {
    this.skip();
    const c = this.s.charAt(this.i);
    if (c !== "0" && c !== "1") throw new Error(`wobble: expected an arc flag at ${this.i}`);
    this.i++;
    return c === "1";
  }
}

const lerpPt = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

function samplesLine(p0: Point, p1: Point): Point[] {
  const n = Math.max(1, Math.ceil(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / STEP));
  const out: Point[] = [];
  for (let i = 1; i <= n; i++) out.push(i === n ? p1 : lerpPt(p0, p1, i / n));
  return out;
}

function polyLength(points: Point[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] ?? points[i] ?? [0, 0];
    const b = points[i] ?? a;
    len += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return len;
}

/** Samples a cubic or quadratic Bezier, given its control points including the start. */
function samplesBezier(ctrl: Point[]): Point[] {
  const n = Math.max(1, Math.ceil(polyLength(ctrl) / STEP));
  const out: Point[] = [];
  const last = ctrl[ctrl.length - 1] ?? [0, 0];
  for (let i = 1; i <= n; i++) {
    if (i === n) {
      out.push(last);
      continue;
    }
    const t = i / n;
    // De Casteljau: works for any degree.
    let pts = ctrl;
    while (pts.length > 1) {
      const next: Point[] = [];
      for (let k = 1; k < pts.length; k++)
        next.push(lerpPt(pts[k - 1] ?? [0, 0], pts[k] ?? [0, 0], t));
      pts = next;
    }
    out.push(pts[0] ?? [0, 0]);
  }
  return out;
}

const angle = (ux: number, uy: number, vx: number, vy: number) => {
  const sign = ux * vy - uy * vx < 0 ? -1 : 1;
  const c = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy));
  return sign * Math.acos(Math.min(1, Math.max(-1, c)));
};

/** SVG 1.1 F.6.5 arc: endpoint form to centre form, then sampled. */
function samplesArc(
  p0: Point,
  rxIn: number,
  ryIn: number,
  deg: number,
  large: boolean,
  sweep: boolean,
  p1: Point,
): Point[] {
  const [x1, y1] = p0;
  const [x2, y2] = p1;
  if (x1 === x2 && y1 === y2) return [];
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0) return [p1];
  const phi = (deg * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx2 = (x1 - x2) / 2;
  const dy2 = (y1 - y2) / 2;
  const x1p = cos * dx2 + sin * dy2;
  const y1p = -sin * dx2 + cos * dy2;
  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  let coef = Math.sqrt(Math.max(0, num / den));
  if (large === sweep) coef = -coef;
  const cxp = (coef * rx * y1p) / ry;
  const cyp = (-coef * ry * x1p) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const ux = (x1p - cxp) / rx;
  const uy = (y1p - cyp) / ry;
  const theta1 = angle(1, 0, ux, uy);
  let dtheta = angle(ux, uy, (-x1p - cxp) / rx, (-y1p - cyp) / ry) % (2 * Math.PI);
  if (!sweep && dtheta > 0) dtheta -= 2 * Math.PI;
  if (sweep && dtheta < 0) dtheta += 2 * Math.PI;
  const n = Math.max(1, Math.ceil((Math.abs(dtheta) * Math.max(rx, ry)) / STEP));
  const out: Point[] = [];
  for (let i = 1; i <= n; i++) {
    if (i === n) {
      out.push(p1);
      continue;
    }
    const th = theta1 + (dtheta * i) / n;
    out.push([
      cx + rx * Math.cos(th) * cos - ry * Math.sin(th) * sin,
      cy + rx * Math.cos(th) * sin + ry * Math.sin(th) * cos,
    ]);
  }
  return out;
}

/** Splits a path into subpaths of points about STEP apart. Handles M L H V C S Q T A Z, any case. */
function flatten(d: string): Sub[] {
  const r = new Reader(d);
  const subs: Sub[] = [];
  let cur: Sub | null = null;
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  let cmd = "";
  let ctrl: Point | null = null; // last control point, for S and T
  let ctrlKind = "";

  const add = (pts: Point[]) => {
    if (!cur) {
      cur = { pts: [[x, y]], closed: false };
      subs.push(cur);
    }
    cur.pts.push(...pts);
    const end = pts[pts.length - 1];
    if (end) [x, y] = end;
  };

  while (!r.atEnd()) {
    const letter = r.letter();
    if (letter) {
      cmd = letter;
    } else if (cmd === "" || cmd.toUpperCase() === "Z" || !r.hasNumber()) {
      throw new Error(`wobble: bad path near ${r.i} in "${d}"`);
    } else if (cmd === "M") {
      cmd = "L"; // implicit lineto after a moveto
    } else if (cmd === "m") {
      cmd = "l";
    }
    const upper = cmd.toUpperCase();
    const rel = cmd !== upper;
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    const prevKind = ctrlKind;
    ctrlKind = "";

    if (upper === "Z") {
      if (cur) {
        add(samplesLine([x, y], [sx, sy]));
        (cur as Sub).closed = true;
        cur = null;
      }
      x = sx;
      y = sy;
      continue;
    }
    if (upper === "M") {
      x = r.num() + ox;
      y = r.num() + oy;
      sx = x;
      sy = y;
      cur = { pts: [[x, y]], closed: false };
      subs.push(cur);
      continue;
    }
    if (upper === "L") {
      const nx = r.num() + ox;
      const ny = r.num() + oy;
      add(samplesLine([x, y], [nx, ny]));
    } else if (upper === "H") {
      const nx = r.num() + (rel ? x : 0);
      add(samplesLine([x, y], [nx, y]));
    } else if (upper === "V") {
      const ny = r.num() + (rel ? y : 0);
      add(samplesLine([x, y], [x, ny]));
    } else if (upper === "C" || upper === "S") {
      let c1: Point;
      if (upper === "S") {
        c1 = prevKind === "C" && ctrl ? [2 * x - ctrl[0], 2 * y - ctrl[1]] : [x, y];
      } else {
        c1 = [r.num() + ox, r.num() + oy];
      }
      const c2: Point = [r.num() + ox, r.num() + oy];
      const end: Point = [r.num() + ox, r.num() + oy];
      add(samplesBezier([[x, y], c1, c2, end]));
      ctrl = c2;
      ctrlKind = "C";
    } else if (upper === "Q" || upper === "T") {
      let c1: Point;
      if (upper === "T") {
        c1 = prevKind === "Q" && ctrl ? [2 * x - ctrl[0], 2 * y - ctrl[1]] : [x, y];
      } else {
        c1 = [r.num() + ox, r.num() + oy];
      }
      const end: Point = [r.num() + ox, r.num() + oy];
      add(samplesBezier([[x, y], c1, end]));
      ctrl = c1;
      ctrlKind = "Q";
    } else if (upper === "A") {
      const rx = r.num();
      const ry = r.num();
      const rot = r.num();
      const large = r.flag();
      const sweep = r.flag();
      const end: Point = [r.num() + ox, r.num() + oy];
      add(samplesArc([x, y], rx, ry, rot, large, sweep, end));
    } else {
      throw new Error(`wobble: unsupported command ${cmd}`);
    }
  }
  return subs;
}

/** Circle as a closed path. */
export function circleToPath(cx: number, cy: number, r: number): string {
  return ellipseToPath(cx, cy, r, r);
}

/** Ellipse as a closed path made of two arcs. */
export function ellipseToPath(cx: number, cy: number, rx: number, ry: number): string {
  return `M${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}Z`;
}

/** Rectangle as a closed path. */
export function rectToPath(x: number, y: number, w: number, h: number): string {
  return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const fmt = (n: number) => n.toFixed(1);

/**
 * The path `d` with its points moved by the crayon noise. Output is M and L pairs (plus Z),
 * one decimal place. Pure and deterministic, so the server and the browser agree.
 */
export function wobble(d: string, crayon: Crayon): string {
  let out = "";
  for (const sub of flatten(d)) {
    const pts = sub.pts.slice();
    if (sub.closed && pts.length > 1) {
      const first = pts[0];
      const last = pts[pts.length - 1];
      if (first && last && first[0] === last[0] && first[1] === last[1]) pts.pop();
    }
    // Points are rounded first, then each step is the difference of two rounded points, so the
    // relative deltas never drift. Relative deltas gzip far smaller than absolute coordinates.
    const moved = pts.map(([px, py]) => {
      const off = -crayon.scale * (alphaAt(crayon, px, py) - 0.5);
      return [round1(px + off), round1(py + off)] as Point;
    });
    const first = moved[0];
    if (!first) continue;
    let steps = "";
    for (let i = 1; i < moved.length; i++) {
      const p = moved[i] ?? first;
      const prev = moved[i - 1] ?? first;
      steps += ` ${fmt(p[0] - prev[0])} ${fmt(p[1] - prev[1])}`;
    }
    out += `M${fmt(first[0])} ${fmt(first[1])}${steps ? `l${steps.trim()}` : ""}${sub.closed ? "Z" : ""}`;
  }
  return out;
}
