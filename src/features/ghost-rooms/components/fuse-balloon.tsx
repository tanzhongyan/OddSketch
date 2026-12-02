import { TimerBar } from "~/shared/components/crayon/timer-bar";
import { cn } from "~/shared/lib/utils";
import { type BalloonStage, balloonScale, balloonStage, secondsLeft } from "../lib/balloon";

export type BalloonOutcome = "running" | "popped" | "passed";

export interface FuseBalloonProps {
  /** Share of the fuse used, 0 to 1, from the server's fuse duration. */
  share: number;
  fuseMs: number;
  /** Server turn/fuse sequence number; changes when a power-up refills the fuse. */
  seq?: number;
  outcome?: BalloonOutcome;
  reducedMotion?: boolean;
  /** The seconds and stepping bar under reduced motion; off when the screen shows its own count. */
  showSeconds?: boolean;
  className?: string;
}

const stageLabel: Record<BalloonStage, string> = {
  calm: "The fuse is calm",
  wobbling: "The fuse is burning",
  worried: "The fuse is running low",
  panicked: "The fuse is about to pop",
};

const stageMotion: Record<BalloonStage, string> = {
  calm: "animate-balloon-breathe",
  wobbling: "animate-balloon-wobble",
  worried: "animate-balloon-shake",
  panicked: "animate-balloon-shake",
};

function Face({ stage, popped }: { stage: BalloonStage; popped: boolean }) {
  const stroke = { stroke: "currentColor", strokeWidth: 3, strokeLinecap: "round" as const };
  if (popped) {
    return (
      <g {...stroke} fill="none">
        <path d="M34 40l10 10m0-10L34 50M56 40l10 10m0-10L56 50" />
        <path d="M40 68q10-8 20 0" />
      </g>
    );
  }
  const eye = stage === "calm" ? 3 : stage === "wobbling" ? 5 : 6.5;
  return (
    <g {...stroke} fill="none">
      <circle cx="38" cy="46" r={eye} className="fill-card" />
      <circle cx="62" cy="46" r={eye} className="fill-card" />
      <circle cx="38" cy="46" r="1.8" fill="currentColor" />
      <circle cx="62" cy="46" r="1.8" fill="currentColor" />
      {stage === "worried" || stage === "panicked" ? <path d="M30 36l12 4M70 36l-12 4" /> : null}
      {stage === "calm" ? <path d="M40 64q10 9 20 0" /> : null}
      {stage === "wobbling" ? <path d="M42 66h16" /> : null}
      {stage === "worried" ? <path d="M40 70q10-7 20 0" /> : null}
      {stage === "panicked" ? <path d="M38 68q4-5 8 0t8 0 8 0" /> : null}
    </g>
  );
}

/**
 * The fuse as a crayon pumpkin balloon. It inflates with the share of the fuse used, and its
 * face and motion change by stage, so colour is never the only signal. A seconds number shows
 * only under reduced motion, beside a bar that steps once a second.
 */
export function FuseBalloon({
  share,
  fuseMs,
  seq = 0,
  outcome = "running",
  reducedMotion = false,
  showSeconds = true,
  className,
}: FuseBalloonProps) {
  const stage = balloonStage(share);
  const popped = outcome === "popped";
  const scale = outcome === "running" ? balloonScale(share, reducedMotion) : 1;
  const hot = stage === "worried" || stage === "panicked";
  const left = secondsLeft(fuseMs, share);
  const label = popped
    ? "The pumpkin popped"
    : outcome === "passed"
      ? "The turn passed"
      : stageLabel[stage];

  return (
    <div
      data-fuse-balloon
      data-fuse-seq={seq}
      data-fuse-share={share.toFixed(3)}
      className={cn("flex flex-col items-center gap-1", className)}
    >
      <div
        role="img"
        aria-label={label}
        className="relative flex size-24 items-center justify-center min-[900px]:size-28"
      >
        <div
          key={seq}
          className="size-full origin-center transition-[scale] duration-200 motion-reduce:transition-none"
          style={{ scale }}
        >
          <div
            className={cn(
              "size-full origin-center",
              outcome === "running" && !reducedMotion && stageMotion[stage],
              popped && !reducedMotion && "animate-balloon-pop",
              outcome === "passed" && !reducedMotion && "animate-balloon-deflate",
            )}
          >
            <svg
              viewBox="0 0 100 100"
              className="size-full overflow-visible text-border"
              aria-hidden="true"
            >
              <path
                d="M50 18q-2-8 6-12"
                fill="none"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <path
                d="M48 18q6-6 12 0"
                className="fill-mode-daily"
                stroke="currentColor"
                strokeWidth="3"
              />
              <ellipse
                cx="50"
                cy="55"
                rx={popped ? 42 : 36}
                ry={popped ? 24 : 34}
                strokeWidth="4"
                stroke="currentColor"
                className={cn(hot || popped ? "fill-pumpkin-hot" : "fill-pumpkin")}
              />
              <path
                d="M50 22q-12 33 0 66M50 22q12 33 0 66"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                opacity="0.5"
              />
              <Face stage={stage} popped={popped} />
              {outcome === "running" && stage === "panicked" && !reducedMotion ? (
                <g className="fill-sky-scene" stroke="currentColor" strokeWidth="1.5">
                  <path d="M22 30q3 6 0 9t-3-9z" className="animate-sweat-drop" />
                  <path
                    d="M80 28q3 6 0 9t-3-9z"
                    className="animate-sweat-drop [animation-delay:-0.35s]"
                  />
                </g>
              ) : null}
              <path d="M50 88q-6 8 2 10" fill="none" stroke="currentColor" strokeWidth="2" />
            </svg>
          </div>
        </div>
        {popped ? (
          <span
            className="absolute -top-2 font-heading text-4xl text-pumpkin-ink"
            aria-hidden="true"
          >
            POP!
          </span>
        ) : null}
      </div>
      {showSeconds && reducedMotion && outcome === "running" ? (
        <div className="flex w-28 flex-col items-center gap-1">
          <span className="font-heading text-3xl leading-none">{left}</span>
          <TimerBar
            secondsLeft={left}
            totalSeconds={Math.max(1, Math.ceil(fuseMs / 1000))}
            className="h-3"
          />
        </div>
      ) : null}
    </div>
  );
}
