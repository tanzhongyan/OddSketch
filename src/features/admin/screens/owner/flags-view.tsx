"use client";

import type { RouteOutput } from "@repo/shared/contract";
import { Badge } from "~/shared/components/ui/badge";
import { Button } from "~/shared/components/ui/button";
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
    case "console":
      return "Console";
    case "default":
      return "Safe default";
  }
}

export interface FlagsViewProps {
  rows: readonly AdminFlagRow[];
  loading?: boolean;
  error?: ErrorInfo | null;
  onRetry?: () => void;
  /** Turns a flag on or off in the console. */
  onToggle?: (name: AdminFlagRow["name"], value: boolean) => void;
  /** The flag whose change is being saved. */
  savingName?: AdminFlagRow["name"] | null;
  toggleError?: string | null;
}

/** Super-admin Feature Flags table (`/admin/flags`) with a console switch per flag. */
export function FlagsView({
  rows,
  loading = false,
  error = null,
  onRetry,
  onToggle,
  savingName = null,
  toggleError = null,
}: FlagsViewProps) {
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
    {
      key: "change",
      header: "Change",
      align: "right",
      cell: (row) =>
        row.source === "env_override" ? (
          <span className="text-xs text-muted-foreground">Set by FEATURE_FLAGS_OVERRIDE</span>
        ) : (
          <Button
            type="button"
            variant={row.value ? "outline" : "default"}
            size="sm"
            disabled={!onToggle || savingName === row.name}
            onClick={() => onToggle?.(row.name, !row.value)}
            className="min-h-9 border-2 border-border font-bold"
          >
            {row.value ? "Turn off" : "Turn on"}
            <span className="sr-only"> {row.name}</span>
          </Button>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="m-0 font-heading text-4xl leading-tight">Feature flags</h1>
        <p className="m-0 text-base text-muted-foreground">
          A change here applies within a minute and is written to the audit log.{" "}
          <code className="font-mono text-xs">FEATURE_FLAGS_OVERRIDE</code> still wins over it.
        </p>
      </header>

      {toggleError ? (
        <p
          role="alert"
          className="m-0 rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-sm font-bold text-destructive"
        >
          {toggleError}
        </p>
      ) : null}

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
