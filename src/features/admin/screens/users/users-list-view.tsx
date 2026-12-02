"use client";

import type { UserRow } from "@repo/shared/contract";
import { Search } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useId } from "react";
import { Badge } from "~/shared/components/ui/badge";
import { Button } from "~/shared/components/ui/button";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import { DataTable, type DataTableColumn } from "../../components/data-table";
import { type ErrorInfo, formatUtcTimestamp } from "../../lib/format";

export interface UsersListViewProps {
  queryText: string;
  onQueryTextChange: (q: string) => void;
  onSearchSubmit: () => void;
  rows: readonly UserRow[];
  loading?: boolean;
  loadingMore?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  error?: ErrorInfo | null;
  onRetry?: () => void;
}

/** Users lookup screen: handle prefix (case-insensitive) or exact user UUID. */
export function UsersListView({
  queryText,
  onQueryTextChange,
  onSearchSubmit,
  rows,
  loading = false,
  loadingMore = false,
  hasMore = false,
  onLoadMore,
  error = null,
  onRetry,
}: UsersListViewProps) {
  const searchId = useId();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSearchSubmit();
  };

  const columns: DataTableColumn<UserRow>[] = [
    {
      key: "handle",
      header: "Player",
      cell: (row) => (
        <div className="flex flex-col">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/admin/users/${row.id}`}
              className="font-bold text-foreground underline decoration-border/60 underline-offset-2 hover:text-brand-purple-ink"
            >
              {row.handle}
            </Link>
            {row.banned ? (
              <Badge variant="destructive" className="border border-border font-bold">
                Banned
              </Badge>
            ) : null}
          </div>
          <span className="font-mono text-xs text-muted-foreground">{row.id}</span>
        </div>
      ),
    },
    {
      key: "account",
      header: "Account",
      cell: (row) => (
        <div className="flex items-center gap-1.5">
          <Badge
            variant={row.linked ? "default" : "secondary"}
            className="border border-border font-bold"
          >
            {row.linked ? "Linked" : "Guest"}
          </Badge>
          {row.provider ? (
            <span className="text-xs text-muted-foreground capitalize">{row.provider}</span>
          ) : null}
        </div>
      ),
    },
    {
      key: "createdAt",
      header: "Created (UTC)",
      cell: (row) => <span className="font-mono text-xs">{formatUtcTimestamp(row.createdAt)}</span>,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="m-0 font-heading text-4xl leading-tight">Users</h1>
        <p className="m-0 text-base text-muted-foreground">
          Find players by handle prefix or exact UUID. Opening a player records a{" "}
          <code className="font-mono text-xs">user.view</code> audit entry.
        </p>
      </header>

      <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-64 flex-1 flex-col gap-1">
          <Label htmlFor={searchId} className="text-xs font-bold text-muted-foreground uppercase">
            Handle prefix or user ID
          </Label>
          <Input
            id={searchId}
            type="search"
            value={queryText}
            placeholder="e.g. Moody or 11111111-1111-4111-8111-111111111111"
            onChange={(e) => onQueryTextChange(e.target.value)}
            className="h-10 border-2 border-border bg-card"
          />
        </div>
        <Button type="submit" className="min-h-10 border-2 border-border px-4 font-bold">
          <Search aria-hidden="true" className="size-4" />
          <span>Search</span>
        </Button>
      </form>

      <DataTable
        caption="Players matching lookup"
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        loading={loading}
        loadingMore={loadingMore}
        hasMore={hasMore}
        onLoadMore={onLoadMore}
        error={error}
        onRetry={onRetry}
        emptyTitle="No players found"
        emptyDescription="Try a shorter handle prefix or paste the exact user UUID."
      />
    </div>
  );
}
