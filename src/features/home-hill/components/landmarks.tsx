import { cn } from "~/shared/lib/utils";

/** Crayon outline: a dark ink in both themes, like the prototype's #2a1f3a. */
const INK = "stroke-shadow";
const WOBBLE = "url(#home-wob)";

/** The crayon wobble filter the hill art uses. Render once per page. */
export function WobbleFilter() {
  return (
    <svg aria-hidden="true" focusable="false" className="absolute size-0">
      <defs>
        <filter id="home-wob" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="3" />
          <feDisplacementMap in="SourceGraphic" scale="2.4" />
        </filter>
        <filter
          id="home-wob-land"
          filterUnits="userSpaceOnUse"
          x="-100"
          y="-100"
          width="5000"
          height="2000"
        >
          <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="5" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </defs>
    </svg>
  );
}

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
      <g filter={WOBBLE} className={cn(INK, "dark:hidden")}>
        <path
          d="M60 6v14M60 100v14M6 60h14M100 60h14M22 22l10 10M88 88l10 10M98 22L88 32M32 88L22 98"
          className="stroke-pumpkin"
          strokeWidth="5"
        />
        <circle cx="60" cy="60" r="28" className="fill-mode-daily" />
        <circle cx="50" cy="55" r="3" className="fill-shadow stroke-none" />
        <circle cx="70" cy="55" r="3" className="fill-shadow stroke-none" />
        <path d="M48 67q12 10 24 0" fill="none" />
      </g>
      <g filter={WOBBLE} className={cn(INK, "hidden dark:inline")}>
        <path d="M66 24a34 34 0 1026 50 28 28 0 01-26-50z" className="fill-house-lemon" />
        <circle cx="62" cy="62" r="3" className="fill-shadow stroke-none" />
        <path d="M60 74q6 4 12 0" fill="none" />
      </g>
    </svg>
  );
}

/** A puffy cloud by day; a few stars by night. */
export function Cloud({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 150 56" aria-hidden="true" focusable="false" className={className}>
      <path
        d="M14 48q-12-2-8-14 4-10 18-8 6-18 28-14 12-10 30-2 18-6 26 8 18 0 18 14 0 12-16 16z"
        className={cn("fill-house-white dark:hidden", INK)}
        strokeWidth="2.6"
        filter={WOBBLE}
      />
      <g className="hidden fill-house-lemon dark:inline">
        <path d="M20 20l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />
        <path d="M90 10l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" />
        <path d="M130 34l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" />
      </g>
    </svg>
  );
}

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
      <g
        filter={WOBBLE}
        className={cn(INK, "origin-[20%_90%] motion-safe:animate-kite")}
        strokeWidth="2.6"
        strokeLinejoin="round"
      >
        <path d="M44 8l26 26-26 28-20-28z" className="fill-house-red" />
        <path d="M44 8v54M24 34h46" fill="none" />
        <path d="M44 8l26 26-26 0z" className="fill-mode-daily" />
        <path d="M44 62q6 8 0 14t4 12" fill="none" className="stroke-house-blue" strokeWidth="3" />
        <path d="M40 70l8 4-8 4zM44 84l8 4-8 4z" className="fill-mode-draw" strokeWidth="1.8" />
      </g>
    </svg>
  );
}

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
      <g filter={WOBBLE} className={INK} strokeWidth="2.4">
        <path d="M186 121q6-28 26-32t30 12 14 20z" className="fill-stratum-2" />
        <path d="M204 99l3-3M226 103l4-2M216 93l2-3" fill="none" strokeWidth="2" />
        <ellipse cx="155" cy="121" rx="44" ry="11" className="fill-stratum-2" />
        <ellipse cx="155" cy="121" rx="31" ry="6.5" className="fill-hole" />
        <path d="M112 124l5-1M196 125l5 1M176 129l4-1" fill="none" strokeWidth="2" />
      </g>
      <g className="motion-safe:animate-bob">
        <g filter={WOBBLE} className={INK} strokeWidth="2.6">
          <path
            d="M34 118V64a35 35 0 0170 0v54l-9-8-9 8-8-8-9 8-8-8-9 8-9-8z"
            className="fill-house-white"
          />
          <ellipse cx="58" cy="66" rx="4" ry="6" className="fill-shadow stroke-none" />
          <ellipse cx="80" cy="66" rx="4" ry="6" className="fill-shadow stroke-none" />
          <path d="M60 82q9 7 18 0" fill="none" />
        </g>
        <g filter={WOBBLE} className={INK} strokeWidth="2.6" transform="rotate(30 122 66)">
          <path d="M118 30v42" className="stroke-pole" strokeWidth="6" />
          <path d="M118 30v42" fill="none" strokeWidth="1.4" />
          <path d="M108 72h20l-3 22q-7 6-14 0z" className="fill-pumpkin" />
          <path d="M112 26h12" strokeWidth="4" />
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
  const x = 14;
  const w = 82;
  const h = 60 + (index % 3) * 6;
  const b = 120;
  const t = b - h;
  const cx = x + w / 2;
  const ghosts = Math.min(2, Math.ceil(players / 3));
  return (
    <svg
      viewBox="0 0 110 124"
      aria-hidden="true"
      focusable="false"
      className={cn("block h-auto w-full overflow-visible", className)}
    >
      <g filter={WOBBLE} className={INK} strokeWidth="2.4" strokeLinejoin="round">
        <rect x={x + w * 0.68} y={t - 30} width="11" height="24" className="fill-pole" />
        <path
          d={`M${x + w * 0.68 + 5} ${t - 36}q-6-6 0-10t0-10`}
          fill="none"
          className="stroke-muted-foreground motion-safe:animate-chimney"
          strokeLinecap="round"
          style={{ animationDelay: `${(index % 5) * 0.5}s` }}
        />
        <rect x={x} y={t} width={w} height={h} className={wall} />
        <path d={`M${x - 8} ${t + 2}L${cx} ${t - 32}L${x + w + 8} ${t + 2}z`} className={roof} />
        <rect
          x={x + 9}
          y={t + 11}
          width="20"
          height="18"
          className="fill-window dark:drop-shadow-[0_0_5px_var(--color-window)]"
        />
        <rect
          x={x + w - 29}
          y={t + 11}
          width="20"
          height="18"
          className="fill-window dark:drop-shadow-[0_0_5px_var(--color-window)]"
        />
        <path d={`M${x + 19} ${t + 11}v18M${x + 9} ${t + 20}h20`} fill="none" strokeWidth="1.8" />
        {ghosts > 1 ? (
          <path
            d={`M${x + 14} ${t + 29}v-8a5 5 0 0110 0v8z`}
            className="fill-house-white"
            strokeWidth="1.6"
          />
        ) : null}
        <path
          d={`M${x + w - 25} ${t + 29}v-9a6 6 0 0112 0v9z`}
          className="fill-house-white"
          strokeWidth="1.6"
        />
        <path
          d={`M${cx - 8} ${b}v-21q0-6 8-6t8 6v21`}
          className="fill-tier-1"
          strokeLinejoin="round"
        />
        <circle cx={cx + 4} cy={b - 10} r="1.6" className="fill-mode-daily stroke-none" />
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

/** The prize tool: an auger with a wooden handle. */
export function AugerIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" className={className}>
      <g filter={WOBBLE} className={INK} strokeWidth="2.4" strokeLinecap="round">
        <path d="M20 12h24" className="stroke-pole" strokeWidth="6" />
        <path d="M32 12v14" strokeWidth="3" />
        <path d="M28 26h8l-1 24-3 6-3-6z" className="fill-stratum-4" />
        <path d="M28 32l8 4M28 40l8 4M28 48l6 3" fill="none" strokeWidth="1.8" />
      </g>
    </svg>
  );
}
