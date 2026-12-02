"use client";

import { REQUEST_STATUSES, type RequestRow } from "@repo/shared/contract";
import { Plus, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { Badge } from "~/shared/components/ui/badge";
import { Label } from "~/shared/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/shared/components/ui/select";
import { DataTable, type DataTableColumn } from "../../components/data-table";
import { type ErrorInfo, formatUtcTimestamp } from "../../lib/format";
import type { RequestStatus } from "./request-helpers";

export interface RequestsListViewProps {
  statusFilter: RequestStatus | "all";
  onStatusChange: (status: RequestStatus | "all") => void;
  rows: readonly RequestRow[];
  loading?: boolean;
  loadingMore?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  error?: ErrorInfo | null;
  onRetry?: () => void;
}

const STATUS_LABEL: Record<RequestStatus, string> = {
  draft: "Draft",
  live: "Live",
  voting: "Voting",
  closed: "Closed",
  pinned: "Pinned",
};

/** Status-filtered list of Doodle Requests (`/admin/requests`). */
export function RequestsListView({
  statusFilter,
  onStatusChange,
  rows,
  loading = false,
  loadingMore = false,
  hasMore = false,
  onLoadMore,
  error = null,
  onRetry,
}: RequestsListViewProps) {
  const columns: DataTableColumn<RequestRow>[] = [
    {
      key: "description",
      header: "Request",
      cell: (row) => (
        <div className="flex items-start gap-3">
          {row.referenceImage ? (
            // biome-ignore lint/performance/noImgElement: first-party served reference thumbnail
            <img
              src={row.referenceImage.url}
              alt={row.referenceImage.alt}
              width={48}
              height={36}
              className="h-9 w-12 shrink-0 rounded border-2 border-border object-cover"
            />
          ) : (
            <span
              aria-hidden="true"
              className="flex h-9 w-12 shrink-0 items-center justify-center rounded border-2 border-dashed border-border bg-secondary text-xs font-bold text-muted-foreground"
            >
              —
            </span>
          )}
          <div className="flex min-w-0 flex-col gap-0.5">
            <Link
              href={`/admin/requests/${row.campaignId}`}
              className="font-bold text-foreground underline decoration-border/60 underline-offset-2 hover:text-brand-purple-ink"
            >
              {row.description}
            </Link>
            <span className="text-xs text-muted-foreground">
              {row.requesterName ?? "Team Request"}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => (
        <Badge
          variant={row.status === "live" || row.status === "voting" ? "default" : "secondary"}
          className="border border-border font-bold"
        >
          {STATUS_LABEL[row.status]}
        </Badge>
      ),
    },
    {
      key: "dates",
      header: "Schedule (UTC)",
      cell: (row) => (
        <div className="flex flex-col text-xs">
          <span>Draw: {formatUtcTimestamp(row.startsAt)}</span>
          <span className="text-muted-foreground">
            Vote end: {formatUtcTimestamp(row.votingEndsAt)}
          </span>
        </div>
      ),
    },
    {
      key: "entries",
      header: "Entries",
      align: "right",
      cell: (row) => <span className="font-mono font-bold">{row.entryCount}</span>,
    },
    {
      key: "reports",
      header: "Reports",
      align: "right",
      cell: (row) => (
        <span
          className={
            row.reportCount > 0
              ? "font-mono font-bold text-destructive"
              : "font-mono text-muted-foreground"
          }
        >
          {row.reportCount}
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 font-heading text-4xl leading-tight">Doodle Requests</h1>
          <p className="m-0 text-base text-muted-foreground">
            Create Requests, edit drafts, advance stages, and moderate submitted drawings.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/requests/queue"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border-2 border-border bg-card px-4 text-sm font-bold text-foreground shadow-[2px_3px_0_var(--color-shadow)] hover:bg-secondary"
          >
            <ShieldAlert aria-hidden="true" className="size-4" />
            <span>Moderation queue</span>
          </Link>
          <Link
            href="/admin/requests/new"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border-2 border-border bg-primary px-4 text-sm font-bold text-primary-foreground shadow-[2px_3px_0_var(--color-shadow)] hover:bg-primary/90"
          >
            <Plus aria-hidden="true" className="size-4" />
            <span>New request</span>
          </Link>
        </div>
      </header>

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <Label
            htmlFor="requests-status-filter"
            className="text-xs font-bold text-muted-foreground uppercase"
          >
            Status
          </Label>
          <Select
            value={statusFilter}
            onValueChange={(val) => {
              if (val) onStatusChange(val as RequestStatus | "all");
            }}
          >
            <SelectTrigger
              id="requests-status-filter"
              className="h-10 w-44 border-2 border-border bg-card"
            >
              <SelectValue>
                {statusFilter === "all" ? "All statuses" : STATUS_LABEL[statusFilter]}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {REQUEST_STATUSES.map((st) => (
                <SelectItem key={st} value={st}>
                  {STATUS_LABEL[st]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <DataTable
        caption="Doodle Requests list"
        columns={columns}
        rows={rows}
        rowKey={(row) => row.campaignId}
        loading={loading}
        loadingMore={loadingMore}
        hasMore={hasMore}
        onLoadMore={onLoadMore}
        error={error}
        onRetry={onRetry}
        emptyTitle="No requests found"
        emptyDescription="Create a new Doodle Request or switch the status filter."
      />
    </div>
  );
}
