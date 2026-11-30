import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { guessText } from "~/shared/components/crayon/submit-state";
import { Button } from "~/shared/components/ui/button";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { cn } from "~/shared/lib/utils";
import type { LoadStatus, RunDistribution } from "../run/model";

export interface OthersDrewProps {
  distribution: RunDistribution | undefined;
  status: LoadStatus;
  prompt: string;
  yourLabel: string | null;
  onRetry: () => void;
  onNext: () => void;
  nextLabel: string;
  className?: string;
}

/**
 * What other players drew for the round's theme: counts and percents only, never a player, a
 * score or a drawing (R8.2). Social information, so it shows no tier.
 */
export function OthersDrew({
  distribution,
  status,
  prompt,
  yourLabel,
  onRetry,
  onNext,
  nextLabel,
  className,
}: OthersDrewProps) {
  const rows =
    distribution === undefined
      ? []
      : [
          ...distribution.top.slice(0, 8),
          ...(distribution.other.count > 0
            ? [{ label: "other", ...distribution.other, isOther: true }]
            : []),
        ];
  const alone = status === "success" && distribution !== undefined && distribution.total <= 1;

  return (
    <StickerCard className={cn("gap-3 py-4", className)}>
      <h2 className="m-0 font-heading text-2xl leading-tight">
        What others drew
        <span className="block font-sans text-base font-normal text-muted-foreground">
          {prompt}
        </span>
      </h2>

      {status === "pending" ? (
        <div role="status" aria-label="Loading the chart" className="flex flex-col gap-2">
          {["a", "b", "c", "d"].map((k) => (
            <Skeleton key={k} className="h-7 w-full" />
          ))}
        </div>
      ) : null}

      {status === "error" ? (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="m-0">Could not load the chart. Try again.</p>
          <Button type="button" variant="outline" className="min-h-11" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : null}

      {alone ? <p className="m-0 text-lg">You are the first dig of the day.</p> : null}

      {status === "success" && !alone ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {rows.map((row) => {
            const mine = !("isOther" in row) && row.label === yourLabel;
            return (
              <li key={row.label} className="flex flex-col gap-0.5">
                <div className="flex items-baseline justify-between gap-2 text-base">
                  <span className={cn(mine && "font-bold")}>
                    {guessText(row.label)}
                    {mine ? <span className="ml-2 text-sm text-brand-purple-ink">you</span> : null}
                  </span>
                  <span className="font-pixel text-lg">
                    {row.count} · {row.percent}%
                  </span>
                </div>
                <div aria-hidden="true" className="h-3 rounded-sm bg-secondary">
                  <div
                    className={cn("h-full rounded-sm", mine ? "bg-brand-purple" : "bg-mode-daily")}
                    style={{ width: `${Math.min(100, row.percent)}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      <CrayonButton tone="daily" size="lg" onClick={onNext} className="mt-1 self-start">
        {nextLabel}
      </CrayonButton>
    </StickerCard>
  );
}
