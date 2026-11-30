import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { cn } from "~/shared/lib/utils";
import { layerLabel, type WeekBar } from "../view-model";

const STRATUM_FILL: Record<number, string> = {
  1: "bg-stratum-1",
  2: "bg-stratum-2",
  3: "bg-stratum-3",
  4: "bg-stratum-4",
  5: "bg-stratum-5",
  6: "bg-stratum-6",
  7: "bg-stratum-7",
  8: "bg-stratum-8",
  9: "bg-stratum-9",
};

/** "Last 7 digs": one bar per played day, as tall as its depth and coloured by its deepest layer. */
export function WeekChart({ bars, className }: { bars: WeekBar[]; className?: string }) {
  return (
    <StickerCard
      role="region"
      aria-labelledby="week-title"
      className={cn("flex-1 gap-1 py-3.5", className)}
    >
      <h2 id="week-title" className="m-0 font-heading text-3xl leading-tight">
        Last 7 digs
      </h2>
      <p className="m-0 text-sm text-muted-foreground">
        Depth per day. The colour is the deepest layer reached that day.
      </p>
      {bars.length === 0 ? (
        <p className="m-0 mt-3">No digs yet. Your first daily run shows up here.</p>
      ) : (
        <ul className="m-0 mt-2.5 flex min-h-[180px] flex-1 list-none gap-[clamp(6px,1.4vw,22px)] p-0">
          {bars.map((bar) => (
            <li key={bar.date} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <span className="font-pixel text-[13px] whitespace-nowrap min-[700px]:text-base">
                {bar.metres} m
              </span>
              <span
                aria-hidden="true"
                className="relative flex w-full max-w-[72px] flex-1 flex-col justify-end overflow-hidden rounded-md border-2 border-border bg-chip"
              >
                <i
                  className={cn("block border-t-2 border-border", STRATUM_FILL[bar.stratum])}
                  style={{ height: `${bar.heightPercent}%` }}
                />
              </span>
              <span className="text-sm font-bold">{bar.day}</span>
              <span className="sr-only">, deepest layer {layerLabel(bar.layer)}</span>
            </li>
          ))}
        </ul>
      )}
    </StickerCard>
  );
}
