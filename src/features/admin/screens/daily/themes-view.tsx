"use client";

import { type Mood, TIER_METRES, TIER_NAMES } from "@repo/shared/contract";
import { ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Badge } from "~/shared/components/ui/badge";
import { Button } from "~/shared/components/ui/button";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/shared/components/ui/select";
import { DataTable, type DataTableColumn } from "../../components/data-table";
import { DateRangeField } from "../../components/date-range-field";
import { type ErrorInfo, formatPercent } from "../../lib/format";
import {
  buildThemeRows,
  type MergedThemeRow,
  THEME_MOODS,
  type ThemeFailRateRow,
  type ThemeSort,
} from "./daily-helpers";

export interface ThemesViewProps {
  from: string;
  to: string;
  today?: string;
  onRangeChange: (next: { from: string; to: string }) => void;
  rates: readonly ThemeFailRateRow[];
  loading?: boolean;
  error?: ErrorInfo | null;
  onRetry?: () => void;
}

const SORT_LABELS: Record<ThemeSort, string> = {
  failRateDesc: "Highest fail rate",
  failRateAsc: "Lowest fail rate",
  nameAsc: "Name (A–Z)",
  nameDesc: "Name (Z–A)",
};

/** Read-only Themes & Fail Rates table with sorting, filters, and expandable class tiers. */
export function ThemesView({
  from,
  to,
  today,
  onRangeChange,
  rates,
  loading = false,
  error = null,
  onRetry,
}: ThemesViewProps) {
  const [mood, setMood] = useState<Mood | "all">("all");
  const [useFilter, setUseFilter] = useState<"all" | "D" | "DG">("all");
  const [sort, setSort] = useState<ThemeSort>("failRateDesc");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const rows = useMemo(
    () => buildThemeRows(rates, { mood, use: useFilter, search, sort }),
    [rates, mood, useFilter, search, sort],
  );

  const expandedRow = expandedId ? (rows.find((r) => r.theme.id === expandedId) ?? null) : null;

  const columns: DataTableColumn<MergedThemeRow>[] = [
    {
      key: "name",
      header: "Theme",
      cell: (row) => {
        const isOpen = expandedId === row.theme.id;
        return (
          <div className="flex flex-col gap-0.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={isOpen}
              onClick={() => setExpandedId(isOpen ? null : row.theme.id)}
              className="h-auto justify-start px-0 py-0.5 text-left font-bold whitespace-normal hover:bg-transparent"
            >
              {isOpen ? (
                <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
              ) : (
                <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
              )}
              <span>{row.theme.prompt}</span>
            </Button>
            <span className="pl-5 font-mono text-xs text-muted-foreground">{row.theme.id}</span>
          </div>
        );
      },
    },
    {
      key: "mood",
      header: "Mood",
      cell: (row) => (
        <Badge variant="secondary" className="border border-border font-bold">
          {row.theme.mood}
        </Badge>
      ),
    },
    {
      key: "use",
      header: "Use",
      cell: (row) => (
        <span className="text-sm font-medium">
          {row.theme.use === "DG" ? "Daily + Rooms" : "Daily only"}
        </span>
      ),
    },
    {
      key: "classes",
      header: "Classes",
      align: "right",
      cell: (row) => <span className="font-mono font-bold">{row.theme.classes.length}</span>,
    },
    {
      key: "rounds",
      header: "Rounds",
      align: "right",
      cell: (row) => (
        <span className="font-mono font-bold">{row.rounds.toLocaleString("en-US")}</span>
      ),
    },
    {
      key: "failRate",
      header: "Fail rate",
      align: "right",
      cell: (row) =>
        row.failRate === null ? (
          <span className="text-xs font-medium text-muted-foreground">Not enough rounds</span>
        ) : (
          <span className="font-mono font-bold text-destructive">
            {formatPercent(row.failRate)} ({row.failRounds})
          </span>
        ),
    },
    {
      key: "timeoutShare",
      header: "Timeouts",
      align: "right",
      cell: (row) =>
        row.timeoutShare === null ? (
          <span className="text-xs font-medium text-muted-foreground">Not enough rounds</span>
        ) : (
          <span className="font-mono font-bold">{formatPercent(row.timeoutShare)}</span>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="m-0 font-heading text-4xl leading-tight">Themes &amp; fail rates</h1>
            <p className="m-0 text-base text-muted-foreground">
              Read-only prompt catalogue (themes, classes, and fixed tiers change via pull request).
              Select a theme to inspect its classes and confirmed counts.
            </p>
          </div>
          <Link
            href="/admin/daily"
            className="inline-flex min-h-10 items-center rounded-lg border-2 border-border bg-card px-4 text-sm font-bold text-foreground shadow-[2px_3px_0_var(--color-shadow)] hover:bg-secondary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Back to schedule
          </Link>
        </div>

        <DateRangeField from={from} to={to} today={today} onChange={onRangeChange} />

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-52 flex-1 flex-col gap-1">
            <Label
              htmlFor="themes-search"
              className="text-xs font-bold text-muted-foreground uppercase"
            >
              Search
            </Label>
            <Input
              id="themes-search"
              type="search"
              value={search}
              placeholder="Filter by theme prompt or id..."
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 border-2 border-border bg-card"
            />
          </div>

          <div className="flex flex-col gap-1">
            <Label
              htmlFor="themes-mood"
              className="text-xs font-bold text-muted-foreground uppercase"
            >
              Mood
            </Label>
            <Select
              value={mood}
              onValueChange={(val) => {
                if (val) setMood(val as Mood | "all");
              }}
            >
              <SelectTrigger id="themes-mood" className="h-10 w-36 border-2 border-border bg-card">
                <SelectValue>{mood === "all" ? "All moods" : mood}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All moods</SelectItem>
                {THEME_MOODS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1">
            <Label
              htmlFor="themes-use"
              className="text-xs font-bold text-muted-foreground uppercase"
            >
              Use
            </Label>
            <Select
              value={useFilter}
              onValueChange={(val) => {
                if (val) setUseFilter(val as "all" | "D" | "DG");
              }}
            >
              <SelectTrigger id="themes-use" className="h-10 w-40 border-2 border-border bg-card">
                <SelectValue>
                  {useFilter === "all"
                    ? "All uses"
                    : useFilter === "DG"
                      ? "Daily + Rooms"
                      : "Daily only"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All uses</SelectItem>
                <SelectItem value="DG">Daily + Rooms</SelectItem>
                <SelectItem value="D">Daily only</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1">
            <Label
              htmlFor="themes-sort"
              className="text-xs font-bold text-muted-foreground uppercase"
            >
              Sort
            </Label>
            <Select
              value={sort}
              onValueChange={(val) => {
                if (val) setSort(val as ThemeSort);
              }}
            >
              <SelectTrigger id="themes-sort" className="h-10 w-44 border-2 border-border bg-card">
                <SelectValue>{SORT_LABELS[sort]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(SORT_LABELS) as ThemeSort[]).map((key) => (
                  <SelectItem key={key} value={key}>
                    {SORT_LABELS[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </header>

      {expandedRow ? (
        <StickerCard className="gap-3 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/30 pb-2">
            <div>
              <h2 className="m-0 font-heading text-2xl">
                Classes in &ldquo;{expandedRow.theme.prompt}&rdquo;
              </h2>
              <p className="m-0 font-mono text-xs text-muted-foreground">
                {expandedRow.theme.id} · {expandedRow.theme.classes.length} classes ·{" "}
                {expandedRow.theme.difficulty}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setExpandedId(null)}
              className="min-h-9 border-2 border-border bg-card font-bold"
            >
              Close details
            </Button>
          </div>
          <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {expandedRow.theme.classes.map((cls) => {
              const confirmed = expandedRow.confirmedByLabel.get(cls.label) ?? 0;
              return (
                <li
                  key={cls.label}
                  className="flex items-center justify-between gap-2 rounded-lg border-2 border-border/60 bg-secondary/50 px-3 py-2 text-sm"
                >
                  <div className="flex flex-col">
                    <span className="font-bold">{cls.label.replaceAll("_", " ")}</span>
                    <span className="text-xs text-muted-foreground">
                      Tier {cls.tier} {TIER_NAMES[cls.tier]} · {TIER_METRES[cls.tier]}m
                    </span>
                  </div>
                  <Badge variant="outline" className="border-border font-mono font-bold">
                    {confirmed} confirmed
                  </Badge>
                </li>
              );
            })}
          </ul>
        </StickerCard>
      ) : null}

      <DataTable
        caption="Themes with round counts, fail rates, and timeout share"
        columns={columns}
        rows={rows}
        rowKey={(row) => row.theme.id}
        loading={loading}
        error={error}
        onRetry={onRetry}
        emptyTitle="No matching themes"
        emptyDescription="Try clearing a mood, use, or search filter."
      />
    </div>
  );
}
