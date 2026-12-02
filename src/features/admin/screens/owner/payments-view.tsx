"use client";

import type { OrderIssue } from "@repo/shared/contract";
import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { Badge } from "~/shared/components/ui/badge";
import { Button } from "~/shared/components/ui/button";
import { DataTable, type DataTableColumn } from "../../components/data-table";
import { type ErrorInfo, formatMoney, formatUtcTimestamp } from "../../lib/format";

export interface PaymentsViewProps {
  rows: readonly OrderIssue[];
  loading?: boolean;
  loadingMore?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  error?: ErrorInfo | null;
  onRetry?: () => void;
  reconcilingId?: string | null;
  actionError?: string | null;
  onCheckAgain: (orderId: string) => void;
}

/** Super-admin Payment issues screen with per-order "Check again" reconciliation (`/admin/payments`). */
export function PaymentsView({
  rows,
  loading = false,
  loadingMore = false,
  hasMore = false,
  onLoadMore,
  error = null,
  onRetry,
  reconcilingId = null,
  actionError = null,
  onCheckAgain,
}: PaymentsViewProps) {
  const columns: DataTableColumn<OrderIssue>[] = [
    {
      key: "order",
      header: "Order",
      cell: (row) => (
        <div className="flex flex-col">
          <span className="font-mono text-xs font-bold">{row.orderId}</span>
          <span className="text-xs text-muted-foreground">
            {row.provider} · {row.tier ?? "unknown tier"}
          </span>
        </div>
      ),
    },
    {
      key: "player",
      header: "Player",
      cell: (row) =>
        row.playerId ? (
          <Link
            href={`/admin/users/${row.playerId}`}
            className="font-mono text-xs font-bold text-brand-purple-ink underline underline-offset-2"
          >
            {row.playerId.slice(0, 8)}
          </Link>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      cell: (row) => (
        <span className="font-mono font-bold">{formatMoney(row.amountMinor, row.currency)}</span>
      ),
    },
    {
      key: "status",
      header: "Stored / Provider",
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <Badge variant="secondary" className="border border-border font-bold">
            {row.storedStatus}
          </Badge>
          <span className="text-muted-foreground">vs</span>
          <Badge variant="outline" className="border-border font-bold">
            {row.providerStatus ?? "unknown"}
          </Badge>
        </div>
      ),
    },
    {
      key: "issue",
      header: "Issue",
      cell: (row) => (
        <Badge variant="destructive" className="border border-border font-bold">
          {row.issue === "stuck_pending" ? "Pending > 1h" : "Status mismatch"}
        </Badge>
      ),
    },
    {
      key: "created",
      header: "Created (UTC)",
      cell: (row) => <span className="font-mono text-xs">{formatUtcTimestamp(row.createdAt)}</span>,
    },
    {
      key: "action",
      header: "Reconcile",
      align: "right",
      cell: (row) => (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={reconcilingId === row.orderId}
          onClick={() => onCheckAgain(row.orderId)}
          className="min-h-9 border-2 border-border bg-card font-bold"
        >
          <RefreshCw
            aria-hidden="true"
            className={reconcilingId === row.orderId ? "size-3.5 animate-spin" : "size-3.5"}
          />
          <span>{reconcilingId === row.orderId ? "Checking..." : "Check again"}</span>
        </Button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="m-0 font-heading text-4xl leading-tight">Payment issues</h1>
        <p className="m-0 text-base text-muted-foreground">
          Orders whose provider status disagrees with stored status, or stuck pending for more than
          1 hour.
        </p>
      </header>

      {actionError ? (
        <p
          role="alert"
          className="m-0 rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-sm font-bold text-destructive"
        >
          {actionError}
        </p>
      ) : null}

      <DataTable
        caption="Orders requiring payment reconciliation"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.orderId}
        loading={loading}
        loadingMore={loadingMore}
        hasMore={hasMore}
        onLoadMore={onLoadMore}
        error={error}
        onRetry={onRetry}
        emptyTitle="No payment issues"
        emptyDescription="All sponsor orders match their payment provider status."
      />
    </div>
  );
}
