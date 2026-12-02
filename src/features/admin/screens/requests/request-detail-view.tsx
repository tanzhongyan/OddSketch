"use client";

import type { RequestDetail, SeedCampaignInput } from "@repo/shared/contract";
import { ArrowRight, Edit3, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { StaticCanvas } from "~/features/canvas-engine";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Badge } from "~/shared/components/ui/badge";
import { Button } from "~/shared/components/ui/button";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { DataTable, type DataTableColumn } from "../../components/data-table";
import { type ErrorInfo, formatPoints, formatUtcTimestamp } from "../../lib/format";
import { RequestForm } from "./request-form";
import { nextStepLabel, type RequestFieldErrors, requestRowToFormValues } from "./request-helpers";

export interface RequestDetailViewProps {
  detail: RequestDetail | null;
  loading?: boolean;
  error?: ErrorInfo | null;
  onRetry?: () => void;
  advancing?: boolean;
  advanceError?: string | null;
  conflictNotice?: string | null;
  onAdvance: () => void;
  updatingDraft?: boolean;
  draftErrors?: RequestFieldErrors;
  onUpdateDraft:
    | ((payload: SeedCampaignInput) => Promise<boolean>)
    | ((payload: SeedCampaignInput) => void);
}

type EntryRow = RequestDetail["entries"][number];

/** Request detail page: single next-step lifecycle button, draft editor, and ranked entry list. */
export function RequestDetailView({
  detail,
  loading = false,
  error = null,
  onRetry,
  advancing = false,
  advanceError = null,
  conflictNotice = null,
  onAdvance,
  updatingDraft = false,
  draftErrors = {},
  onUpdateDraft,
}: RequestDetailViewProps) {
  const [editingDraft, setEditingDraft] = useState(false);

  if (error) {
    return (
      <StickerCard variant="dashed" role="alert" className="gap-3 py-5">
        <p className="m-0 font-bold text-destructive">{error.message}</p>
        {error.requestId ? (
          <p className="m-0 font-mono text-xs text-muted-foreground">
            Request ID: {error.requestId}
          </p>
        ) : null}
        {onRetry ? (
          <div>
            <Button
              type="button"
              variant="outline"
              onClick={onRetry}
              className="min-h-10 border-2 border-border bg-card font-bold"
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              <span>Try again</span>
            </Button>
          </div>
        ) : null}
      </StickerCard>
    );
  }

  if (loading || !detail) {
    return (
      <output className="flex flex-col gap-4" aria-busy="true" aria-label="Loading request">
        <Skeleton className="h-12 w-72 rounded-lg" />
        <Skeleton className="h-44 rounded-xl" />
      </output>
    );
  }

  const { request, entries } = detail;
  const nextLabel = nextStepLabel(request.status);
  const votingStarted =
    request.status === "voting" || request.status === "closed" || request.status === "pinned";

  const entryColumns: DataTableColumn<EntryRow>[] = [
    {
      key: "drawing",
      header: "Drawing",
      cell: (row) => (
        <div className="w-28 overflow-hidden rounded border-2 border-border bg-card">
          <StaticCanvas strokes={row.strokes} fill />
        </div>
      ),
    },
    {
      key: "artist",
      header: "Artist",
      cell: (row) => <span className="font-bold">{row.artistHandle}</span>,
    },
    {
      key: "state",
      header: "Moderation",
      cell: (row) => (
        <Badge
          variant={row.state === "approved" ? "default" : "secondary"}
          className="border border-border font-bold"
        >
          {row.state}
        </Badge>
      ),
    },
    {
      key: "reports",
      header: "Reports",
      align: "right",
      cell: (row) => (
        <span className={row.reports > 0 ? "font-mono font-bold text-destructive" : "font-mono"}>
          {row.reports}
        </span>
      ),
    },
    {
      key: "rank",
      header: "Rank",
      align: "right",
      cell: (row) =>
        votingStarted && row.rank !== null ? (
          <span className="font-mono font-bold">#{row.rank}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/requests"
              className="text-sm font-bold text-brand-purple-ink underline underline-offset-2"
            >
              ← Requests
            </Link>
            <Badge variant="default" className="border border-border font-bold uppercase">
              {request.status}
            </Badge>
          </div>
          <h1 className="m-0 font-heading text-4xl leading-tight">{request.description}</h1>
          <p className="m-0 text-sm text-muted-foreground">
            {request.requesterName ? `Requested by ${request.requesterName}` : "Team Request"} ·{" "}
            {request.slots} slots · {formatPoints(request.prizes.entryPoints)} entry pts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {request.status === "draft" ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingDraft((v) => !v)}
              className="min-h-12 border-2 border-border bg-card px-4 font-bold"
            >
              <Edit3 aria-hidden="true" className="size-4" />
              <span>{editingDraft ? "Close editor" : "Edit draft"}</span>
            </Button>
          ) : null}
          {nextLabel ? (
            <CrayonButton type="button" disabled={advancing} onClick={onAdvance}>
              <span>{advancing ? "Advancing..." : nextLabel}</span>
              <ArrowRight aria-hidden="true" className="size-4" />
            </CrayonButton>
          ) : null}
        </div>
      </header>

      {conflictNotice ? (
        <p
          role="alert"
          className="m-0 rounded-lg border-2 border-pumpkin bg-secondary p-3 text-sm font-bold text-foreground"
        >
          {conflictNotice}
        </p>
      ) : null}

      {advanceError ? (
        <p
          role="alert"
          className="m-0 rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-sm font-bold text-destructive"
        >
          {advanceError}
        </p>
      ) : null}

      {editingDraft && request.status === "draft" ? (
        <RequestForm
          mode="edit"
          initialValues={requestRowToFormValues(request)}
          pending={updatingDraft}
          serverErrors={draftErrors}
          onSubmit={(payload) => {
            void Promise.resolve(onUpdateDraft(payload)).then((ok) => {
              if (ok !== false) setEditingDraft(false);
            });
          }}
          onCancel={() => setEditingDraft(false)}
        />
      ) : (
        <StickerCard className="grid grid-cols-1 gap-4 py-5 md:grid-cols-3">
          <div>
            <p className="m-0 text-xs font-bold text-muted-foreground uppercase">Draw window</p>
            <p className="m-0 text-sm font-bold">{formatUtcTimestamp(request.startsAt)}</p>
            <p className="m-0 text-xs text-muted-foreground">
              to {formatUtcTimestamp(request.endsAt)}
            </p>
          </div>
          <div>
            <p className="m-0 text-xs font-bold text-muted-foreground uppercase">Voting ends</p>
            <p className="m-0 text-sm font-bold">{formatUtcTimestamp(request.votingEndsAt)}</p>
          </div>
          <div>
            <p className="m-0 text-xs font-bold text-muted-foreground uppercase">Prizes</p>
            <ul className="m-0 list-none p-0 text-sm">
              {request.prizes.places.map((p) => (
                <li key={p.place}>
                  #{p.place}: <span className="font-mono font-bold">{p.cosmeticId}</span>
                  {p.points ? ` + ${formatPoints(p.points)} pts` : ""}
                </li>
              ))}
            </ul>
          </div>
        </StickerCard>
      )}

      <section aria-labelledby="entries-heading" className="flex flex-col gap-3">
        <h2 id="entries-heading" className="m-0 font-heading text-3xl">
          Entries ({entries.length})
        </h2>
        <DataTable
          caption="Submitted drawings for this Doodle Request"
          columns={entryColumns}
          rows={entries}
          rowKey={(row) => row.adId}
          emptyTitle="No entries yet"
          emptyDescription="Player drawings for this Request will appear here once submitted."
        />
      </section>
    </div>
  );
}
