import { cn } from "~/shared/lib/utils";

const base = "block h-auto w-full overflow-visible";

/** A mound with a dark shaft, a ladder and a spade. Daily Dig. */
export function ShaftArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 140"
      aria-hidden="true"
      focusable="false"
      className={cn(base, className)}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10 130q10-60 90-64t90 64z" className="fill-wood stroke-border" strokeWidth="4" />
      <ellipse
        cx="100"
        cy="100"
        rx="38"
        ry="16"
        className="fill-hole stroke-border"
        strokeWidth="4"
      />
      <path
        d="M86 96v26M114 96v26M86 104h28M86 114h28"
        className="stroke-wood"
        strokeWidth="4"
        fill="none"
      />
      <g strokeWidth="4" className="stroke-border">
        <path d="M150 112l22-52" fill="none" />
        <path d="M160 56l22 10-8 18-22-10z" className="fill-mode-daily" />
      </g>
      <path
        d="M32 112l8-10M44 118l6-8M60 126l-4-8"
        className="stroke-border"
        strokeWidth="3"
        fill="none"
      />
    </svg>
  );
}

/** A little house with a lit window, a smoking chimney and a pumpkin. Ghost Rooms. */
export function HouseArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 140"
      aria-hidden="true"
      focusable="false"
      className={cn(base, className)}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g className="fill-card stroke-border" strokeWidth="4">
        <path d="M130 52V28h18v36z" className="fill-wood" />
        <path d="M34 126V68h132v58z" className="fill-mode-draw/40" />
        <path d="M22 72L100 18l78 54z" className="fill-mode-multiplayer" />
      </g>
      <g className="fill-mode-daily stroke-border" strokeWidth="4">
        <rect x="48" y="84" width="30" height="26" rx="3" />
        <path d="M63 84v26M48 97h30" fill="none" />
      </g>
      <path
        d="M104 126V96q0-12 14-12t14 12v30z"
        className="fill-hole stroke-border"
        strokeWidth="4"
      />
      <g className="stroke-border" strokeWidth="3.5">
        <path
          d="M150 126q-18 0-18-12t18-12 18 12-18 12z"
          className="fill-pumpkin"
          transform="translate(8 0)"
        />
        <path d="M158 100q2-8 8-8" fill="none" />
      </g>
      <g className="fill-card/80">
        <circle cx="139" cy="22" r="6" className="motion-safe:animate-smoke-rise" />
        <circle
          cx="143"
          cy="22"
          r="5"
          className="motion-safe:animate-smoke-rise [animation-delay:-2s]"
        />
      </g>
    </svg>
  );
}

/** A notice board on two posts with pinned papers. Doodle Requests. */
export function BoardArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 140"
      aria-hidden="true"
      focusable="false"
      className={cn(base, className)}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g className="fill-wood stroke-border" strokeWidth="4">
        <path d="M54 130V70h10v60zM136 130V70h10v60z" />
        <path d="M24 18h152v72H24z" />
      </g>
      <g className="fill-card stroke-border" strokeWidth="3.5">
        <path d="M38 28h50v52H38z" transform="rotate(-3 63 54)" />
        <path d="M104 30h56v48h-56z" transform="rotate(2 132 54)" />
      </g>
      <path d="M48 56q8-14 16 0t14-6" className="stroke-mode-draw" strokeWidth="4" fill="none" />
      <path
        d="M114 66q10-18 20 0t14-8"
        className="stroke-mode-multiplayer"
        strokeWidth="4"
        fill="none"
      />
      <circle cx="63" cy="30" r="3.5" className="fill-pumpkin-hot stroke-border" strokeWidth="2" />
      <circle cx="132" cy="32" r="3.5" className="fill-mode-daily stroke-border" strokeWidth="2" />
    </svg>
  );
}
