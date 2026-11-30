import type { DailyHistory } from "~/features/shop";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { layerLabel, newestFirst, shortDate } from "../view-model";
import { RegionError } from "./async-notice";

export interface HistoryListProps {
  /** `null` while loading. */
  rows: DailyHistory | null;
  error?: boolean;
  onRetry?: () => void;
}

/** The last days of Daily Dig, newest first: date, layer, rounds and metres. */
export function HistoryList({ rows, error = false, onRetry = () => {} }: HistoryListProps) {
  if (error) {
    return <RegionError message="Your history did not load." onRetry={onRetry} />;
  }
  if (rows === null) {
    return (
      <div role="status" aria-label="Loading history" className="flex flex-col gap-2">
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} className="h-12 w-full" />
        ))}
      </div>
    );
  }
  if (rows.length === 0) {
    return (
      <StickerCard variant="dashed" className="max-w-md gap-2 py-4">
        <p className="m-0 font-heading text-2xl">Nothing dug yet</p>
        <CrayonLink href="/daily">Start today's dig</CrayonLink>
      </StickerCard>
    );
  }
  return (
    <ol className="m-0 flex list-none flex-col gap-2 p-0">
      {newestFirst(rows).map((day) => (
        <li
          key={day.date}
          className="grid grid-cols-[auto_1fr_auto] items-baseline gap-x-4 border-b-2 border-dashed border-border/40 py-2"
        >
          <span className="font-bold">{shortDate(day.date)}</span>
          <span className="min-w-0 text-muted-foreground">
            {layerLabel(day.layer)} · {day.roundsPlayed}{" "}
            {day.roundsPlayed === 1 ? "round" : "rounds"}
          </span>
          <span className="text-right font-heading text-2xl tabular-nums">{day.totalMetres} m</span>
        </li>
      ))}
    </ol>
  );
}
