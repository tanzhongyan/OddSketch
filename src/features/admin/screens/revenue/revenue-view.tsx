"use client";

import type { RouteOutput } from "@repo/shared/contract";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Badge } from "~/shared/components/ui/badge";
import { DataTable, type DataTableColumn } from "../../components/data-table";
import { DateRangeField } from "../../components/date-range-field";
import { type ErrorInfo, formatMoney } from "../../lib/format";

export type RevenueRow = RouteOutput<"admin.analytics.revenue">[number];

export interface RevenueCurrencyTotal {
  currency: string;
  paidCount: number;
  paidMinor: number;
  refundedCount: number;
  refundedMinor: number;
  disputedCount: number;
  disputedMinor: number;
  netMinor: number;
}

/** Pure: aggregates integer minor-unit revenue totals grouped by currency. */
export function summarizeRevenueByCurrency(rows: readonly RevenueRow[]): RevenueCurrencyTotal[] {
  const byCurrency = new Map<string, RevenueCurrencyTotal>();
  for (const row of rows) {
    const existing = byCurrency.get(row.currency) ?? {
      currency: row.currency,
      paidCount: 0,
      paidMinor: 0,
      refundedCount: 0,
      refundedMinor: 0,
      disputedCount: 0,
      disputedMinor: 0,
      netMinor: 0,
    };
    existing.paidCount += row.paidCount;
    existing.paidMinor += row.paidMinor;
    existing.refundedCount += row.refundedCount;
    existing.refundedMinor += row.refundedMinor;
    existing.disputedCount += row.disputedCount;
    existing.disputedMinor += row.disputedMinor;
    existing.netMinor += row.netMinor;
    byCurrency.set(row.currency, existing);
  }
  return [...byCurrency.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}

export interface RevenueViewProps {
  from: string;
  to: string;
  today?: string;
  onRangeChange: (next: { from: string; to: string }) => void;
  rows: readonly RevenueRow[];
  loading?: boolean;
  error?: ErrorInfo | null;
  onRetry?: () => void;
}

/** Read-only monthly sponsor revenue screen (no refund controls by design, S31). */
export function RevenueView({
  from,
  to,
  today,
  onRangeChange,
  rows,
  loading = false,
  error = null,
  onRetry,
}: RevenueViewProps) {
  const totals = summarizeRevenueByCurrency(rows);
  const maxNet = Math.max(0, ...rows.map((r) => Math.max(0, r.netMinor)));

  const columns: DataTableColumn<RevenueRow>[] = [
    {
      key: "month",
      header: "Month",
      cell: (row) => <span className="font-mono font-bold">{row.month}</span>,
    },
    {
      key: "tier",
      header: "Sponsor tier",
      cell: (row) => (
        <Badge variant="secondary" className="border border-border font-mono font-bold">
          {row.tier}
        </Badge>
      ),
    },
    {
      key: "paid",
      header: "Paid",
      align: "right",
      cell: (row) => (
        <div className="flex flex-col md:items-end">
          <span className="font-mono font-bold">{formatMoney(row.paidMinor, row.currency)}</span>
          <span className="text-xs text-muted-foreground">{row.paidCount} orders</span>
        </div>
      ),
    },
    {
      key: "refunded",
      header: "Refunded",
      align: "right",
      cell: (row) => (
        <div className="flex flex-col md:items-end">
          <span className="font-mono font-bold">
            {formatMoney(row.refundedMinor, row.currency)}
          </span>
          <span className="text-xs text-muted-foreground">{row.refundedCount} orders</span>
        </div>
      ),
    },
    {
      key: "disputed",
      header: "Disputed",
      align: "right",
      cell: (row) => (
        <div className="flex flex-col md:items-end">
          <span className="font-mono font-bold">
            {formatMoney(row.disputedMinor, row.currency)}
          </span>
          <span className="text-xs text-muted-foreground">{row.disputedCount} orders</span>
        </div>
      ),
    },
    {
      key: "net",
      header: "Net revenue",
      align: "right",
      cell: (row) => {
        const pct =
          maxNet > 0 ? Math.min(100, Math.round((Math.max(0, row.netMinor) / maxNet) * 100)) : 0;
        return (
          <div className="flex min-w-28 flex-col gap-1 md:items-end">
            <span
              className={
                row.netMinor < 0
                  ? "font-mono font-bold text-destructive"
                  : "font-mono font-bold text-success"
              }
            >
              {formatMoney(row.netMinor, row.currency)}
            </span>
            <div
              aria-hidden="true"
              className="h-2 w-full overflow-hidden rounded-full border border-border/50 bg-secondary"
            >
              <div className="h-full bg-success" style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      },
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 font-heading text-4xl leading-tight">Revenue</h1>
          <p className="m-0 text-base text-muted-foreground">
            Monthly paid, refunded, and disputed sponsor orders by tier. Read-only; refunds are
            handled in the payment provider dashboard.
          </p>
        </div>
        <DateRangeField from={from} to={to} today={today} onChange={onRangeChange} />
      </header>

      {totals.length > 0 ? (
        <section aria-label="Revenue totals" className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {totals.map((total) => (
            <StickerCard key={total.currency} className="gap-3 py-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-muted-foreground">
                  Net revenue ({total.currency})
                </span>
                <Badge variant="outline" className="border-border font-mono font-bold">
                  {total.currency}
                </Badge>
              </div>
              <p
                className={
                  total.netMinor < 0
                    ? "m-0 font-pixel text-3xl leading-none font-bold text-destructive"
                    : "m-0 font-pixel text-3xl leading-none font-bold text-success"
                }
              >
                {formatMoney(total.netMinor, total.currency)}
              </p>
              <dl className="m-0 grid grid-cols-3 gap-2 border-t border-border/30 pt-2 text-xs">
                <div>
                  <dt className="text-muted-foreground">Paid</dt>
                  <dd className="m-0 font-mono font-bold">
                    {formatMoney(total.paidMinor, total.currency)} ({total.paidCount})
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Refunded</dt>
                  <dd className="m-0 font-mono font-bold">
                    {formatMoney(total.refundedMinor, total.currency)} ({total.refundedCount})
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Disputed</dt>
                  <dd className="m-0 font-mono font-bold">
                    {formatMoney(total.disputedMinor, total.currency)} ({total.disputedCount})
                  </dd>
                </div>
              </dl>
            </StickerCard>
          ))}
        </section>
      ) : null}

      <section aria-labelledby="revenue-table-heading" className="flex flex-col gap-3">
        <h2 id="revenue-table-heading" className="m-0 font-heading text-3xl">
          Monthly breakdown
        </h2>
        <DataTable
          caption="Monthly sponsor revenue by tier"
          columns={columns}
          rows={rows}
          rowKey={(row) => `${row.month}:${row.tier}:${row.currency}`}
          loading={loading}
          error={error}
          onRetry={onRetry}
          emptyTitle="No data"
          emptyDescription="No paid, refunded, or disputed sponsor orders fall inside this date range."
        />
      </section>
    </div>
  );
}
