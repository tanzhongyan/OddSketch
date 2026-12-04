"use client";

import {
  PARTNER_NOTE_MAX,
  PARTNER_STATUSES,
  type PartnerApplication,
  type PartnerStatus,
} from "@repo/shared/contract";
import { ExternalLink, FilePlus2, NotebookPen } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { PARTNER_TIMING_LABELS } from "~/features/partners";
import { Badge } from "~/shared/components/ui/badge";
import { Button } from "~/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/shared/components/ui/dialog";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/shared/components/ui/select";
import { Textarea } from "~/shared/components/ui/textarea";
import { DataTable, type DataTableColumn } from "../../components/data-table";
import { type ErrorInfo, formatUtcTimestamp } from "../../lib/format";

export const PARTNER_STATUS_LABELS: Record<PartnerStatus, string> = {
  new: "New",
  contacted: "Contacted",
  approved: "Approved",
  declined: "Declined",
  archived: "Archived",
};

/** Pure: converts filter state into the `admin.partners.list` input. */
export function buildPartnersListInput(params: {
  status: PartnerStatus | "all";
  search: string;
  cursor?: string;
}) {
  return {
    ...(params.status !== "all" ? { status: params.status } : {}),
    ...(params.search.trim() ? { q: params.search.trim() } : {}),
    ...(params.cursor ? { cursor: params.cursor } : {}),
  };
}

/** Pure: the new Request form prefilled with the application's brand, website and idea. */
export function partnerRequestHref(row: PartnerApplication): string {
  const query = new URLSearchParams({ brand: row.brand, idea: row.idea });
  if (row.website) query.set("website", row.website);
  return `/admin/requests/new?${query.toString()}`;
}

export interface PartnersViewProps {
  statusFilter: PartnerStatus | "all";
  onStatusFilterChange: (value: PartnerStatus | "all") => void;
  search: string;
  onSearchChange: (value: string) => void;
  newCount: number;
  rows: readonly PartnerApplication[];
  loading?: boolean;
  loadingMore?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  error?: ErrorInfo | null;
  onRetry?: () => void;
  savingId?: string | null;
  saveError?: string | null;
  onStatusChange: (id: string, status: PartnerStatus) => void;
  onNoteSave: (id: string, note: string) => void;
}

function NoteDialog({
  row,
  saving,
  onClose,
  onSave,
}: {
  row: PartnerApplication | null;
  saving: boolean;
  onClose: () => void;
  onSave: (id: string, note: string) => void;
}) {
  const noteId = useId();
  const hintId = useId();
  const [draft, setDraft] = useState(row?.adminNote ?? "");
  return (
    <Dialog open={row !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="border-3 border-border bg-card sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-heading text-2xl">Private note</DialogTitle>
          <DialogDescription>
            {row ? `Only staff see this note on ${row.brand}.` : null}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={noteId} className="font-bold">
            Note
          </Label>
          <Textarea
            id={noteId}
            value={draft}
            rows={5}
            maxLength={PARTNER_NOTE_MAX}
            aria-describedby={hintId}
            onChange={(event) => setDraft(event.target.value)}
            className="border-2 border-border bg-card"
          />
          <p id={hintId} className="m-0 text-xs text-muted-foreground">
            {draft.length} / {PARTNER_NOTE_MAX}. Leave it empty to clear the note.
          </p>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} className="border-2">
            Cancel
          </Button>
          <Button
            type="button"
            disabled={saving}
            onClick={() => row && onSave(row.id, draft)}
            className="border-2 border-border font-bold"
          >
            {saving ? "Saving…" : "Save note"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Presentational Partners screen: brand applications with status, note and Request prefill. */
export function PartnersView({
  statusFilter,
  onStatusFilterChange,
  search,
  onSearchChange,
  newCount,
  rows,
  loading = false,
  loadingMore = false,
  hasMore = false,
  onLoadMore,
  error = null,
  onRetry,
  savingId = null,
  saveError = null,
  onStatusChange,
  onNoteSave,
}: PartnersViewProps) {
  const searchId = useId();
  const statusId = useId();
  const [noteRow, setNoteRow] = useState<PartnerApplication | null>(null);

  const columns: DataTableColumn<PartnerApplication>[] = [
    {
      key: "brand",
      header: "Brand",
      cell: (row) => (
        <div className="flex flex-col gap-1">
          <span className="font-bold">{row.brand}</span>
          {row.website ? (
            <a
              href={row.website}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-bold break-all text-brand-purple-ink underline underline-offset-2"
            >
              {row.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
              <ExternalLink aria-hidden="true" className="size-3 shrink-0" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          ) : null}
          <span className="text-xs text-muted-foreground">{PARTNER_TIMING_LABELS[row.timing]}</span>
        </div>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      cell: (row) => (
        <div className="flex flex-col gap-1">
          <span className="text-sm">{row.contactName}</span>
          <a
            href={`mailto:${row.email}`}
            className="text-xs font-bold break-all text-brand-purple-ink underline underline-offset-2"
          >
            {row.email}
          </a>
        </div>
      ),
    },
    {
      key: "idea",
      header: "What to draw",
      cell: (row) => (
        <div className="flex max-w-md flex-col gap-1.5">
          <p className="m-0 text-sm text-pretty wrap-break-word">{row.idea}</p>
          {row.adminNote ? (
            <p className="m-0 rounded-md border border-dashed border-border bg-secondary px-2 py-1 text-xs wrap-break-word">
              <span className="font-bold">Note:</span> {row.adminNote}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "createdAt",
      header: "Received (UTC)",
      cell: (row) => <span className="font-mono text-xs">{formatUtcTimestamp(row.createdAt)}</span>,
    },
    {
      key: "status",
      header: "Status",
      align: "right",
      cell: (row) => (
        <div className="flex flex-col items-start gap-2 md:items-end">
          <Select
            value={row.status}
            onValueChange={(value) => {
              if (value && value !== row.status) onStatusChange(row.id, value as PartnerStatus);
            }}
            disabled={savingId === row.id}
          >
            <SelectTrigger
              aria-label={`Status of ${row.brand}`}
              className="h-9 w-36 border-2 border-border bg-card"
            >
              <SelectValue>{PARTNER_STATUS_LABELS[row.status]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {PARTNER_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {PARTNER_STATUS_LABELS[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setNoteRow(row)}
            className="min-h-9 border-2 border-border font-bold"
          >
            <NotebookPen aria-hidden="true" className="size-3.5" />
            <span>{row.adminNote ? "Edit note" : "Add note"}</span>
            <span className="sr-only"> for {row.brand}</span>
          </Button>
          {row.status === "approved" ? (
            <Link
              href={partnerRequestHref(row)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border-2 border-border bg-brand-purple px-3 text-sm font-bold text-brand-purple-foreground"
            >
              <FilePlus2 aria-hidden="true" className="size-3.5" />
              Create a Request
              <span className="sr-only"> for {row.brand}</span>
            </Link>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="m-0 font-heading text-4xl leading-tight">Partners</h1>
            <Badge
              variant={newCount > 0 ? "default" : "secondary"}
              className="border border-border font-bold"
            >
              {newCount} new
            </Badge>
          </div>
          <p className="m-0 text-base text-muted-foreground">
            Brand applications from the partner page, newest first. Approve one to create its
            Request.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-52 flex-1 flex-col gap-1">
            <Label htmlFor={searchId} className="text-xs font-bold text-muted-foreground uppercase">
              Search brand or email
            </Label>
            <Input
              id={searchId}
              type="search"
              value={search}
              placeholder="Brand or email…"
              onChange={(event) => onSearchChange(event.target.value)}
              className="h-10 border-2 border-border bg-card"
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor={statusId} className="text-xs font-bold text-muted-foreground uppercase">
              Status
            </Label>
            <Select
              value={statusFilter}
              onValueChange={(value) => {
                if (value) onStatusFilterChange(value as PartnerStatus | "all");
              }}
            >
              <SelectTrigger id={statusId} className="h-10 w-40 border-2 border-border bg-card">
                <SelectValue>
                  {statusFilter === "all" ? "All statuses" : PARTNER_STATUS_LABELS[statusFilter]}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {PARTNER_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    {PARTNER_STATUS_LABELS[status]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </header>

      {saveError ? (
        <p
          role="alert"
          className="m-0 rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-sm font-bold text-destructive"
        >
          {saveError}
        </p>
      ) : null}

      <DataTable
        caption="Brand applications"
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        loading={loading}
        loadingMore={loadingMore}
        hasMore={hasMore}
        onLoadMore={onLoadMore}
        error={error}
        onRetry={onRetry}
        emptyTitle="No applications match"
        emptyDescription="Applications brands send from the partner page appear here."
      />

      <NoteDialog
        key={noteRow?.id ?? "closed"}
        row={noteRow}
        saving={noteRow !== null && savingId === noteRow.id}
        onClose={() => setNoteRow(null)}
        onSave={(id, note) => {
          onNoteSave(id, note);
          setNoteRow(null);
        }}
      />
    </div>
  );
}
