"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReportedAd } from "../types";
import { useRequestsPort } from "./use-requests-port";

const queueKey = ["requests", "review"] as const;

/** The moderation queue plus its three decisions; each decision refreshes the queue. */
export function useAdminQueue() {
  const port = useRequestsPort();
  const queryClient = useQueryClient();
  const query = useQuery<ReportedAd[]>({
    queryKey: queueKey,
    queryFn: () => port.reviewReports(),
    retry: false,
  });
  const decide = useMutation<
    { ok: true },
    Error,
    { kind: "approve" | "reject" | "hide"; adId: string }
  >({
    mutationFn: ({ kind, adId }) => port[kind]({ adId }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queueKey }),
  });
  return {
    reports: query.data,
    isLoading: query.isLoading,
    error: query.error ?? decide.error,
    refetch: () => void query.refetch(),
    approve: (adId: string) => decide.mutate({ kind: "approve", adId }),
    reject: (adId: string) => decide.mutate({ kind: "reject", adId }),
    hide: (adId: string) => decide.mutate({ kind: "hide", adId }),
    isPending: decide.isPending,
  };
}
