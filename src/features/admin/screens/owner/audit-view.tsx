"use client";

import {
  ADMIN_ACTIONS,
  type AdminAction,
  AUDIT_RESULTS,
  type AuditRow,
  uuidSchema,
} from "@repo/shared/contract";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useId, useState } from "react";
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

export type AuditResult = (typeof AUDIT_RESULTS)[number];

/** Pure: builds the `admin.audit.list` query input from filter state. */
export function buildAuditListInput(params: {
  from: string;
  to: string;
  actorId: string;
  action: AdminAction | "all";
  targetId: string;
  result: AuditResult | "all";
  idFilter: string;
  cursor?: string;
}) {
  const parsedId = Number(params.idFilter.trim());
  const validId =
    params.idFilter.trim().length > 0 && Number.isInteger(parsedId) && parsedId >= 1
      ? parsedId
      : undefined;
  const trimmedActor = params.actorId.trim();
  const validActor = uuidSchema.safeParse(trimmedActor).success ? trimmedActor : undefined;

  return {
    from: params.from,
    to: params.to,
    ...(validActor ? { actorId: validActor } : {}),
    ...(params.action !== "all" ? { action: params.action } : {}),
    ...(params.targetId.trim() ? { targetId: params.targetId.trim() } : {}),
    ...(params.result !== "all" ? { result: params.result } : {}),
    ...(validId !== undefined ? { id: validId } : {}),
    ...(params.cursor ? { cursor: params.cursor } : {}),
  };
}

export interface AuditViewProps {
  from: string;
  to: string;
  today?: string;
  onRangeChange: (next: { from: string; to: string }) => void;
  actorId: string;
  onActorIdChange: (v: string) => void;
  action: AdminAction | "all";
  onActionChange: (v: AdminAction | "all") => void;
  targetId: string;
  onTargetIdChange: (v: string) => void;
  result: AuditResult | "all";
  onResultChange: (v: AuditResult | "all") => void;
  idFilter: string;
  onIdFilterChange: (v: string) => void;
  rows: readonly AuditRow[];
  loading?: boolean;
  loadingMore?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  error?: ErrorInfo | null;
  onRetry?: () => void;
}

/** Super-admin Audit log browser with filters and formatted JSON detail (`/admin/audit`). */
export function AuditView({
  from,
  to,
  today,
  onRangeChange,
  actorId,
  onActorIdChange,
  action,
  onActionChange,
  targetId,
  onTargetIdChange,
  result,
  onResultChange,
  idFilter,
  onIdFilterChange,
  rows,
  loading = false,
  loadingMore = false,
  hasMore = false,
  onLoadMore,
  error = null,
  onRetry,
}: AuditViewProps) {
  const actorFieldId = useId();
  const actionFieldId = useId();
  const targetFieldId = useId();
  const resultFieldId = useId();
  const rowIdFieldId = useId();
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const selectedRow = selectedId !== null ? (rows.find((r) => r.id === selectedId) ?? null) : null;

  const columns: DataTableColumn<AuditRow>[] = [
    {
      key: "id",
      header: "Row",
      cell: (row) => {
        const open = selectedId === row.id;
        return (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={open}
            onClick={() => setSelectedId(open ? null : row.id)}
            className="h-auto px-0 font-mono text-xs font-bold hover:bg-transparent"
          >
            {open ? (
              <ChevronDown aria-hidden="true" className="size-4" />
            ) : (
              <ChevronRight aria-hidden="true" className="size-4" />
            )}
            <span>#{row.id}</span>
          </Button>
        );
      },
    },
    {
      key: "at",
      header: "Time (UTC)",
      cell: (row) => <span className="font-mono text-xs">{formatUtcTimestamp(row.at)}</span>,
    },
    {
      key: "action",
      header: "Action",
      cell: (row) => (
        <Badge variant="secondary" className="border border-border font-mono text-xs font-bold">
          {row.action}
        </Badge>
      ),
    },
    {
      key: "actor",
      header: "Actor",
      cell: (row) => (
        <div className="flex flex-col text-xs">
          <span className="font-mono font-bold">{row.actorId ?? "anonymous"}</span>
          {row.actorRole ? <span className="text-muted-foreground">{row.actorRole}</span> : null}
        </div>
      ),
    },
    {
      key: "target",
      header: "Target",
      cell: (row) => (
        <span className="font-mono text-xs">
          {row.targetType ? `${row.targetType}:` : ""}
          {row.targetId ?? "—"}
        </span>
      ),
    },
    {
      key: "result",
      header: "Result",
      cell: (row) => (
        <Badge
          variant={row.result === "ok" ? "default" : "destructive"}
          className="border border-border font-bold"
        >
          {row.result}
        </Badge>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 font-heading text-4xl leading-tight">Audit log</h1>
          <p className="m-0 text-base text-muted-foreground">
            Append-only record of admin writes, user views, and denied access attempts. Select a row
            to inspect its formatted JSON detail.
          </p>
        </div>

        <DateRangeField from={from} to={to} today={today} onChange={onRangeChange} />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="flex flex-col gap-1">
            <Label
              htmlFor={rowIdFieldId}
              className="text-xs font-bold text-muted-foreground uppercase"
            >
              Audit row ID
            </Label>
            <Input
              id={rowIdFieldId}
              type="number"
              min={1}
              value={idFilter}
              placeholder="e.g. 42"
              onChange={(e) => onIdFilterChange(e.target.value)}
              className="h-10 border-2 border-border bg-card font-mono text-xs"
            />
          </div>

          <div className="flex flex-col gap-1">
            <Label
              htmlFor={actionFieldId}
              className="text-xs font-bold text-muted-foreground uppercase"
            >
              Action
            </Label>
            <Select
              value={action}
              onValueChange={(v) => {
                if (v) onActionChange(v as AdminAction | "all");
              }}
            >
              <SelectTrigger id={actionFieldId} className="h-10 border-2 border-border bg-card">
                <SelectValue>{action === "all" ? "All actions" : action}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All actions</SelectItem>
                {ADMIN_ACTIONS.map((act) => (
                  <SelectItem key={act} value={act}>
                    {act}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1">
            <Label
              htmlFor={resultFieldId}
              className="text-xs font-bold text-muted-foreground uppercase"
            >
              Result
            </Label>
            <Select
              value={result}
              onValueChange={(v) => {
                if (v) onResultChange(v as AuditResult | "all");
              }}
            >
              <SelectTrigger id={resultFieldId} className="h-10 border-2 border-border bg-card">
                <SelectValue>{result === "all" ? "All results" : result}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All results</SelectItem>
                {AUDIT_RESULTS.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1">
            <Label
              htmlFor={actorFieldId}
              className="text-xs font-bold text-muted-foreground uppercase"
            >
              Actor UUID
            </Label>
            <Input
              id={actorFieldId}
              value={actorId}
              placeholder="UUID..."
              onChange={(e) => onActorIdChange(e.target.value)}
              className="h-10 border-2 border-border bg-card font-mono text-xs"
            />
          </div>

          <div className="flex flex-col gap-1">
            <Label
              htmlFor={targetFieldId}
              className="text-xs font-bold text-muted-foreground uppercase"
            >
              Target ID
            </Label>
            <Input
              id={targetFieldId}
              value={targetId}
              placeholder="Target id..."
              onChange={(e) => onTargetIdChange(e.target.value)}
              className="h-10 border-2 border-border bg-card font-mono text-xs"
            />
          </div>
        </div>
      </header>

      {selectedRow ? (
        <StickerCard className="gap-3 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/30 pb-2">
            <div>
              <h2 className="m-0 font-heading text-2xl">
                Audit row #{selectedRow.id} · {selectedRow.action}
              </h2>
              <p className="m-0 font-mono text-xs text-muted-foreground">
                Request ID: {selectedRow.requestId} · {formatUtcTimestamp(selectedRow.at)}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSelectedId(null)}
              className="min-h-9 border-2 border-border bg-card font-bold"
            >
              Close JSON
            </Button>
          </div>
          <pre className="m-0 overflow-x-auto rounded-lg border-2 border-border bg-secondary p-3 font-mono text-xs text-foreground">
            {JSON.stringify(selectedRow.detail, null, 2)}
          </pre>
        </StickerCard>
      ) : null}

      <DataTable
        caption="Admin audit log rows"
        columns={columns}
        rows={rows}
        rowKey={(r) => String(r.id)}
        loading={loading}
        loadingMore={loadingMore}
        hasMore={hasMore}
        onLoadMore={onLoadMore}
        error={error}
        onRetry={onRetry}
        emptyTitle="No audit entries match"
        emptyDescription="Admin actions matching your date range and filters appear here."
      />
    </div>
  );
}
