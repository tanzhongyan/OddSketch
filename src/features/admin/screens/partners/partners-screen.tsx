"use client";

import type { PartnerApplication, PartnerStatus } from "@repo/shared/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTRPC } from "~/trpc/react";
import { showAuditToast } from "../../components/audit-toast";
import { extractErrorInfo } from "../../lib/format";
import { buildPartnersListInput, PARTNER_STATUS_LABELS, PartnersView } from "./partners-view";

/** Connected Partners screen backed by `admin.partners.{list,update}`. */
export function PartnersScreen() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<PartnerStatus | "all">("all");
  const [search, setSearch] = useState("");
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [rows, setRows] = useState<PartnerApplication[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);

  const listQuery = useQuery(
    trpc.admin.partners.list.queryOptions(
      buildPartnersListInput({ status: statusFilter, search, cursor }),
      { retry: false },
    ),
  );

  useEffect(() => {
    if (!listQuery.data) return;
    if (!cursor) {
      setRows(listQuery.data.items);
    } else {
      setRows((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        return [...prev, ...listQuery.data.items.filter((r) => !seen.has(r.id))];
      });
    }
  }, [listQuery.data, cursor]);

  const updateMutation = useMutation(
    trpc.admin.partners.update.mutationOptions({
      onSuccess: (updated, variables) => {
        setSaveError(null);
        setRows((prev) =>
          prev
            .map((r) => (r.id === updated.id ? updated : r))
            .filter((r) => statusFilter === "all" || r.status === statusFilter),
        );
        showAuditToast({
          title: variables.status
            ? `${updated.brand}: ${PARTNER_STATUS_LABELS[updated.status]}`
            : `Note saved for ${updated.brand}`,
        });
        void queryClient.invalidateQueries({ queryKey: trpc.admin.partners.list.queryKey() });
      },
      onError: (err) => setSaveError(extractErrorInfo(err).message),
    }),
  );

  const resetPaging = () => {
    setCursor(undefined);
    setRows([]);
  };

  return (
    <PartnersView
      statusFilter={statusFilter}
      onStatusFilterChange={(value) => {
        setStatusFilter(value);
        resetPaging();
      }}
      search={search}
      onSearchChange={(value) => {
        setSearch(value);
        resetPaging();
      }}
      newCount={listQuery.data?.newCount ?? 0}
      rows={rows}
      loading={listQuery.isLoading && rows.length === 0}
      loadingMore={listQuery.isFetching && cursor !== undefined}
      hasMore={Boolean(listQuery.data?.nextCursor)}
      onLoadMore={() => {
        if (listQuery.data?.nextCursor) setCursor(listQuery.data.nextCursor);
      }}
      error={listQuery.error ? extractErrorInfo(listQuery.error) : null}
      onRetry={() => void listQuery.refetch()}
      savingId={updateMutation.isPending ? (updateMutation.variables?.id ?? null) : null}
      saveError={saveError}
      onStatusChange={(id, status) => updateMutation.mutate({ id, status })}
      onNoteSave={(id, note) => updateMutation.mutate({ id, note })}
    />
  );
}
