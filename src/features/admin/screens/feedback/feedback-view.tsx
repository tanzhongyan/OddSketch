"use client";

import {
  type AdminFeedbackRow,
  FEEDBACK_KINDS,
  type RouteOutput,
  uuidSchema,
} from "@repo/shared/contract";
import { Check, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useId } from "react";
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
import { type ErrorInfo, formatUtcTimestamp } from "../../lib/format";

export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];
export type FeedbackHandledFilter = "all" | "unhandled" | "handled";
export type FeedbackCounts = RouteOutput<"admin.feedback.counts">;

/** Pure: converts UI filter state into the `admin.feedback.list` query input. */
export function buildFeedbackListInput(params: {
  from: string;
  to: string;
  kind: FeedbackKind | "all";
  pageFilter: string;
  handled: FeedbackHandledFilter;
  search: string;
  cursor?: string;
}) {
  return {
    from: params.from,
    to: params.to,
    ...(params.kind !== "all" ? { kind: params.kind } : {}),
    ...(params.pageFilter.trim() ? { page: params.pageFilter.trim() } : {}),
    ...(params.handled === "handled"
      ? { handled: true }
      : params.handled === "unhandled"
        ? { handled: false }
        : {}),
    ...(params.search.trim() ? { q: params.search.trim() } : {}),
    ...(params.cursor ? { cursor: params.cursor } : {}),
  };
}

/** Pure: true when the feedback sender can be opened directly in `/admin/users/[id]`. */
export function canOpenFeedbackSender(row: AdminFeedbackRow): boolean {
  return uuidSchema.safeParse(row.ownerId).success;
}

export interface FeedbackViewProps {
  from: string;
  to: string;
  today?: string;
  onRangeChange: (next: { from: string; to: string }) => void;
  kindFilter: FeedbackKind | "all";
  onKindChange: (val: FeedbackKind | "all") => void;
  pageFilter: string;
  onPageFilterChange: (val: string) => void;
  handledFilter: FeedbackHandledFilter;
  onHandledChange: (val: FeedbackHandledFilter) => void;
  search: string;
  onSearchChange: (val: string) => void;
  counts: FeedbackCounts;
  rows: readonly AdminFeedbackRow[];
  loading?: boolean;
  loadingMore?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  error?: ErrorInfo | null;
  onRetry?: () => void;
  markingId?: number | null;
  markError?: string | null;
  onToggleHandled: (id: number, nextHandled: boolean) => void;
}

/** Presentational Feedback triage screen with filters, daily/page counts, and handled toggle. */
export function FeedbackView({
  from,
  to,
  today,
  onRangeChange,
  kindFilter,
  onKindChange,
  pageFilter,
  onPageFilterChange,
  handledFilter,
  onHandledChange,
  search,
  onSearchChange,
  counts,
  rows,
  loading = false,
  loadingMore = false,
  hasMore = false,
  onLoadMore,
  error = null,
  onRetry,
  markingId = null,
  markError = null,
  onToggleHandled,
}: FeedbackViewProps) {
  const searchId = useId();
  const kindId = useId();
  const pageId = useId();
  const handledId = useId();

  const maxDayCount = Math.max(0, ...counts.byDay.map((d) => d.count));
  const maxPageCount = Math.max(0, ...counts.byPage.map((p) => p.count));

  const columns: DataTableColumn<AdminFeedbackRow>[] = [
    {
      key: "body",
      header: "Message",
      cell: (row) => (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="secondary" className="border border-border font-bold capitalize">
              {row.kind}
            </Badge>
            {row.score !== null ? (
              <Badge variant="outline" className="border-border font-mono font-bold">
                Score {row.score}
              </Badge>
            ) : null}
            <span className="font-mono text-xs text-muted-foreground">{row.page}</span>
          </div>
          <p className="m-0 text-sm text-foreground">{row.body}</p>
        </div>
      ),
    },
    {
      key: "sender",
      header: "Sender",
      cell: (row) =>
        canOpenFeedbackSender(row) ? (
          <Link
            href={`/admin/users/${row.ownerId}`}
            className="text-sm font-bold text-brand-purple-ink underline underline-offset-2"
          >
            {row.senderHandle ?? `Player ${row.ownerId.slice(0, 8)}`}
          </Link>
        ) : (
          <span className="text-xs text-muted-foreground">{row.senderHandle ?? "Guest"}</span>
        ),
    },
    {
      key: "createdAt",
      header: "Date (UTC)",
      cell: (row) => <span className="font-mono text-xs">{formatUtcTimestamp(row.createdAt)}</span>,
    },
    {
      key: "handled",
      header: "Status",
      align: "right",
      cell: (row) => {
        const isHandled = row.handledAt !== null;
        return (
          <div className="flex flex-col items-start gap-1 md:items-end">
            <Button
              type="button"
              variant={isHandled ? "outline" : "default"}
              size="sm"
              disabled={markingId === row.id}
              onClick={() => onToggleHandled(row.id, !isHandled)}
              className="min-h-9 border-2 border-border font-bold"
            >
              {isHandled ? (
                <>
                  <RotateCcw aria-hidden="true" className="size-3.5" />
                  <span>Mark unhandled</span>
                </>
              ) : (
                <>
                  <Check aria-hidden="true" className="size-3.5" />
                  <span>Mark handled</span>
                </>
              )}
            </Button>
            {row.handledAt ? (
              <span className="text-[11px] text-muted-foreground">
                Handled {formatUtcTimestamp(row.handledAt)}
              </span>
            ) : null}
          </div>
        );
      },
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 font-heading text-4xl leading-tight">Feedback</h1>
          <p className="m-0 text-base text-muted-foreground">
            Read, filter, search, and triage player feedback. Clicking a linked sender opens their
            Users page.
          </p>
        </div>

        <DateRangeField from={from} to={to} today={today} onChange={onRangeChange} />

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-52 flex-1 flex-col gap-1">
            <Label htmlFor={searchId} className="text-xs font-bold text-muted-foreground uppercase">
              Search messages
            </Label>
            <Input
              id={searchId}
              type="search"
              value={search}
              placeholder="Search feedback text..."
              onChange={(e) => onSearchChange(e.target.value)}
              className="h-10 border-2 border-border bg-card"
            />
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor={kindId} className="text-xs font-bold text-muted-foreground uppercase">
              Kind
            </Label>
            <Select
              value={kindFilter}
              onValueChange={(v) => {
                if (v) onKindChange(v as FeedbackKind | "all");
              }}
            >
              <SelectTrigger id={kindId} className="h-10 w-36 border-2 border-border bg-card">
                <SelectValue>{kindFilter === "all" ? "All kinds" : kindFilter}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All kinds</SelectItem>
                {FEEDBACK_KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {k}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor={pageId} className="text-xs font-bold text-muted-foreground uppercase">
              Page path
            </Label>
            <Input
              id={pageId}
              value={pageFilter}
              placeholder="e.g. /daily"
              onChange={(e) => onPageFilterChange(e.target.value)}
              className="h-10 w-36 border-2 border-border bg-card font-mono text-sm"
            />
          </div>

          <div className="flex flex-col gap-1">
            <Label
              htmlFor={handledId}
              className="text-xs font-bold text-muted-foreground uppercase"
            >
              Handled
            </Label>
            <Select
              value={handledFilter}
              onValueChange={(v) => {
                if (v) onHandledChange(v as FeedbackHandledFilter);
              }}
            >
              <SelectTrigger id={handledId} className="h-10 w-36 border-2 border-border bg-card">
                <SelectValue>
                  {handledFilter === "all"
                    ? "All"
                    : handledFilter === "handled"
                      ? "Handled"
                      : "Unhandled"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="unhandled">Unhandled</SelectItem>
                <SelectItem value="handled">Handled</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </header>

      <section aria-label="Feedback counts" className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <StickerCard className="gap-2.5 py-4">
          <h2 className="m-0 font-heading text-2xl">Counts per day</h2>
          {counts.byDay.length === 0 ? (
            <p className="m-0 text-sm text-muted-foreground">No feedback in this range.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-xs">
              {counts.byDay.map((d) => {
                const pct = maxDayCount > 0 ? Math.round((d.count / maxDayCount) * 100) : 0;
                return (
                  <li key={d.date} className="flex items-center gap-2">
                    <span className="w-24 shrink-0 font-mono font-bold">{d.date}</span>
                    <div
                      aria-hidden="true"
                      className="h-2.5 flex-1 overflow-hidden rounded-full border border-border/50 bg-secondary"
                    >
                      <div className="h-full bg-mode-draw" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-8 text-right font-mono font-bold">{d.count}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </StickerCard>

        <StickerCard className="gap-2.5 py-4">
          <h2 className="m-0 font-heading text-2xl">Counts per page</h2>
          {counts.byPage.length === 0 ? (
            <p className="m-0 text-sm text-muted-foreground">No feedback in this range.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-xs">
              {counts.byPage.map((p) => {
                const pct = maxPageCount > 0 ? Math.round((p.count / maxPageCount) * 100) : 0;
                return (
                  <li key={p.page} className="flex items-center gap-2">
                    <span className="w-28 shrink-0 truncate font-mono font-bold">{p.page}</span>
                    <div
                      aria-hidden="true"
                      className="h-2.5 flex-1 overflow-hidden rounded-full border border-border/50 bg-secondary"
                    >
                      <div className="h-full bg-brand-purple" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-8 text-right font-mono font-bold">{p.count}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </StickerCard>
      </section>

      {markError ? (
        <p
          role="alert"
          className="m-0 rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-sm font-bold text-destructive"
        >
          {markError}
        </p>
      ) : null}

      <DataTable
        caption="Player feedback items"
        columns={columns}
        rows={rows}
        rowKey={(row) => String(row.id)}
        loading={loading}
        loadingMore={loadingMore}
        hasMore={hasMore}
        onLoadMore={onLoadMore}
        error={error}
        onRetry={onRetry}
        emptyTitle="No feedback matches"
        emptyDescription="Feedback sent by players inside this date range and filter appears here."
      />
    </div>
  );
}
