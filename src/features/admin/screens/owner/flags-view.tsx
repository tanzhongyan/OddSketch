"use client";

import type { RouteOutput } from "@repo/shared/contract";
import { Badge } from "~/shared/components/ui/badge";
import { DataTable, type DataTableColumn } from "../../components/data-table";
import type { ErrorInfo } from "../../lib/format";

export type AdminFlagRow = RouteOutput<"admin.flags.list">[number];

/** Pure: human-readable source label for a feature flag value. */
export function flagSourceLabel(source: AdminFlagRow["source"]): string {
  switch (source) {
    case "global_config":
      return "Global Config";
    case "env_override":
      return "FEATURE_FLAGS_OVERRIDE";
    case "default":
      return "Safe default";
  }
}

export interface FlagsViewProps {
  rows: readonly AdminFlagRow[];
  loading?: boolean;
  error?: ErrorInfo | null;
  onRetry?: () => void;
}

/** Read-only Super-admin Feature Flags table (`/admin/flags`). */
export function FlagsView({ rows, loading = false, error = null, onRetry }: FlagsViewProps) {
  const columns: DataTableColumn<AdminFlagRow>[] = [
    {
      key: "name",
      header: "Flag",
      cell: (row) => <span className="font-mono font-bold">{row.name}</span>,
    },
    {
      key: "value",
      header: "Current value",
      cell: (row) => (
        <Badge
          variant={row.value ? "default" : "secondary"}
          className="border border-border font-bold"
        >
          {row.value ? "On" : "Off"}
        </Badge>
      ),
    },
    {
      key: "safeDefault",
      header: "Safe default",
      cell: (row) => (
        <Badge variant="outline" className="border-border font-bold">
          {row.safeDefault ? "On" : "Off"}
        </Badge>
      ),
    },
    {
      key: "source",
      header: "Value source",
      cell: (row) => (
        <span className="font-mono text-xs font-bold">{flagSourceLabel(row.source)}</span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="m-0 font-heading text-4xl leading-tight">Feature flags</h1>
        <p className="m-0 text-base text-muted-foreground">
          Read-only registry view. Flags are changed in the Vercel dashboard or via{" "}
          <code className="font-mono text-xs">FEATURE_FLAGS_OVERRIDE</code>.
        </p>
      </header>

      <DataTable
        caption="Feature flag registry with current values and sources"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.name}
        loading={loading}
        error={error}
        onRetry={onRetry}
        emptyTitle="No flags registered"
        emptyDescription="Feature flags from the shared registry appear here."
      />
    </div>
  );
}
