import { cn } from "~/shared/lib/utils";

export interface TimerBarProps {
  secondsLeft: number;
  totalSeconds: number;
  className?: string;
}

/**
 * A crayon bar that drains with the round clock. It is a progressbar for assistive tech, but the
 * value is not announced every second: the round screen's live region speaks at 10 and 5 seconds.
 */
export function TimerBar({ secondsLeft, totalSeconds, className }: TimerBarProps) {
  const left = Math.min(totalSeconds, Math.max(0, secondsLeft));
  const low = left <= 5;
  return (
    <div
      role="progressbar"
      aria-label="Time left"
      aria-valuemin={0}
      aria-valuemax={totalSeconds}
      aria-valuenow={left}
      aria-valuetext={`${left} seconds left`}
      data-low={low}
      className={cn(
        "h-5 w-full overflow-hidden rounded-[10px_6px_10px_6px/6px_10px_6px_10px] border-3 border-border bg-secondary",
        className,
      )}
    >
      <div
        className={cn(
          "h-full origin-left transition-[width] duration-200 ease-linear motion-reduce:transition-none",
          low ? "bg-destructive" : "bg-mode-daily",
        )}
        style={{ width: `${(left / totalSeconds) * 100}%` }}
      />
    </div>
  );
}
