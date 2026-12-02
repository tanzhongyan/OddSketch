"use client";

import type { UserRow, UserSectionName, UserSummary } from "@repo/shared/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTRPC } from "~/trpc/react";
import { useAdminViewer } from "../../components/admin-shell";
import { showAuditToast } from "../../components/audit-toast";
import { type ErrorInfo, extractErrorInfo, formatPoints } from "../../lib/format";
import { UserDetailView } from "./user-detail-view";
import { UsersListView } from "./users-list-view";

const EMPTY_SECTIONS: UserSummary["sections"] = {
  ledger: { items: [], nextCursor: null },
  daily: { items: [], nextCursor: null },
  matches: { items: [], nextCursor: null },
  entries: { items: [], nextCursor: null },
  inventory: { items: [], nextCursor: null },
  orders: { items: [], nextCursor: null },
  feedback: { items: [], nextCursor: null },
  bans: { items: [], nextCursor: null },
};

/** Connected Users Lookup screen (`/admin/users`). */
export function UsersListScreen() {
  const trpc = useTRPC();
  const [queryText, setQueryText] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [rows, setRows] = useState<UserRow[]>([]);

  const query = useQuery(
    trpc.admin.users.lookup.queryOptions(
      {
        ...(submittedQuery.trim() ? { q: submittedQuery.trim() } : {}),
        ...(cursor ? { cursor } : {}),
      },
      { retry: false },
    ),
  );

  useEffect(() => {
    if (!query.data) return;
    if (!cursor) {
      setRows(query.data.items);
    } else {
      setRows((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        return [...prev, ...query.data.items.filter((r) => !seen.has(r.id))];
      });
    }
  }, [query.data, cursor]);

  return (
    <UsersListView
      queryText={queryText}
      onQueryTextChange={setQueryText}
      onSearchSubmit={() => {
        setSubmittedQuery(queryText);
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

/** Connected User Detail screen (`/admin/users/[id]`). */
export function UserDetailScreen({ userId }: { userId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { userId: viewerUserId } = useAdminViewer();

  const [sectionPages, setSectionPages] = useState<UserSummary["sections"]>(EMPTY_SECTIONS);
  const [loadingSection, setLoadingSection] = useState<UserSectionName | null>(null);
  const [sectionError, setSectionError] = useState<{
    section: UserSectionName;
    cursor: string;
    info: ErrorInfo;
  } | null>(null);
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [banError, setBanError] = useState<string | null>(null);

  const detailQuery = useQuery(trpc.admin.users.get.queryOptions({ userId }, { retry: false }));

  useEffect(() => {
    if (detailQuery.data) {
      setSectionPages(detailQuery.data.sections);
    }
  }, [detailQuery.data]);

  const loadMoreSection = (section: UserSectionName, cursor: string) => {
    setSectionError(null);
    setLoadingSection(section);
    void queryClient
      .fetchQuery(trpc.admin.users.section.queryOptions({ userId, section, cursor }))
      .then((page) => {
        setSectionPages((prev) => ({
          ...prev,
          [section]: {
            items: [...prev[section].items, ...page.items],
            nextCursor: page.nextCursor,
          },
        }));
      })
      .catch((err) => {
        setSectionError({ section, cursor, info: extractErrorInfo(err) });
      })
      .finally(() => {
        setLoadingSection(null);
      });
  };

  const adjustMutation = useMutation(
    trpc.admin.users.adjustPoints.mutationOptions({
      onSuccess: (res, vars) => {
        setAdjustError(null);
        showAuditToast({
          title: `Adjusted points by ${vars.delta > 0 ? `+${vars.delta}` : vars.delta}`,
          description: `New balance: ${formatPoints(res.balance)} pts`,
          auditId: res.auditId,
        });
        void queryClient.invalidateQueries({
          queryKey: trpc.admin.users.get.queryKey({ userId }),
        });
      },
      onError: (err) => {
        setAdjustError(extractErrorInfo(err).message);
      },
    }),
  );

  const banMutation = useMutation(
    trpc.admin.users.ban.mutationOptions({
      onSuccess: () => {
        setBanError(null);
        showAuditToast({ title: "Player banned" });
        void queryClient.invalidateQueries({
          queryKey: trpc.admin.users.get.queryKey({ userId }),
        });
      },
      onError: (err) => setBanError(extractErrorInfo(err).message),
    }),
  );

  const unbanMutation = useMutation(
    trpc.admin.users.unban.mutationOptions({
      onSuccess: () => {
        setBanError(null);
        showAuditToast({ title: "Player unbanned" });
        void queryClient.invalidateQueries({
          queryKey: trpc.admin.users.get.queryKey({ userId }),
        });
      },
      onError: (err) => setBanError(extractErrorInfo(err).message),
    }),
  );

  return (
    <UserDetailView
      viewerUserId={viewerUserId}
      summary={detailQuery.data ?? null}
      loading={detailQuery.isLoading}
      error={detailQuery.error ? extractErrorInfo(detailQuery.error) : null}
      onRetry={() => void detailQuery.refetch()}
      sectionPages={sectionPages}
      loadingSection={loadingSection}
      sectionError={sectionError?.info ?? null}
      onRetrySection={
        sectionError ? () => loadMoreSection(sectionError.section, sectionError.cursor) : undefined
      }
      onLoadMoreSection={loadMoreSection}
      adjusting={adjustMutation.isPending}
      adjustError={adjustError}
      onAdjustPoints={async (payload) => {
        try {
          await adjustMutation.mutateAsync({ userId, ...payload });
          return true;
        } catch {
          return false;
        }
      }}
      banning={banMutation.isPending || unbanMutation.isPending}
      banError={banError}
      onBan={(reason) => banMutation.mutate({ userId, reason })}
      onUnban={(reason) => unbanMutation.mutate({ userId, reason })}
    />
  );
}
