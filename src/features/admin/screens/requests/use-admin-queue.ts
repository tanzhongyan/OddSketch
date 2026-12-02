"use client";

import type { QueueItem } from "@repo/shared/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTRPC } from "~/trpc/react";
import { showAuditToast } from "../../components/audit-toast";
import { extractErrorInfo } from "../../lib/format";

/** Cursor-paged moderation queue backed by `admin.reviewReports` and moderation mutations. */
export function useAdminQueue() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [accumulated, setAccumulated] = useState<QueueItem[]>([]);

  const query = useQuery(
    trpc.admin.reviewReports.queryOptions(cursor ? { cursor } : undefined, { retry: false }),
  );

  useEffect(() => {
    if (!query.data) return;
    if (!cursor) {
      setAccumulated(query.data.items);
    } else {
      setAccumulated((prev) => {
        const seen = new Set(prev.map((i) => i.adId));
        return [...prev, ...query.data.items.filter((i) => !seen.has(i.adId))];
      });
    }
  }, [query.data, cursor]);

  const invalidate = () => {
    setCursor(undefined);
    void queryClient.invalidateQueries({ queryKey: trpc.admin.reviewReports.queryKey() });
  };

  const approveMutation = useMutation(
    trpc.admin.approveAd.mutationOptions({
      onSuccess: (_res, vars) => {
        setAccumulated((prev) => prev.filter((item) => item.adId !== vars.adId));
        showAuditToast({ title: "Drawing approved" });
        invalidate();
      },
    }),
  );

  const rejectMutation = useMutation(
    trpc.admin.rejectAd.mutationOptions({
      onSuccess: (_res, vars) => {
        setAccumulated((prev) => prev.filter((item) => item.adId !== vars.adId));
        showAuditToast({ title: "Drawing rejected" });
        invalidate();
      },
    }),
  );

  const hideMutation = useMutation(
    trpc.admin.hideAd.mutationOptions({
      onSuccess: (_res, vars) => {
        setAccumulated((prev) => prev.filter((item) => item.adId !== vars.adId));
        showAuditToast({ title: "Drawing hidden" });
        invalidate();
      },
    }),
  );

  const restoreMutation = useMutation(
    trpc.admin.restoreAd.mutationOptions({
      onSuccess: (_res, vars) => {
        setAccumulated((prev) => prev.filter((item) => item.adId !== vars.adId));
        showAuditToast({ title: "Drawing restored" });
        invalidate();
      },
    }),
  );

  const mutationError =
    approveMutation.error ?? rejectMutation.error ?? hideMutation.error ?? restoreMutation.error;

  return {
    reports: accumulated,
    isLoading: query.isLoading && accumulated.length === 0,
    loadingMore: query.isFetching && cursor !== undefined,
    hasMore: Boolean(query.data?.nextCursor),
    loadMore: () => {
      if (query.data?.nextCursor) setCursor(query.data.nextCursor);
    },
    queryError: query.error ? extractErrorInfo(query.error) : null,
    actionError: mutationError ? extractErrorInfo(mutationError) : null,
    refetch: () => void query.refetch(),
    approve: (adId: string) => approveMutation.mutate({ adId }),
    reject: (adId: string) => rejectMutation.mutate({ adId }),
    hide: (adId: string) => hideMutation.mutate({ adId }),
    restore: (adId: string) => restoreMutation.mutate({ adId }),
    isPending:
      approveMutation.isPending ||
      rejectMutation.isPending ||
      hideMutation.isPending ||
      restoreMutation.isPending,
  };
}
