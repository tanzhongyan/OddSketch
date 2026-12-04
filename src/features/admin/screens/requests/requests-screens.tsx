"use client";

import type { RequestRow } from "@repo/shared/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useTRPC } from "~/trpc/react";
import { showAuditToast } from "../../components/audit-toast";
import { extractErrorInfo } from "../../lib/format";
import { RequestDetailView } from "./request-detail-view";
import { RequestForm } from "./request-form";
import {
  mapServerRequestError,
  prefilledRequestFormValues,
  type RequestFieldErrors,
  type RequestPrefill,
  type RequestStatus,
} from "./request-helpers";
import { RequestsListView } from "./requests-list-view";

/** Connected Requests list screen (`/admin/requests`). */
export function RequestsListScreen() {
  const trpc = useTRPC();
  const [statusFilter, setStatusFilter] = useState<RequestStatus | "all">("all");
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [rows, setRows] = useState<RequestRow[]>([]);

  const input = {
    ...(statusFilter !== "all" ? { status: statusFilter } : {}),
    ...(cursor ? { cursor } : {}),
  };

  const query = useQuery(trpc.admin.requests.list.queryOptions(input, { retry: false }));

  useEffect(() => {
    if (!query.data) return;
    if (!cursor) {
      setRows(query.data.items);
    } else {
      setRows((prev) => {
        const seen = new Set(prev.map((r) => r.campaignId));
        return [...prev, ...query.data.items.filter((r) => !seen.has(r.campaignId))];
      });
    }
  }, [query.data, cursor]);

  return (
    <RequestsListView
      statusFilter={statusFilter}
      onStatusChange={(next) => {
        setStatusFilter(next);
        setCursor(undefined);
        setRows([]);
      }}
      rows={rows}
      loading={query.isLoading && rows.length === 0}
      loadingMore={query.isFetching && cursor !== undefined}
      hasMore={Boolean(query.data?.nextCursor)}
      onLoadMore={() => {
        if (query.data?.nextCursor) setCursor(query.data.nextCursor);
      }}
      error={query.error ? extractErrorInfo(query.error) : null}
      onRetry={() => void query.refetch()}
    />
  );
}

/** Connected New Request screen (`/admin/requests/new`), optionally prefilled from a partner. */
export function RequestNewScreen({ prefill = {} }: { prefill?: RequestPrefill }) {
  const trpc = useTRPC();
  const router = useRouter();
  const [serverErrors, setServerErrors] = useState<RequestFieldErrors>({});

  const createMutation = useMutation(
    trpc.admin.seedCampaign.mutationOptions({
      onSuccess: ({ campaignId }) => {
        setServerErrors({});
        showAuditToast({
          title: "Draft request created",
          description: "Opened in draft state.",
        });
        router.push(`/admin/requests/${campaignId}`);
      },
      onError: (err) => {
        setServerErrors(mapServerRequestError(extractErrorInfo(err).message));
      },
    }),
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <Link
          href="/admin/requests"
          className="w-fit text-sm font-bold text-brand-purple-ink underline underline-offset-2"
        >
          ← Requests
        </Link>
        <h1 className="m-0 font-heading text-4xl leading-tight">New Doodle Request</h1>
        <p className="m-0 text-base text-muted-foreground">
          New requests start in draft so you can preview and edit before publishing.
        </p>
      </header>

      <RequestForm
        mode="create"
        initialValues={prefilledRequestFormValues(prefill)}
        pending={createMutation.isPending}
        serverErrors={serverErrors}
        onSubmit={(payload) => createMutation.mutate(payload)}
        onCancel={() => router.push("/admin/requests")}
      />
    </div>
  );
}

/** Connected Request Detail screen (`/admin/requests/[id]`). */
export function RequestDetailScreen({ campaignId }: { campaignId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);
  const [advanceError, setAdvanceError] = useState<string | null>(null);
  const [draftErrors, setDraftErrors] = useState<RequestFieldErrors>({});

  const detailQuery = useQuery(
    trpc.admin.requests.get.queryOptions({ campaignId }, { retry: false }),
  );

  const advanceMutation = useMutation(
    trpc.admin.advanceCampaign.mutationOptions({
      onSuccess: (res) => {
        setConflictNotice(null);
        setAdvanceError(null);
        showAuditToast({
          title: `Request moved to ${res.status}`,
        });
        void queryClient.invalidateQueries({
          queryKey: trpc.admin.requests.get.queryKey({ campaignId }),
        });
      },
      onError: (err) => {
        const info = extractErrorInfo(err);
        if (info.code === "CONFLICT") {
          setConflictNotice("Someone else moved this Request. Reloaded the latest state.");
          setAdvanceError(null);
          void detailQuery.refetch();
        } else {
          setAdvanceError(info.message);
        }
      },
    }),
  );

  const updateDraftMutation = useMutation(
    trpc.admin.requests.updateDraft.mutationOptions({
      onSuccess: () => {
        setDraftErrors({});
        showAuditToast({ title: "Draft updated" });
        void queryClient.invalidateQueries({
          queryKey: trpc.admin.requests.get.queryKey({ campaignId }),
        });
      },
      onError: (err) => {
        const info = extractErrorInfo(err);
        if (info.code === "CONFLICT") {
          setConflictNotice("Someone else moved this Request out of draft. Reloaded latest state.");
          void detailQuery.refetch();
        }
        setDraftErrors(mapServerRequestError(info.message));
      },
    }),
  );

  return (
    <RequestDetailView
      detail={detailQuery.data ?? null}
      loading={detailQuery.isLoading}
      error={detailQuery.error ? extractErrorInfo(detailQuery.error) : null}
      onRetry={() => void detailQuery.refetch()}
      advancing={advanceMutation.isPending}
      advanceError={advanceError}
      conflictNotice={conflictNotice}
      onAdvance={() => {
        if (!detailQuery.data) return;
        advanceMutation.mutate({
          campaignId,
          expectedStatus: detailQuery.data.request.status,
        });
      }}
      updatingDraft={updateDraftMutation.isPending}
      draftErrors={draftErrors}
      onUpdateDraft={async (payload) => {
        try {
          await updateDraftMutation.mutateAsync({ campaignId, ...payload });
          return true;
        } catch {
          return false;
        }
      }}
    />
  );
}
