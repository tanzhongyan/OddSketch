"use client";

import { DATE_RANGE_MAX_DAYS } from "@repo/shared/contract";
import { useId } from "react";
import { Button } from "~/shared/components/ui/button";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import { defaultDateRange, utcToday, validateDateRange } from "../lib/format";

export interface DateRangeFieldProps {
  from: string;
  to: string;
  maxDays?: number;
  today?: string;
  onChange: (next: { from: string; to: string }) => void;
}

/** Two UTC date inputs bounded by a 90-day span with quick 7/30/90-day presets. */
export function DateRangeField({
  from,
  to,
  maxDays = DATE_RANGE_MAX_DAYS,
  today,
  onChange,
}: DateRangeFieldProps) {
  const fromId = useId();
  const toId = useId();
  const errorId = useId();
  const error = validateDateRange(from, to, maxDays);
  const anchorToday = today ?? utcToday();

  return (
    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
      <legend className="sr-only">Date range</legend>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor={fromId} className="text-xs font-bold text-muted-foreground uppercase">
            From
          </Label>
          <Input
            id={fromId}
            type="date"
            value={from}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => onChange({ from: event.target.value, to })}
            className="h-10 w-40 border-2 border-border bg-card"
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={toId} className="text-xs font-bold text-muted-foreground uppercase">
            To
          </Label>
          <Input
            id={toId}
            type="date"
            value={to}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => onChange({ from, to: event.target.value })}
            className="h-10 w-40 border-2 border-border bg-card"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[7, 30, 90].map((days) => (
            <Button
              key={days}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onChange(defaultDateRange(anchorToday, days))}
              className="min-h-10 border-2 border-border bg-card px-3 font-bold"
            >
              Last {days}d
            </Button>
          ))}
        </div>
      </div>
      {error ? (
        <p id={errorId} role="alert" className="m-0 text-sm font-bold text-destructive">
          {error}
        </p>
      ) : (
        <p className="m-0 text-xs text-muted-foreground">UTC dates, up to {maxDays} days apart.</p>
      )}
    </fieldset>
  );
}
