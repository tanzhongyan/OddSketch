"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import { Skeleton } from "~/shared/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/shared/components/ui/table";
import { cn } from "~/shared/lib/utils";
import type { ErrorInfo } from "../lib/format";

export interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  /** Plain label for stacked mobile cards when `header` is a React element. */
  mobileLabel?: string;
  align?: "left" | "right";
  cell: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  columns: readonly DataTableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  caption?: string;
  loading?: boolean;
  error?: ErrorInfo | null;
  onRetry?: () => void;
  emptyTitle: string;
  emptyDescription: string;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
}

/**
 * Shared console list surface: semantic Table at >= 768 px, stacked StickerCards below 768 px,
 * cursor paging, loading skeletons, explicit empty state, and error state with request id.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  loading = false,
  error = null,
  onRetry,
  emptyTitle,
  emptyDescription,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
}: DataTableProps<T>) {
  if (error) {
    return (
      <StickerCard variant="dashed" role="alert" className="gap-3 py-5">
        <div className="flex items-start gap-3">
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-destructive" />
          <div className="flex flex-col gap-1">
            <h3 className="m-0 font-heading text-2xl text-foreground">Could not load data</h3>
            <p className="m-0 text-base text-muted-foreground">{error.message}</p>
            {error.requestId ? (
              <p className="m-0 font-mono text-xs text-muted-foreground">
                Request ID: {error.requestId}
              </p>
            ) : null}
          </div>
        </div>
        {onRetry ? (
          <div>
            <Button
              type="button"
              variant="outline"
              onClick={onRetry}
              className="min-h-10 border-2 border-border bg-card px-4 font-bold"
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              <span>Try again</span>
            </Button>
          </div>
        ) : null}
      </StickerCard>
    );
  }

  if (loading) {
    return (
      <output className="flex flex-col gap-2" aria-busy="true" aria-label="Loading rows">
        {["row-1", "row-2", "row-3", "row-4"].map((id) => (
          <Skeleton key={id} className="h-12 w-full rounded-lg" />
        ))}
      </output>
    );
  }

  if (rows.length === 0) {
    return (
      <StickerCard variant="dashed" role="status" className="gap-1.5 py-6 text-center">
        <h3 className="m-0 font-heading text-2xl">{emptyTitle}</h3>
        <p className="m-0 text-base text-muted-foreground">{emptyDescription}</p>
      </StickerCard>
    );
  }

  const [firstCol, ...restCols] = columns;

  return (
    <div className="flex flex-col gap-4">
      {/* Desktop table >= 768 px */}
      <div className="hidden rounded-xl border-3 border-border bg-card shadow-[4px_5px_0_var(--color-shadow)] md:block">
        <Table>
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {columns.map((col) => (
                <TableHead key={col.key} className={cn(col.align === "right" && "text-right")}>
                  {col.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={rowKey(row)}>
                {columns.map((col) => (
                  <TableCell key={col.key} className={cn(col.align === "right" && "text-right")}>
                    {col.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Stacked cards < 768 px */}
      <ul className="m-0 flex list-none flex-col gap-3 p-0 md:hidden">
        {rows.map((row) => (
          <li key={rowKey(row)}>
            <StickerCard className="gap-2.5 py-4">
              {firstCol ? (
                <div className="border-b border-border/30 pb-2 text-base font-bold text-foreground">
                  {firstCol.cell(row)}
                </div>
              ) : null}
              <dl className="m-0 grid grid-cols-1 gap-2">
                {restCols.map((col) => (
                  <div key={col.key} className="flex flex-col gap-0.5">
                    <dt className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                      {col.mobileLabel ?? col.header}
                    </dt>
                    <dd className="m-0 text-base text-foreground">{col.cell(row)}</dd>
                  </div>
                ))}
              </dl>
            </StickerCard>
          </li>
        ))}
      </ul>

      {hasMore && onLoadMore ? (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            disabled={loadingMore}
            onClick={onLoadMore}
            className="min-h-11 border-2 border-border bg-card px-5 font-bold"
          >
            {loadingMore ? "Loading more..." : "Load more"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
