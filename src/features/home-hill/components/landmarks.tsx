import { cn } from "~/shared/lib/utils";
import { ART, circleToPath, ellipseToPath, rectToPath, wobble } from "../wobble";

/** Crayon outline: a dark ink in both themes, like the prototype's #2a1f3a. */
const INK = "stroke-shadow";

// The crayon wobble is baked into the points (see ../wobble.ts), so no SVG filter is needed.
// Static shapes are computed once at module load.

const SUN = {
  rays: wobble(
    "M60 6v14M60 100v14M6 60h14M100 60h14M22 22l10 10M88 88l10 10M98 22L88 32M32 88L22 98",
    ART,
  ),
  face: wobble(circleToPath(60, 60, 28), ART),
  eyeL: wobble(circleToPath(50, 55, 3), ART),
  eyeR: wobble(circleToPath(70, 55, 3), ART),
  smile: wobble("M48 67q12 10 24 0", ART),
};

const MOON = {
  body: wobble("M66 24a34 34 0 1026 50 28 28 0 01-26-50z", ART),
  eye: wobble(circleToPath(62, 62, 3), ART),
  smile: wobble("M60 74q6 4 12 0", ART),
};

/** Smiling sun by day, a crescent moon with stars by night. */
export function SunMoon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      aria-hidden="true"
      focusable="false"
      className={className}
      strokeLinecap="round"
      strokeWidth="2.6"
    >
      <g className={cn(INK, "dark:hidden")}>
        <path d={SUN.rays} fill="none" className="stroke-pumpkin" strokeWidth="5" />
        <path d={SUN.face} className="fill-mode-daily" />
        <path d={SUN.eyeL} className="fill-shadow stroke-none" />
        <path d={SUN.eyeR} className="fill-shadow stroke-none" />
        <path d={SUN.smile} fill="none" />
      </g>
      <g className={cn(INK, "hidden dark:inline")}>
        <path d={MOON.body} className="fill-house-lemon" />
        <path d={MOON.eye} className="fill-shadow stroke-none" />
        <path d={MOON.smile} fill="none" />
      </g>
    </svg>
  );
}

const CLOUD = wobble(
  "M14 48q-12-2-8-14 4-10 18-8 6-18 28-14 12-10 30-2 18-6 26 8 18 0 18 14 0 12-16 16z",
  ART,
);

/** A puffy cloud by day; a few stars by night. */
export function Cloud({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 150 56" aria-hidden="true" focusable="false" className={className}>
      <path d={CLOUD} className={cn("fill-house-white dark:hidden", INK)} strokeWidth="2.6" />
      <g className="hidden fill-house-lemon dark:inline">
        <path d="M20 20l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />
        <path d="M90 10l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" />
        <path d="M130 34l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" />
      </g>
    </svg>
  );
}

const KITE = {
  body: wobble("M44 8l26 26-26 28-20-28z", ART),
  spine: wobble("M44 8v54M24 34h46", ART),
  top: wobble("M44 8l26 26-26 0z", ART),
  tail: wobble("M44 62q6 8 0 14t4 12", ART),
  bows: wobble("M40 70l8 4-8 4zM44 84l8 4-8 4z", ART),
};

/** A diamond kite on a dashed string. */
export function Kite({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 170" aria-hidden="true" focusable="false" className={className}>
      <path
        d="M44 62q-10 40 6 64t-22 44"
        fill="none"
        className="stroke-foreground"
        strokeWidth="2"
        strokeDasharray="5 4"
      />
      <g className="origin-[20%_90%] motion-safe:animate-kite">
        <g className={INK} strokeWidth="2.6" strokeLinejoin="round">
          <path d={KITE.body} className="fill-house-red" />
          <path d={KITE.spine} fill="none" />
          <path d={KITE.top} className="fill-mode-daily" />
          <path d={KITE.tail} fill="none" className="stroke-house-blue" strokeWidth="3" />
          <path d={KITE.bows} className="fill-mode-draw" strokeWidth="1.8" />
        </g>
      </g>
    </svg>
  );
}

const DIG = {
  mound: wobble("M186 121q6-28 26-32t30 12 14 20z", ART),
  mountLines: wobble("M204 99l3-3M226 103l4-2M216 93l2-3", ART),
  dirt: wobble(ellipseToPath(155, 121, 44, 11), ART),
  hole: wobble(ellipseToPath(155, 121, 31, 6.5), ART),
  pebbles: wobble("M112 124l5-1M196 125l5 1M176 129l4-1", ART),
  ghost: wobble("M34 118V64a35 35 0 0170 0v54l-9-8-9 8-8-8-9 8-8-8-9 8-9-8z", ART),
  ghostEyeL: wobble(ellipseToPath(58, 66, 4, 6), ART),
  ghostEyeR: wobble(ellipseToPath(80, 66, 4, 6), ART),
  ghostSmile: wobble("M60 82q9 7 18 0", ART),
  shaft: wobble("M118 30v42", ART),
  grip: wobble("M118 30v42", ART),
  head: wobble("M108 72h20l-3 22q-7 6-14 0z", ART),
  handle: wobble("M112 26h12", ART),
};

/** The dig site: the player's ghost with a shovel beside the hole and the dirt mound. */
export function DigSite({ dug, className }: { dug: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 260 130"
      aria-hidden="true"
      focusable="false"
      className={cn("block h-auto w-full overflow-visible", className)}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <g className={INK} strokeWidth="2.4">
        <path d={DIG.mound} className="fill-stratum-2" />
        <path d={DIG.mountLines} fill="none" strokeWidth="2" />
        <path d={DIG.dirt} className="fill-stratum-2" />
        <path d={DIG.hole} className="fill-hole" />
        <path d={DIG.pebbles} fill="none" strokeWidth="2" />
      </g>
      <g className="motion-safe:animate-bob">
        <g className={INK} strokeWidth="2.6">
          <path d={DIG.ghost} className="fill-house-white" />
          <path d={DIG.ghostEyeL} className="fill-shadow stroke-none" />
          <path d={DIG.ghostEyeR} className="fill-shadow stroke-none" />
          <path d={DIG.ghostSmile} fill="none" />
        </g>
        <g className={INK} strokeWidth="2.6" transform="rotate(30 122 66)">
          <path d={DIG.shaft} fill="none" className="stroke-pole" strokeWidth="6" />
          <path d={DIG.grip} fill="none" strokeWidth="1.4" />
          <path d={DIG.head} className="fill-pumpkin" />
          <path d={DIG.handle} fill="none" strokeWidth="4" />
        </g>
      </g>
      {dug ? null : (
        <path
          d="M140 104q15-10 30 0"
          fill="none"
          className="stroke-foreground"
          strokeWidth="2"
          strokeDasharray="4 4"
        />
      )}
    </svg>
  );
}

/** Wall and roof colour pairs, picked by the house's place on the hill. */
const HOUSE_COLOURS = [
  ["fill-house-white", "fill-house-red"],
  ["fill-mode-draw", "fill-house-blue"],
  ["fill-house-white", "fill-brand-purple"],
  ["fill-mode-daily", "fill-pumpkin"],
  ["fill-house-sky", "fill-house-green"],
  ["fill-house-peach", "fill-house-wine"],
  ["fill-house-lilac", "fill-tier-4"],
  ["fill-house-lemon", "fill-tier-1"],
] as const;

/** Every part of one doodle house, with the wobble baked in. Depends only on the index and ghosts. */
function houseShapes(index: number, ghosts: number) {
  const x = 14;
  const w = 82;
  const h = 60 + (index % 3) * 6;
  const b = 120;
  const t = b - h;
  const cx = x + w / 2;
  const chimneyX = x + w * 0.68;
  return {
    chimney: wobble(rectToPath(chimneyX, t - 30, 11, 24), ART),
    smoke: wobble(`M${chimneyX + 5} ${t - 36}q-6-6 0-10t0-10`, ART),
    walls: wobble(rectToPath(x, t, w, h), ART),
    roof: wobble(`M${x - 8} ${t + 2}L${cx} ${t - 32}L${x + w + 8} ${t + 2}z`, ART),
    windowL: wobble(rectToPath(x + 9, t + 11, 20, 18), ART),
    windowR: wobble(rectToPath(x + w - 29, t + 11, 20, 18), ART),
    mullion: wobble(`M${x + 19} ${t + 11}v18M${x + 9} ${t + 20}h20`, ART),
    ghostL: ghosts > 1 ? wobble(`M${x + 14} ${t + 29}v-8a5 5 0 0110 0v8z`, ART) : "",
    ghostR: wobble(`M${x + w - 25} ${t + 29}v-9a6 6 0 0112 0v9z`, ART),
    door: wobble(`M${cx - 8} ${b}v-21q0-6 8-6t8 6v21`, ART),
    knob: wobble(circleToPath(cx + 4, b - 10, 1.6), ART),
  };
}

/** One doodle house: walls, roof, lit windows, a door and a smoking chimney. */
export function HouseArt({
  index,
  players,
  className,
}: {
  index: number;
  players: number;
  className?: string;
}) {
  const [wall, roof] = HOUSE_COLOURS[index % HOUSE_COLOURS.length] ?? HOUSE_COLOURS[0];
  const ghosts = Math.min(2, Math.ceil(players / 3));
  const s = houseShapes(index, ghosts);
  return (
    <svg
      viewBox="0 0 110 124"
      aria-hidden="true"
      focusable="false"
      className={cn("block h-auto w-full overflow-visible", className)}
    >
      <g className={INK} strokeWidth="2.4" strokeLinejoin="round">
        <path d={s.chimney} className="fill-pole" />
        <path
          d={s.smoke}
          fill="none"
          className="stroke-muted-foreground motion-safe:animate-chimney"
          strokeLinecap="round"
          style={{ animationDelay: `${(index % 5) * 0.5}s` }}
        />
        <path d={s.walls} className={wall} />
        <path d={s.roof} className={roof} />
        <path
          d={s.windowL}
          className="fill-window dark:drop-shadow-[0_0_5px_var(--color-window)]"
        />
        <path
          d={s.windowR}
          className="fill-window dark:drop-shadow-[0_0_5px_var(--color-window)]"
        />
        <path d={s.mullion} fill="none" strokeWidth="1.8" />
        {ghosts > 1 ? <path d={s.ghostL} className="fill-house-white" strokeWidth="1.6" /> : null}
        <path d={s.ghostR} className="fill-house-white" strokeWidth="1.6" />
        <path d={s.door} className="fill-tier-1" strokeLinejoin="round" />
        <path d={s.knob} className="fill-mode-daily stroke-none" />
      </g>
    </svg>
  );
}

/** The cup-and-ghost icon next to the requester line. */
export function CupIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      className={className}
      fill="none"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g className="stroke-wood-ink">
        <path d="M5 10h11v5a4 4 0 01-4 4H9a4 4 0 01-4-4z" />
        <path d="M16 11h1.5a2 2 0 010 4H16M9 4q-1 2 0 3M12 4q-1 2 0 3" />
      </g>
    </svg>
  );
}
