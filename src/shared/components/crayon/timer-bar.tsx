import { Timer } from "lucide-react";
import { cn } from "~/shared/lib/utils";

export interface TimerBarProps {
  secondsLeft: number;
  totalSeconds: number;
  /** `clock` is the stopwatch readout ("0:07") of the round header; `bar` drains. */
  variant?: "bar" | "clock";
  className?: string;
}

function clockText(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * A crayon bar that drains with the round clock. It is a progressbar for assistive tech, but the
 * value is not announced every second: the round screen's live region speaks at 10 and 5 seconds.
 */
export function TimerBar({ secondsLeft, totalSeconds, variant = "bar", className }: TimerBarProps) {
  const left = Math.min(totalSeconds, Math.max(0, secondsLeft));
  const low = left <= 5;
  const progress = {
    role: "progressbar",
    "aria-label": "Time left",
    "aria-valuemin": 0,
    "aria-valuemax": totalSeconds,
    "aria-valuenow": left,
    "aria-valuetext": `${left} seconds left`,
    "data-low": low,
  } as const;
  if (variant === "clock") {
    return (
      <div
        {...progress}
        className={cn(
          "inline-flex shrink-0 items-center justify-end gap-2 font-pixel text-[26px] leading-none tabular-nums min-[700px]:min-w-24 min-[700px]:text-3xl",
          low ? "text-destructive" : "text-foreground",
          className,
        )}
      >
        <Timer aria-hidden="true" className="size-7" strokeWidth={2.5} />
        {clockText(left)}
      </div>
    );
  }
  return (
    <div
      {...progress}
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
