"use client";

import type { AdminFeedbackRow } from "@repo/shared/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTRPC } from "~/trpc/react";
import { showAuditToast } from "../../components/audit-toast";
import { defaultDateRange, extractErrorInfo, utcToday, validateDateRange } from "../../lib/format";
import {
  buildFeedbackListInput,
  type FeedbackHandledFilter,
  type FeedbackKind,
  FeedbackView,
} from "./feedback-view";

/** Connected Feedback screen backed by `admin.feedback.{list,counts,mark}`. */
export function FeedbackScreen() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const today = utcToday();
  const [range, setRange] = useState(() => defaultDateRange(today, 30));
  const [kindFilter, setKindFilter] = useState<FeedbackKind | "all">("all");
  const [pageFilter, setPageFilter] = useState("");
  const [handledFilter, setHandledFilter] = useState<FeedbackHandledFilter>("all");
  const [search, setSearch] = useState("");
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [rows, setRows] = useState<AdminFeedbackRow[]>([]);
  const [markError, setMarkError] = useState<string | null>(null);

  const rangeValid = validateDateRange(range.from, range.to) === null;
  const listInput = buildFeedbackListInput({
    from: range.from,
    to: range.to,
    kind: kindFilter,
    pageFilter,
    handled: handledFilter,
    search,
    cursor,
  });

  const listQuery = useQuery(
    trpc.admin.feedback.list.queryOptions(listInput, { enabled: rangeValid, retry: false }),
  );
  const countsQuery = useQuery(
    trpc.admin.feedback.counts.queryOptions(range, { enabled: rangeValid, retry: false }),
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

  const markMutation = useMutation(
    trpc.admin.feedback.mark.mutationOptions({
      onSuccess: (updated) => {
        setMarkError(null);
        setRows((prev) => {
          const mapped = prev.map((r) => (r.id === updated.id ? updated : r));
          if (handledFilter === "handled") return mapped.filter((r) => r.handledAt !== null);
          if (handledFilter === "unhandled") return mapped.filter((r) => r.handledAt === null);
          return mapped;
        });
        showAuditToast({
          title: updated.handledAt ? "Marked feedback handled" : "Marked feedback unhandled",
        });
        if (cursor === undefined) {
          void queryClient.invalidateQueries({ queryKey: trpc.admin.feedback.list.queryKey() });
        }
        void queryClient.invalidateQueries({ queryKey: trpc.admin.feedback.counts.queryKey() });
      },
      onError: (err) => setMarkError(extractErrorInfo(err).message),
    }),
  );

  const resetPaging = () => {
    setCursor(undefined);
    setRows([]);
  };

  return (
    <FeedbackView
      from={range.from}
      to={range.to}
      today={today}
      onRangeChange={(next) => {
        setRange(next);
        resetPaging();
      }}
      kindFilter={kindFilter}
      onKindChange={(v) => {
        setKindFilter(v);
        resetPaging();
      }}
      pageFilter={pageFilter}
      onPageFilterChange={(v) => {
        setPageFilter(v);
        resetPaging();
      }}
      handledFilter={handledFilter}
      onHandledChange={(v) => {
        setHandledFilter(v);
        resetPaging();
      }}
      search={search}
      onSearchChange={(v) => {
        setSearch(v);
        resetPaging();
      }}
      counts={countsQuery.data ?? { byDay: [], byPage: [] }}
      rows={rows}
      loading={listQuery.isLoading && rows.length === 0}
      loadingMore={listQuery.isFetching && cursor !== undefined}
      hasMore={Boolean(listQuery.data?.nextCursor)}
      onLoadMore={() => {
        if (listQuery.data?.nextCursor) setCursor(listQuery.data.nextCursor);
      }}
      error={listQuery.error ? extractErrorInfo(listQuery.error) : null}
      onRetry={() => void listQuery.refetch()}
      markingId={markMutation.isPending ? (markMutation.variables?.id ?? null) : null}
      markError={markError}
      onToggleHandled={(id, handled) => markMutation.mutate({ id, handled })}
    />
  );
}
