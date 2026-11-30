import { cn } from "~/shared/lib/utils";

/** The crayon hill: sky, sun or moon, clouds, two hills and a few wisps. Decorative only. */
export function HillScene({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 960 360"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
      className={cn("block size-full", className)}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Light: sun */}
      <g className="dark:hidden">
        <circle cx="700" cy="80" r="34" className="fill-primary stroke-border" strokeWidth="4" />
        <path
          d="M700 28v-10M700 142v-10M634 80h-10M766 80h10M653 33l-7-7M747 127l-7-7M747 33l7-7M653 127l-7 7"
          className="stroke-border"
          strokeWidth="4"
          fill="none"
        />
        <path
          d="M130 78q-16-2-12-16 6-14 22-10 8-18 30-12 16-10 34 0 18-4 24 12 18 2 14 18-2 8-14 8z"
          className="fill-card stroke-border"
          strokeWidth="3.5"
        />
        <path
          d="M560 50q-12-2-8-12 4-10 16-8 6-14 22-8 12-6 24 2 14 0 16 12 12 4 8 14-2 6-10 6z"
          className="fill-card stroke-border"
          strokeWidth="3.5"
        />
      </g>
      {/* Dark: moon and stars */}
      <g className="hidden dark:block">
        <circle
          cx="800"
          cy="70"
          r="46"
          className="fill-mode-daily/25 motion-safe:animate-moon-glow"
        />
        <path
          d="M818 98a34 34 0 1 1-26-62 28 28 0 0 0 26 62z"
          className="fill-mode-daily stroke-border"
          strokeWidth="4"
        />
        {[
          [120, 50],
          [250, 90],
          [380, 40],
          [520, 80],
          [640, 36],
          [920, 120],
          [60, 130],
        ].map(([x, y]) => (
          <path
            key={`${x}-${y}`}
            d={`M${x} ${(y ?? 0) - 7}l2 5 5 2-5 2-2 5-2-5-5-2 5-2z`}
            className="fill-mode-daily"
          />
        ))}
      </g>
      {/* Far hill */}
      <path
        d="M0 230q120-70 260-40t240-40q140-50 260 10 120 40 200-10V360H0z"
        className="fill-success/35 stroke-border dark:fill-brand-purple/35"
        strokeWidth="4"
      />
      {/* Near hill */}
      <path
        d="M0 270q140-80 300-50t300-20q140-24 360 40V360H0z"
        className="fill-success/65 stroke-border dark:fill-secondary"
        strokeWidth="5"
      />
      {/* Grass tufts */}
      <g className="stroke-success dark:stroke-brand-purple-ink" strokeWidth="3" fill="none">
        <path d="M70 330l-4-14M70 330l2-16M70 330l8-12" />
        <path d="M380 340l-4-14M380 340l2-16M380 340l8-12" />
        <path d="M640 335l-4-14M640 335l2-16M640 335l8-12" />
        <path d="M880 340l-4-14M880 340l2-16M880 340l8-12" />
      </g>
      {/* Ghost wisps */}
      <g className="fill-card/80 stroke-border" strokeWidth="3">
        <path
          className="motion-safe:animate-wisp-bob"
          d="M210 190q-14 0-14 16v22l8-6 8 6 8-6 8 6v-22q0-16-18-16z"
        />
        <path
          className="motion-safe:animate-wisp-bob [animation-delay:-2s]"
          d="M720 170q-12 0-12 14v18l7-5 7 5 7-5 7 5v-18q0-14-16-14z"
        />
      </g>
    </svg>
  );
}
