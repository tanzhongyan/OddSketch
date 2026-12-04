import { useMemo } from "react";
import { cn } from "~/shared/lib/utils";
import { LAND, wobble } from "../wobble";

type Point = readonly [number, number];

/** A smooth Catmull-Rom curve through the points, as SVG cubic segments. */
function smoothPath(points: readonly Point[]): string {
  const first = points[0];
  if (!first) return "";
  let d = `M${first[0]} ${first[1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i] ?? first;
    const p1 = points[i] ?? first;
    const p2 = points[i + 1] ?? p1;
    const p3 = points[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0]} ${p2[1]}`;
  }
  return d;
}

const fillTo = (d: string, w: number, h: number) => `${d}L${w + 20} ${h + 20}L-20 ${h + 20}z`;

function Band({
  points,
  w,
  h,
  fill,
  dots,
}: {
  points: readonly Point[];
  w: number;
  h: number;
  fill: string;
  dots: string;
}) {
  const crest = smoothPath(points);
  const crestWobbled = useMemo(() => wobble(crest, LAND), [crest]);
  return (
    <>
      <path d={fillTo(crest, w, h)} className={fill} />
      <path d={fillTo(crest, w, h)} fill={`url(#${dots})`} />
      <path
        d={crestWobbled}
        fill="none"
        className="stroke-shadow"
        strokeWidth="5.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function River({ points }: { points: readonly Point[] }) {
  const d = useMemo(() => wobble(smoothPath(points), LAND), [points]);
  const common = {
    d,
    fill: "none",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    vectorEffect: "non-scaling-stroke",
  } as const;
  return (
    <g>
      <path {...common} className="stroke-shadow" strokeWidth="32" />
      <path {...common} className="stroke-river" strokeWidth="23" />
      <path
        {...common}
        transform="translate(0 -3)"
        className="stroke-river-highlight"
        strokeWidth="2.6"
        strokeDasharray="14 34"
      />
    </g>
  );
}

/** Speckle patterns: grass flicks and dots in the hatch and dot tokens of each hill. */
function Speckles({ id, hatch, dot }: { id: string; hatch: string; dot: string }) {
  return (
    <pattern id={id} width="58" height="46" patternUnits="userSpaceOnUse">
      <path
        d="M6 14l2-6M30 34l1-6M44 12l3-5M18 40l-2-5"
        className={hatch}
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="22" cy="12" r="1.7" className={dot} />
      <circle cx="50" cy="30" r="1.4" className={dot} />
      <circle cx="8" cy="32" r="1.2" className={dot} />
    </pattern>
  );
}

function SpeckleDefs({ prefix }: { prefix: string }) {
  return (
    <defs>
      <Speckles id={`${prefix}-far`} hatch="stroke-hill-far-hatch" dot="fill-hill-back-dot" />
      <Speckles id={`${prefix}-back`} hatch="stroke-hill-back-hatch" dot="fill-hill-back-dot" />
      <Speckles id={`${prefix}-front`} hatch="stroke-hill-front-hatch" dot="fill-hill-front-dot" />
    </defs>
  );
}

const W = 1440;
const H = 620;

/* Desktop crests in a 1440 by 620 box anchored to the bottom of the screen. */
const FAR: Point[] = [
  [-20, 140],
  [200, 118],
  [430, 150],
  [640, 120],
  [820, 110],
  [1000, 80],
  [1200, 44],
  [1460, 26],
];
const BACK: Point[] = [
  [-20, 250],
  [220, 262],
  [500, 300],
  [770, 250],
  [1040, 300],
  [1250, 330],
  [1460, 340],
];
const RIVER: Point[] = [
  [-40, 360],
  [180, 352],
  [420, 388],
  [640, 400],
  [900, 404],
  [1120, 398],
  [1480, 384],
];
const FRONT: Point[] = [
  [-20, 404],
  [260, 412],
  [520, 422],
  [760, 402],
  [1000, 416],
  [1250, 428],
  [1460, 414],
];

/**
 * The hill under the three places at 1180 px and up: a far hill, a darker back hill, a river,
 * then the light front hill with a dirt road down from the village. Decorative only.
 */
export function DesktopLand({ className, extend = 0 }: { className?: string; extend?: number }) {
  // `extend` adds px under the front hill for the billboard row. The crests keep their y values.
  const h = H + extend;
  // The road runs on down to the new bottom along its own slopes: left edge (-70, 120), right edge
  // (30, -100) from its bottom corner, and the rut (-40, 80). Its width, outline and dashes stay as they are.
  const dy = h - 640;
  const roadLeft = 450 - (70 * dy) / 120;
  const roadRight = 570 - (30 * dy) / 100;
  const rutX = 520 - (40 * (h - 620)) / 80;
  const roadD = `M580 406C560 470 520 520 ${roadLeft} ${h}H${roadRight}C600 540 620 470 612 406z`;
  const road = useMemo(() => wobble(roadD, LAND), [roadD]);
  return (
    <svg
      viewBox={`0 0 ${W} ${h}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      className={cn("pointer-events-none block w-full overflow-visible", className)}
      style={{ height: h }}
    >
      <SpeckleDefs prefix="dl" />
      <Band points={FAR} w={W} h={H} fill="fill-hill-far" dots="dl-far" />
      <Band points={BACK} w={W} h={H} fill="fill-hill-back" dots="dl-back" />
      <River points={RIVER} />
      <Band points={FRONT} w={W} h={h} fill="fill-hill-front" dots="dl-front" />
      <path
        d={road}
        className="fill-road stroke-shadow"
        strokeWidth="3"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={`M596 416C584 480 560 540 ${rutX} ${h}`}
        fill="none"
        className="stroke-road-rut"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeDasharray="10 14"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

const SW = 400;
const SH = 240;

/** Plain grass with speckles, filling the box it sits in. `id` keeps the pattern id unique on the page. */
export function GrassLayer({ id, className }: { id: string; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      data-grass-layer=""
      className={cn("pointer-events-none absolute inset-0 size-full", className)}
    >
      <Speckles id={`${id}-front`} hatch="stroke-hill-front-hatch" dot="fill-hill-front-dot" />
      <rect width="100%" height="100%" className="fill-hill-front" />
      <rect width="100%" height="100%" fill={`url(#${id}-front)`} />
    </svg>
  );
}

/** A full-width river band, 40 px tall, in the same river style as the desktop river. */
export function RiverBand({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 400 40"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      data-river-band=""
      className={cn("pointer-events-none block h-10 w-full overflow-visible", className)}
    >
      <River
        points={[
          [-20, 20],
          [120, 16],
          [280, 24],
          [420, 18],
        ]}
      />
    </svg>
  );
}

/**
 * The ground behind the Daily Dig place: a back hill and a front hill.
 * `id` keeps the speckle pattern ids unique on the page.
 */
export function StackedGround({ id, className }: { id: string; className?: string }) {
  const back: Point[] = [
    [-20, 40],
    [120, 22],
    [220, 16],
    [320, 26],
    [420, 34],
  ];
  const front: Point[] = [
    [-20, 96],
    [80, 84],
    [200, 78],
    [320, 84],
    [420, 92],
  ];
  return (
    <svg
      viewBox={`0 0 ${SW} ${SH}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      className={cn("pointer-events-none block size-full overflow-visible", className)}
    >
      <SpeckleDefs prefix={id} />
      <Band points={back} w={SW} h={SH} fill="fill-hill-back" dots={`${id}-back`} />
      <Band points={front} w={SW} h={SH} fill="fill-hill-front" dots={`${id}-front`} />
    </svg>
  );
}
