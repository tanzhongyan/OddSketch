"use client";

import { type ScheduleDay, themeById } from "@repo/shared/contract";
import { ChevronLeft, ChevronRight, Lock, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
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
import { Skeleton } from "~/shared/components/ui/skeleton";
import { cn } from "~/shared/lib/utils";
import { ConfirmDialog } from "../../components/confirm-dialog";
import { type ErrorInfo, formatUtcTimestamp } from "../../lib/format";
import {
  buildMonthGrid,
  DAILY_ELIGIBLE_THEMES,
  filterThemesByQuery,
  groupScheduleByWeek,
  validateDailyOverride,
} from "./daily-helpers";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export interface DailyScheduleViewProps {
  days: readonly ScheduleDay[];
  loading?: boolean;
  error?: ErrorInfo | null;
  onRetry?: () => void;
  selectedDate: string | null;
  onSelectDate: (date: string) => void;
  saving?: boolean;
  clearing?: boolean;
  mutationError?: string | null;
  onSaveOverride:
    | ((date: string, themeIds: string[]) => Promise<boolean>)
    | ((date: string, themeIds: string[]) => void);
  onClearOverride: ((date: string) => Promise<boolean>) | ((date: string) => void);
}

function themeLabel(id: string): string {
  return themeById(id)?.prompt ?? id;
}

/** Presentational Daily Schedule screen: 7-col month grid (>= 768px) & week list (< 768px). */
export function DailyScheduleView({
  days,
  loading = false,
  error = null,
  onRetry,
  selectedDate,
  onSelectDate,
  saving = false,
  clearing = false,
  mutationError = null,
  onSaveOverride,
  onClearOverride,
}: DailyScheduleViewProps) {
  const daysByDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const months = useMemo(() => {
    const set = new Set(days.map((d) => d.date.slice(0, 7)));
    return [...set].sort();
  }, [days]);

  const initialMonth = selectedDate?.slice(0, 7) ?? months[0] ?? "2026-11";
  const [activeMonth, setActiveMonth] = useState(initialMonth);
  const resolvedMonth = months.includes(activeMonth) ? activeMonth : (months[0] ?? activeMonth);
  const monthIdx = months.indexOf(resolvedMonth);

  const selectedDay = selectedDate ? (daysByDate.get(selectedDate) ?? null) : (days[0] ?? null);

  const [editingDate, setEditingDate] = useState<string | null>(null);
  const [draftThemes, setDraftThemes] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [clearDialogOpen, setClearDialogOpen] = useState(false);

  const isEditing = Boolean(selectedDay && !selectedDay.played && editingDate === selectedDay.date);
  const filteredThemes = useMemo(
    () => filterThemesByQuery(DAILY_ELIGIBLE_THEMES, searchQuery),
    [searchQuery],
  );
  const clientRuleErrors = useMemo(
    () => (isEditing ? validateDailyOverride(draftThemes) : []),
    [isEditing, draftThemes],
  );

  const monthCells = useMemo(
    () => buildMonthGrid(resolvedMonth, daysByDate),
    [resolvedMonth, daysByDate],
  );
  const weekGroups = useMemo(() => groupScheduleByWeek(days), [days]);

  const startOverride = (day: ScheduleDay) => {
    setEditingDate(day.date);
    setDraftThemes([...day.themeIds]);
    setSearchQuery("");
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 font-heading text-4xl leading-tight">Daily schedule</h1>
          <p className="m-0 text-base text-muted-foreground">
            30 days back to 90 days ahead. Inspect each date&apos;s 7 themes or override any
            unplayed day.
          </p>
        </div>
        <Link
          href="/admin/daily/themes"
          className="inline-flex min-h-10 items-center rounded-lg border-2 border-border bg-card px-4 text-sm font-bold text-foreground shadow-[2px_3px_0_var(--color-shadow)] hover:bg-secondary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          View all themes &amp; fail rates
        </Link>
      </header>

      {error ? (
        <StickerCard variant="dashed" role="alert" className="gap-3 py-5">
          <p className="m-0 font-bold text-destructive">{error.message}</p>
          {error.requestId ? (
            <p className="m-0 font-mono text-xs text-muted-foreground">
              Request ID: {error.requestId}
            </p>
          ) : null}
          {onRetry ? (
            <div>
              <Button
                type="button"
                variant="outline"
                onClick={onRetry}
                className="min-h-10 border-2 border-border bg-card font-bold"
              >
                <RefreshCw aria-hidden="true" className="size-4" />
                <span>Try again</span>
              </Button>
            </div>
          ) : null}
        </StickerCard>
      ) : loading ? (
        <output
          className="grid grid-cols-1 gap-3 md:grid-cols-7"
          aria-busy="true"
          aria-label="Loading schedule"
        >
          {["s1", "s2", "s3", "s4", "s5", "s6", "s7"].map((k) => (
            <Skeleton key={k} className="h-24 rounded-xl" />
          ))}
        </output>
      ) : days.length === 0 ? (
        <StickerCard variant="dashed" role="status" className="py-6 text-center">
          <h2 className="m-0 font-heading text-2xl">No schedule dates</h2>
          <p className="m-0 text-muted-foreground">Daily rotation dates appear here once loaded.</p>
        </StickerCard>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_380px]">
          <div className="flex flex-col gap-4">
            {/* Desktop Month Grid (>= 768px) */}
            <section aria-label="Month schedule" className="hidden flex-col gap-3 md:flex">
              <div className="flex items-center justify-between gap-2">
                <h2 className="m-0 font-heading text-3xl">{resolvedMonth}</h2>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={monthIdx <= 0}
                    onClick={() => {
                      const prev = months[monthIdx - 1];
                      if (prev) setActiveMonth(prev);
                    }}
                    className="min-h-9 border-2 border-border bg-card font-bold"
                  >
                    <ChevronLeft aria-hidden="true" className="size-4" />
                    <span>Prev</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={monthIdx < 0 || monthIdx >= months.length - 1}
                    onClick={() => {
                      const next = months[monthIdx + 1];
                      if (next) setActiveMonth(next);
                    }}
                    className="min-h-9 border-2 border-border bg-card font-bold"
                  >
                    <span>Next</span>
                    <ChevronRight aria-hidden="true" className="size-4" />
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-2">
                {WEEKDAYS.map((wd) => (
                  <div
                    key={wd}
                    className="px-2 py-1 text-center text-xs font-bold tracking-wide text-muted-foreground uppercase"
                  >
                    {wd}
                  </div>
                ))}
                {monthCells.map((cell) => {
                  const isSelected = selectedDay?.date === cell.date;
                  if (!cell.day) {
                    return (
                      <div
                        key={cell.date}
                        className={cn(
                          "min-h-24 rounded-lg border border-border/30 p-2 text-xs text-muted-foreground",
                          cell.inMonth ? "bg-secondary/30" : "bg-transparent",
                        )}
                      >
                        {cell.date.slice(8)}
                      </div>
                    );
                  }
                  const day = cell.day;
                  return (
                    <Button
                      key={cell.date}
                      type="button"
                      variant="ghost"
                      aria-pressed={isSelected}
                      onClick={() => {
                        onSelectDate(day.date);
                        setEditingDate(null);
                      }}
                      className={cn(
                        "flex h-auto min-h-24 w-full flex-col items-start justify-start gap-1.5 rounded-xl border-2 p-2 text-left whitespace-normal transition-all",
                        isSelected
                          ? "border-brand-purple bg-card ring-2 ring-brand-purple"
                          : "border-border bg-card hover:bg-secondary",
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <span className="font-mono text-xs font-bold">{day.date.slice(8)}</span>
                        <Badge
                          variant={day.source === "override" ? "default" : "secondary"}
                          className="h-4 border border-border px-1.5 text-[10px] font-bold"
                        >
                          {day.source === "override" ? "Override" : "Rotation"}
                        </Badge>
                      </div>
                      <span className="line-clamp-2 text-xs font-medium text-foreground">
                        {themeLabel(day.themeIds[0] ?? "")}
                      </span>
                      {day.played ? (
                        <span className="mt-auto inline-flex items-center gap-1 text-[11px] font-bold text-muted-foreground">
                          <Lock aria-hidden="true" className="size-3" />
                          Played
                        </span>
                      ) : null}
                    </Button>
                  );
                })}
              </div>
            </section>

            {/* Mobile Week-Grouped List (< 768px) */}
            <section aria-label="Weekly schedule list" className="flex flex-col gap-4 md:hidden">
              {weekGroups.map((group) => (
                <div key={group.weekStart} className="flex flex-col gap-2">
                  <h2 className="m-0 font-heading text-2xl">Week of {group.weekStart}</h2>
                  <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                    {group.days.map((day) => {
                      const isSelected = selectedDay?.date === day.date;
                      return (
                        <li key={day.date}>
                          <Button
                            type="button"
                            variant="ghost"
                            aria-pressed={isSelected}
                            onClick={() => {
                              onSelectDate(day.date);
                              setEditingDate(null);
                            }}
                            className={cn(
                              "flex h-auto w-full flex-col items-start gap-1.5 rounded-xl border-2 p-3 text-left whitespace-normal",
                              isSelected
                                ? "border-brand-purple bg-card ring-2 ring-brand-purple"
                                : "border-border bg-card",
                            )}
                          >
                            <div className="flex w-full items-center justify-between gap-2">
                              <span className="font-mono text-sm font-bold">{day.date}</span>
                              <div className="flex items-center gap-1.5">
                                {day.played ? (
                                  <Badge
                                    variant="outline"
                                    className="border-border text-xs font-bold"
                                  >
                                    Played
                                  </Badge>
                                ) : null}
                                <Badge
                                  variant={day.source === "override" ? "default" : "secondary"}
                                  className="border border-border text-xs font-bold"
                                >
                                  {day.source === "override" ? "Override" : "Rotation"}
                                </Badge>
                              </div>
                            </div>
                            <span className="text-sm text-muted-foreground">
                              R1: {themeLabel(day.themeIds[0] ?? "")} + 6 more
                            </span>
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </section>
          </div>

          {/* Selected Date Inspector / Override Editor */}
          {selectedDay ? (
            <StickerCard className="h-fit gap-4 py-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/30 pb-3">
                <div>
                  <h2 className="m-0 font-heading text-3xl">{selectedDay.date}</h2>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant={selectedDay.source === "override" ? "default" : "secondary"}
                      className="border border-border font-bold"
                    >
                      {selectedDay.source === "override" ? "Override" : "Rotation"}
                    </Badge>
                    {selectedDay.played ? (
                      <Badge variant="outline" className="border-border font-bold">
                        Played
                      </Badge>
                    ) : null}
                  </div>
                </div>
              </div>

              {selectedDay.source === "override" && selectedDay.override ? (
                <div className="rounded-lg border-2 border-border bg-secondary px-3 py-2 text-xs">
                  <p className="m-0 font-bold text-foreground">
                    Overridden by <span className="font-mono">{selectedDay.override.by}</span>
                  </p>
                  <p className="m-0 text-muted-foreground">
                    At {formatUtcTimestamp(selectedDay.override.at)}
                  </p>
                </div>
              ) : null}

              {selectedDay.played ? (
                <p
                  role="status"
                  className="m-0 flex items-center gap-2 rounded-lg border-2 border-dashed border-border bg-secondary px-3 py-2.5 text-sm font-bold text-foreground"
                >
                  <Lock aria-hidden="true" className="size-4 shrink-0" />
                  <span>Played, so it cannot change</span>
                </p>
              ) : null}

              {mutationError ? (
                <div
                  role="alert"
                  className="rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-xs font-bold text-destructive"
                >
                  <p className="m-0">{mutationError}</p>
                </div>
              ) : null}

              {isEditing ? (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="theme-picker-search" className="text-xs font-bold uppercase">
                      Search themes (name or mood)
                    </Label>
                    <Input
                      id="theme-picker-search"
                      type="search"
                      value={searchQuery}
                      placeholder="e.g. spooky, storm, cosy..."
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="h-10 border-2 border-border bg-card"
                    />
                  </div>

                  <div className="flex flex-col gap-2.5">
                    {[0, 1, 2, 3, 4, 5, 6].map((roundIdx) => {
                      const currentId = draftThemes[roundIdx] ?? "";
                      const currentTheme = themeById(currentId);
                      const options =
                        currentTheme && !filteredThemes.some((t) => t.id === currentId)
                          ? [currentTheme, ...filteredThemes]
                          : filteredThemes;
                      const selectId = `override-round-${roundIdx + 1}`;
                      return (
                        <div key={selectId} className="flex flex-col gap-1">
                          <Label htmlFor={selectId} className="text-xs font-bold">
                            Round {roundIdx + 1}
                          </Label>
                          <Select
                            value={currentId}
                            onValueChange={(nextId) => {
                              if (!nextId) return;
                              setDraftThemes((prev) => {
                                const copy = [...prev];
                                copy[roundIdx] = nextId;
                                return copy;
                              });
                            }}
                          >
                            <SelectTrigger
                              id={selectId}
                              className="h-10 border-2 border-border bg-card"
                            >
                              <SelectValue>
                                {currentTheme
                                  ? `${currentTheme.prompt} (${currentTheme.mood})`
                                  : currentId}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              {options.map((t) => (
                                <SelectItem key={t.id} value={t.id}>
                                  {t.prompt} — {t.mood} ({t.difficulty})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      );
                    })}
                  </div>

                  {clientRuleErrors.length > 0 ? (
                    <div
                      role="alert"
                      className="flex flex-col gap-1 rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-xs font-bold text-destructive"
                    >
                      {clientRuleErrors.map((msg) => (
                        <p key={msg} className="m-0">
                          {msg}
                        </p>
                      ))}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-2">
                    <CrayonButton
                      type="button"
                      disabled={saving || clientRuleErrors.length > 0}
                      onClick={() => {
                        void Promise.resolve(onSaveOverride(selectedDay.date, draftThemes)).then(
                          (ok) => {
                            if (ok !== false) setEditingDate(null);
                          },
                        );
                      }}
                      className="flex-1"
                    >
                      {saving ? "Saving..." : "Save override"}
                    </CrayonButton>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={saving}
                      onClick={() => setEditingDate(null)}
                      className="min-h-11 border-2 border-border bg-card px-4 font-bold"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <ol className="m-0 flex list-none flex-col gap-2 p-0">
                    {selectedDay.themeIds.map((themeId, idx) => {
                      const t = themeById(themeId);
                      return (
                        <li
                          key={`${selectedDay.date}-${themeId}`}
                          className="flex items-start justify-between gap-2 rounded-lg border border-border/40 bg-secondary/50 px-3 py-2 text-sm"
                        >
                          <div className="flex flex-col">
                            <span className="font-bold">
                              {idx + 1}. {t?.prompt ?? themeId}
                            </span>
                            <span className="font-mono text-xs text-muted-foreground">
                              {themeId}
                            </span>
                          </div>
                          {t ? (
                            <Badge variant="outline" className="border-border text-xs">
                              {t.mood}
                            </Badge>
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>

                  {!selectedDay.played ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <CrayonButton
                        type="button"
                        onClick={() => startOverride(selectedDay)}
                        className="flex-1"
                      >
                        <Sparkles aria-hidden="true" className="size-4" />
                        <span>Override this day</span>
                      </CrayonButton>
                      {selectedDay.source === "override" ? (
                        <Button
                          type="button"
                          variant="destructive"
                          disabled={clearing}
                          onClick={() => setClearDialogOpen(true)}
                          className="min-h-12 border-2 border-border px-4 font-bold"
                        >
                          <Trash2 aria-hidden="true" className="size-4" />
                          <span>Clear override</span>
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </>
              )}

              <ConfirmDialog
                open={clearDialogOpen}
                onOpenChange={setClearDialogOpen}
                title="Clear daily override"
                targetName={selectedDay.date}
                description="Removes the manual override and restores the scheduled rotation themes for this UTC date."
                confirmLabel="Clear override"
                pending={clearing}
                onConfirm={() => {
                  void Promise.resolve(onClearOverride(selectedDay.date)).then((ok) => {
                    if (ok !== false) setClearDialogOpen(false);
                  });
                }}
              />
            </StickerCard>
          ) : null}
        </div>
      )}
    </div>
  );
}
