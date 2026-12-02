import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { cn } from "~/shared/lib/utils";
import { type HistoryRow, layerLabel, type WeekBar } from "../view-model";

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

/** "Last 7 digs": depth bars by layer plus newest-first daily history with Assisted tags. */
export function WeekChart({
  bars,
  rows = [],
  className,
}: {
  bars: WeekBar[];
  rows?: HistoryRow[];
  className?: string;
}) {
  return (
    <StickerCard
      role="region"
      aria-labelledby="week-title"
      className={cn("flex-1 gap-2 py-3.5", className)}
    >
      <h2 id="week-title" className="m-0 font-heading text-3xl leading-tight">
        Last 7 digs
      </h2>
      <p className="m-0 text-sm text-muted-foreground">
        Depth per day. The colour is the deepest layer reached that day.
      </p>
      {bars.length === 0 ? (
        <div className="mt-2 flex flex-col gap-2">
          <p className="m-0 font-bold">Nothing dug yet</p>
          <CrayonLink look="button" tone="daily" href="/daily" className="self-start">
            Play Daily Dig
          </CrayonLink>
        </div>
      ) : (
        <>
          <ul className="m-0 mt-2 flex min-h-[160px] flex-1 list-none gap-[clamp(6px,1.4vw,22px)] p-0">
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
                <span className="sr-only">
                  , deepest layer {layerLabel(bar.layer)}
                  {bar.assisted ? ", Assisted" : ""}
                </span>
              </li>
            ))}
          </ul>
          {rows.length > 0 ? (
            <ul
              aria-label="Daily dig history"
              className="m-0 mt-2 flex list-none flex-col divide-y-2 divide-dashed divide-border/40 border-t-2 border-border p-0 pt-2"
            >
              {rows.map((row) => (
                <li
                  key={row.date}
                  className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-2 py-2 text-base min-[700px]:text-sm"
                >
                  <span className="font-bold">{row.dateLabel}</span>
                  <span className="text-muted-foreground">{row.layerLabel}</span>
                  <span className="flex items-center gap-2">
                    {row.assisted ? (
                      <span className="inline-flex min-h-6 items-center rounded-full border-2 border-rarity-ink bg-rarity-epic px-2.5 text-xs font-bold text-rarity-ink">
                        Assisted
                      </span>
                    ) : null}
                    <span className="font-pixel text-base">
                      {row.metres.toLocaleString("en")} m
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </StickerCard>
  );
}
