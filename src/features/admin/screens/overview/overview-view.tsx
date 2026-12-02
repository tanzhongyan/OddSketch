"use client";

import type { RouteOutput } from "@repo/shared/contract";
import { HelpCircle } from "lucide-react";
import { useId } from "react";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "~/shared/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/shared/components/ui/select";
import { DataTable, type DataTableColumn } from "../../components/data-table";
import { DateRangeField } from "../../components/date-range-field";
import { type ErrorInfo, formatCountOrNoData, formatPercent } from "../../lib/format";

export type OverviewDay = RouteOutput<"admin.analytics.overview">[number];
export type TopLabelRow = RouteOutput<"admin.analytics.topLabels">[number];
export type AdSlotDayRow = RouteOutput<"admin.analytics.ads">[number];

export interface MetricDefinition {
  key: string;
  label: string;
  definition: string;
  barClass: string;
}

const OVERVIEW_METRICS: readonly MetricDefinition[] = [
  {
    key: "dailyDiggers",
    label: "Daily diggers",
    definition: "Distinct players with a stored ranked Daily round on that UTC date.",
    barClass: "bg-mode-daily",
  },
  {
    key: "firstTimePlayers",
    label: "First-time players",
    definition: "Players created on that UTC date.",
    barClass: "bg-brand-purple",
  },
  {
    key: "activationRate",
    label: "Activation rate",
    definition:
      "First-time players with an activated Product_Event that day divided by players created that day.",
    barClass: "bg-success",
  },
  {
    key: "shareRate",
    label: "Share rate",
    definition: "share_copied Product_Events divided by daily diggers on that UTC date.",
    barClass: "bg-mode-draw",
  },
  {
    key: "roomMatchesFinished",
    label: "Room matches",
    definition: "Stored multiplayer room match results finished on that UTC date.",
    barClass: "bg-pumpkin",
  },
  {
    key: "requestVotesCast",
    label: "Request votes",
    definition: "Doodle Request votes cast on that UTC date.",
    barClass: "bg-tier-4",
  },
];

function DefinitionTip({ label, definition }: { label: string; definition: string }) {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={`Definition of ${label}`}
            className="ml-1 inline-flex size-6 align-middle text-muted-foreground hover:text-foreground"
          />
        }
      >
        <HelpCircle aria-hidden="true" className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent className="w-64 border-2 border-border bg-card">
        <PopoverTitle className="font-bold text-foreground">{label}</PopoverTitle>
        <p className="m-0 text-xs text-muted-foreground">{definition}</p>
      </PopoverContent>
    </Popover>
  );
}

function MetricBarCell({
  formatted,
  value,
  max,
  barClass,
}: {
  formatted: string;
  value: number | null;
  max: number;
  barClass: string;
}) {
  if (value === null) {
    return <span className="text-muted-foreground">No data</span>;
  }
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="flex min-w-24 flex-col gap-1">
      <span className="font-mono text-sm font-bold">{formatted}</span>
      <div
        aria-hidden="true"
        className="h-2 w-full overflow-hidden rounded-full border border-border/50 bg-secondary"
      >
        <div className={`h-full ${barClass}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Pure helper: computes period summary averages/totals or null when no non-null rows exist. */
export function summarizeOverview(days: readonly OverviewDay[]) {
  const sumOrNull = (vals: (number | null)[]): number | null => {
    const valid = vals.filter((v): v is number => v !== null);
    if (valid.length === 0) return null;
    return valid.reduce((acc, n) => acc + n, 0);
  };
  const avgOrNull = (vals: (number | null)[]): number | null => {
    const valid = vals.filter((v): v is number => v !== null);
    if (valid.length === 0) return null;
    return valid.reduce((acc, n) => acc + n, 0) / valid.length;
  };
  return {
    dailyDiggers: sumOrNull(days.map((d) => d.dailyDiggers)),
    firstTimePlayers: sumOrNull(days.map((d) => d.firstTimePlayers)),
    activationRate: avgOrNull(days.map((d) => d.activationRate)),
    shareRate: avgOrNull(days.map((d) => d.shareRate)),
    roomMatchesFinished: sumOrNull(days.map((d) => d.roomMatchesFinished)),
    requestVotesCast: sumOrNull(days.map((d) => d.requestVotesCast)),
  };
}

export interface OverviewViewProps {
  from: string;
  to: string;
  today?: string;
  onRangeChange: (next: { from: string; to: string }) => void;
  days: readonly OverviewDay[];
  daysLoading?: boolean;
  daysError?: ErrorInfo | null;
  onRetryDays?: () => void;
  labelDate: string;
  labelRound: number;
  onLabelDateChange: (date: string) => void;
  onLabelRoundChange: (round: number) => void;
  topLabels: readonly TopLabelRow[];
  topLabelsLoading?: boolean;
  topLabelsError?: ErrorInfo | null;
  onRetryTopLabels?: () => void;
  ads: readonly AdSlotDayRow[];
  adsLoading?: boolean;
  adsError?: ErrorInfo | null;
  onRetryAds?: () => void;
}

/** Presentational Overview & Analytics screen. */
export function OverviewView({
  from,
  to,
  today,
  onRangeChange,
  days,
  daysLoading = false,
  daysError = null,
  onRetryDays,
  labelDate,
  labelRound,
  onLabelDateChange,
  onLabelRoundChange,
  topLabels,
  topLabelsLoading = false,
  topLabelsError = null,
  onRetryTopLabels,
  ads,
  adsLoading = false,
  adsError = null,
  onRetryAds,
}: OverviewViewProps) {
  const labelDateId = useId();
  const labelRoundId = useId();

  const summary = summarizeOverview(days);
  const maxDiggers = Math.max(0, ...days.map((d) => d.dailyDiggers ?? 0));
  const maxFirstTime = Math.max(0, ...days.map((d) => d.firstTimePlayers ?? 0));
  const maxMatches = Math.max(0, ...days.map((d) => d.roomMatchesFinished ?? 0));
  const maxVotes = Math.max(0, ...days.map((d) => d.requestVotesCast ?? 0));
  const maxShare = Math.max(1, ...days.map((d) => d.shareRate ?? 0));
  const maxLabelCount = Math.max(0, ...topLabels.map((l) => l.count));
  const maxImpressions = Math.max(0, ...ads.map((a) => a.impressions ?? 0));

  const metricByKey = Object.fromEntries(OVERVIEW_METRICS.map((m) => [m.key, m])) as Record<
    string,
    MetricDefinition
  >;

  const dailyColumns: DataTableColumn<OverviewDay>[] = [
    {
      key: "date",
      header: "Date (UTC)",
      mobileLabel: "Date",
      cell: (row) => <span className="font-mono font-bold">{row.date}</span>,
    },
    {
      key: "dailyDiggers",
      mobileLabel: "Daily diggers",
      header: (
        <span className="inline-flex items-center">
          Daily diggers
          <DefinitionTip
            label={metricByKey.dailyDiggers?.label ?? "Daily diggers"}
            definition={metricByKey.dailyDiggers?.definition ?? ""}
          />
        </span>
      ),
      cell: (row) => (
        <MetricBarCell
          formatted={formatCountOrNoData(row.dailyDiggers)}
          value={row.dailyDiggers}
          max={maxDiggers}
          barClass="bg-mode-daily"
        />
      ),
    },
    {
      key: "firstTimePlayers",
      mobileLabel: "First-time players",
      header: (
        <span className="inline-flex items-center">
          First-time
          <DefinitionTip
            label={metricByKey.firstTimePlayers?.label ?? "First-time players"}
            definition={metricByKey.firstTimePlayers?.definition ?? ""}
          />
        </span>
      ),
      cell: (row) => (
        <MetricBarCell
          formatted={formatCountOrNoData(row.firstTimePlayers)}
          value={row.firstTimePlayers}
          max={maxFirstTime}
          barClass="bg-brand-purple"
        />
      ),
    },
    {
      key: "activationRate",
      mobileLabel: "Activation rate",
      header: (
        <span className="inline-flex items-center">
          Activation
          <DefinitionTip
            label={metricByKey.activationRate?.label ?? "Activation rate"}
            definition={metricByKey.activationRate?.definition ?? ""}
          />
        </span>
      ),
      cell: (row) => (
        <MetricBarCell
          formatted={formatPercent(row.activationRate)}
          value={row.activationRate}
          max={1}
          barClass="bg-success"
        />
      ),
    },
    {
      key: "shareRate",
      mobileLabel: "Share rate",
      header: (
        <span className="inline-flex items-center">
          Share rate
          <DefinitionTip
            label={metricByKey.shareRate?.label ?? "Share rate"}
            definition={metricByKey.shareRate?.definition ?? ""}
          />
        </span>
      ),
      cell: (row) => (
        <MetricBarCell
          formatted={formatPercent(row.shareRate)}
          value={row.shareRate}
          max={maxShare}
          barClass="bg-mode-draw"
        />
      ),
    },
    {
      key: "roomMatchesFinished",
      mobileLabel: "Room matches",
      header: (
        <span className="inline-flex items-center">
          Matches
          <DefinitionTip
            label={metricByKey.roomMatchesFinished?.label ?? "Room matches"}
            definition={metricByKey.roomMatchesFinished?.definition ?? ""}
          />
        </span>
      ),
      cell: (row) => (
        <MetricBarCell
          formatted={formatCountOrNoData(row.roomMatchesFinished)}
          value={row.roomMatchesFinished}
          max={maxMatches}
          barClass="bg-pumpkin"
        />
      ),
    },
    {
      key: "requestVotesCast",
      mobileLabel: "Request votes",
      header: (
        <span className="inline-flex items-center">
          Votes
          <DefinitionTip
            label={metricByKey.requestVotesCast?.label ?? "Request votes"}
            definition={metricByKey.requestVotesCast?.definition ?? ""}
          />
        </span>
      ),
      cell: (row) => (
        <MetricBarCell
          formatted={formatCountOrNoData(row.requestVotesCast)}
          value={row.requestVotesCast}
          max={maxVotes}
          barClass="bg-tier-4"
        />
      ),
    },
  ];

  const topLabelColumns: DataTableColumn<TopLabelRow>[] = [
    {
      key: "label",
      header: "Label",
      cell: (row) => <span className="font-bold">{row.label.replaceAll("_", " ")}</span>,
    },
    {
      key: "count",
      header: "Submissions",
      cell: (row) => (
        <MetricBarCell
          formatted={formatCountOrNoData(row.count)}
          value={row.count}
          max={maxLabelCount}
          barClass="bg-brand-purple"
        />
      ),
    },
  ];

  const adColumns: DataTableColumn<AdSlotDayRow>[] = [
    {
      key: "date",
      header: "Date (UTC)",
      cell: (row) => <span className="font-mono font-bold">{row.date}</span>,
    },
    {
      key: "slot",
      header: "Ad slot",
      cell: (row) => <span className="font-mono text-sm font-bold">{row.slot}</span>,
    },
    {
      key: "impressions",
      header: "Impressions",
      cell: (row) => (
        <MetricBarCell
          formatted={formatCountOrNoData(row.impressions)}
          value={row.impressions}
          max={maxImpressions}
          barClass="bg-mode-daily"
        />
      ),
    },
    {
      key: "houseCards",
      header: "House cards",
      cell: (row) => (
        <span className="font-mono text-sm font-bold">{formatCountOrNoData(row.houseCards)}</span>
      ),
    },
    {
      key: "houseCardRate",
      header: "House-card rate",
      cell: (row) => (
        <MetricBarCell
          formatted={formatPercent(row.houseCardRate)}
          value={row.houseCardRate}
          max={1}
          barClass="bg-pumpkin"
        />
      ),
    },
  ];

  const summaryCards = [
    {
      metric: metricByKey.dailyDiggers,
      value: formatCountOrNoData(summary.dailyDiggers),
      sub: "Total in range",
    },
    {
      metric: metricByKey.firstTimePlayers,
      value: formatCountOrNoData(summary.firstTimePlayers),
      sub: "Total in range",
    },
    {
      metric: metricByKey.activationRate,
      value: formatPercent(summary.activationRate),
      sub: "Daily average",
    },
    {
      metric: metricByKey.shareRate,
      value: formatPercent(summary.shareRate),
      sub: "Daily average",
    },
    {
      metric: metricByKey.roomMatchesFinished,
      value: formatCountOrNoData(summary.roomMatchesFinished),
      sub: "Total in range",
    },
    {
      metric: metricByKey.requestVotesCast,
      value: formatCountOrNoData(summary.requestVotesCast),
      sub: "Total in range",
    },
  ];

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 font-heading text-4xl leading-tight">Overview</h1>
          <p className="m-0 text-base text-muted-foreground">
            Daily play, activation, share rate, top labels, and ad slot house-card rates.
          </p>
        </div>
        <DateRangeField from={from} to={to} today={today} onChange={onRangeChange} />
      </header>

      <section
        aria-label="Period summary"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {summaryCards.map(({ metric, value, sub }) =>
          metric ? (
            <StickerCard key={metric.key} className="gap-1.5 py-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-muted-foreground">{metric.label}</span>
                <DefinitionTip label={metric.label} definition={metric.definition} />
              </div>
              <p className="m-0 font-mono text-3xl leading-none font-bold text-foreground tabular-nums">
                {value}
              </p>
              <p className="m-0 text-xs text-muted-foreground">{sub}</p>
            </StickerCard>
          ) : null,
        )}
      </section>

      <section aria-labelledby="daily-metrics-heading" className="flex flex-col gap-3">
        <h2 id="daily-metrics-heading" className="m-0 font-heading text-3xl">
          Daily activity
        </h2>
        <DataTable
          caption="Daily activity metrics by UTC date"
          columns={dailyColumns}
          rows={days}
          rowKey={(row) => row.date}
          loading={daysLoading}
          error={daysError}
          onRetry={onRetryDays}
          emptyTitle="No data"
          emptyDescription="No daily diggers, matches, or votes were recorded in this date range."
        />
      </section>

      <section aria-labelledby="top-labels-heading" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="top-labels-heading" className="m-0 font-heading text-3xl">
              Top 20 labels
            </h2>
            <p className="m-0 text-sm text-muted-foreground">
              Most drawn labels for a single Daily date and round.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1">
              <Label
                htmlFor={labelDateId}
                className="text-xs font-bold text-muted-foreground uppercase"
              >
                Date
              </Label>
              <Input
                id={labelDateId}
                type="date"
                value={labelDate}
                onChange={(event) => onLabelDateChange(event.target.value)}
                className="h-10 w-40 border-2 border-border bg-card"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label
                htmlFor={labelRoundId}
                className="text-xs font-bold text-muted-foreground uppercase"
              >
                Round
              </Label>
              <Select
                value={String(labelRound)}
                onValueChange={(val) => {
                  const parsed = Number(val);
                  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 7) {
                    onLabelRoundChange(parsed);
                  }
                }}
              >
                <SelectTrigger
                  id={labelRoundId}
                  className="h-10 w-32 border-2 border-border bg-card"
                >
                  <SelectValue>Round {labelRound}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5, 6, 7].map((round) => (
                    <SelectItem key={round} value={String(round)}>
                      Round {round}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
        <DataTable
          caption="Top 20 drawn labels for the selected date and round"
          columns={topLabelColumns}
          rows={topLabels}
          rowKey={(row) => row.label}
          loading={topLabelsLoading}
          error={topLabelsError}
          onRetry={onRetryTopLabels}
          emptyTitle="No data"
          emptyDescription="No ranked drawings were submitted for this date and round."
        />
      </section>

      <section aria-labelledby="ad-slots-heading" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="ad-slots-heading" className="m-0 font-heading text-3xl">
            Ad slots &amp; house cards
          </h2>
          <p className="m-0 text-sm text-muted-foreground">
            First-party impressions and house-card fallback rates per slot and UTC day.
          </p>
        </div>
        <DataTable
          caption="Ad slot impressions and house-card rate by UTC date"
          columns={adColumns}
          rows={ads}
          rowKey={(row) => `${row.date}:${row.slot}`}
          loading={adsLoading}
          error={adsError}
          onRetry={onRetryAds}
          emptyTitle="No data"
          emptyDescription="No ad slot impressions or house cards were logged in this date range."
        />
      </section>
    </div>
  );
}
