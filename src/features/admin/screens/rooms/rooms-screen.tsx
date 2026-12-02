"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTRPC } from "~/trpc/react";
import { showAuditToast } from "../../components/audit-toast";
import { extractErrorInfo } from "../../lib/format";
import { RoomsView } from "./rooms-view";

const POLL_MS = 10_000;

/** Connected Live Rooms screen with 10s polling, code lookup, close, and kick. */
export function RoomsScreen() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [lookupCode, setLookupCode] = useState("");
  const [inspectedCode, setInspectedCode] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const listQuery = useQuery(
    trpc.admin.rooms.list.queryOptions(undefined, {
      refetchInterval: POLL_MS,
      retry: false,
    }),
  );

  const roomQuery = useQuery(
    trpc.admin.rooms.get.queryOptions(
      { code: inspectedCode ?? "AAAA" },
      { enabled: inspectedCode !== null, retry: false },
    ),
  );

  const closeMutation = useMutation(
    trpc.admin.rooms.close.mutationOptions({
      onSuccess: (_res, vars) => {
        setActionError(null);
        showAuditToast({ title: `Closed room ${vars.code}` });
        void queryClient.invalidateQueries({ queryKey: trpc.admin.rooms.list.queryKey() });
        void roomQuery.refetch();
      },
      onError: (err) => {
        setActionError(extractErrorInfo(err).message);
        void listQuery.refetch();
        if (inspectedCode) void roomQuery.refetch();
      },
    }),
  );

  const kickMutation = useMutation(
    trpc.admin.rooms.kick.mutationOptions({
      onSuccess: (_res, vars) => {
        setActionError(null);
        showAuditToast({ title: `Kicked player from ${vars.code}` });
        void listQuery.refetch();
        void roomQuery.refetch();
      },
      onError: (err) => {
        setActionError(extractErrorInfo(err).message);
        if (inspectedCode) void roomQuery.refetch();
      },
    }),
  );

  return (
    <RoomsView
      rooms={listQuery.data ?? []}
      listLoading={listQuery.isLoading}
      listRefreshing={listQuery.isFetching}
      listError={listQuery.error ? extractErrorInfo(listQuery.error) : null}
      onRefresh={() => {
        void listQuery.refetch();
        if (inspectedCode) void roomQuery.refetch();
      }}
      lookupCode={lookupCode}
      onLookupCodeChange={setLookupCode}
      onLookupSubmit={(code) => {
        setActionError(null);
        setLookupCode(code);
        setInspectedCode(code);
      }}
      inspectedCode={inspectedCode}
      inspectedRoom={roomQuery.data ?? null}
      inspectorLoading={roomQuery.isLoading}
      inspectorError={roomQuery.error ? extractErrorInfo(roomQuery.error) : null}
      actionError={actionError}
      closingRoom={closeMutation.isPending}
      kickingPlayerId={kickMutation.isPending ? (kickMutation.variables?.userId ?? null) : null}
      onCloseRoom={(code, reason) => closeMutation.mutate({ code, reason })}
      onKickPlayer={(code, userId, reason) => kickMutation.mutate({ code, userId, reason })}
    />
  );
}
