"use client";

import type { AdminAction, AuditRow, OrderIssue } from "@repo/shared/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useTRPC } from "~/trpc/react";
import { showAuditToast } from "../../components/audit-toast";
import { defaultDateRange, extractErrorInfo, utcToday, validateDateRange } from "../../lib/format";
import { type AuditResult, AuditView, buildAuditListInput } from "./audit-view";
import { FlagsView } from "./flags-view";
import { PaymentsView } from "./payments-view";
import { StaffView } from "./staff-view";

/** Connected Owner Staff screen (`/admin/staff`). */
export function StaffScreen() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [lookupQuery, setLookupQuery] = useState("");
  const [submittedLookup, setSubmittedLookup] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const staffQuery = useQuery(trpc.admin.staff.list.queryOptions(undefined, { retry: false }));
  const lookup = useQuery(
    trpc.admin.users.lookup.queryOptions(
      { q: submittedLookup ?? "" },
      { enabled: submittedLookup !== null && submittedLookup.trim().length > 0, retry: false },
    ),
  );

  const grantMutation = useMutation(
    trpc.admin.staff.grant.mutationOptions({
      onSuccess: (row) => {
        setActionError(null);
        showAuditToast({ title: `Granted staff to ${row.userId.slice(0, 8)}` });
        void queryClient.invalidateQueries({ queryKey: trpc.admin.staff.list.queryKey() });
      },
      onError: (err) => setActionError(extractErrorInfo(err).message),
    }),
  );

  const revokeMutation = useMutation(
    trpc.admin.staff.revoke.mutationOptions({
      onSuccess: (_res, vars) => {
        setActionError(null);
        showAuditToast({ title: `Revoked staff for ${vars.userId.slice(0, 8)}` });
        void queryClient.invalidateQueries({ queryKey: trpc.admin.staff.list.queryKey() });
      },
      onError: (err) => setActionError(extractErrorInfo(err).message),
    }),
  );

  const resetMutation = useMutation(
    trpc.admin.staff.resetFactor.mutationOptions({
      onSuccess: (_res, vars) => {
        setActionError(null);
        showAuditToast({ title: `Reset TOTP factor for ${vars.userId.slice(0, 8)}` });
      },
      onError: (err) => setActionError(extractErrorInfo(err).message),
    }),
  );

  return (
    <StaffView
      superAdmins={staffQuery.data?.superAdmins ?? []}
      staff={staffQuery.data?.staff ?? []}
      loading={staffQuery.isLoading}
      error={staffQuery.error ? extractErrorInfo(staffQuery.error) : null}
      onRetry={() => void staffQuery.refetch()}
      lookupQuery={lookupQuery}
      onLookupQueryChange={setLookupQuery}
      onLookupSubmit={() => setSubmittedLookup(lookupQuery.trim())}
      lookupResults={lookup.data?.items ?? []}
      lookupLoading={lookup.isFetching}
      grantingUserId={grantMutation.isPending ? (grantMutation.variables?.userId ?? null) : null}
      revokingUserId={revokeMutation.isPending ? (revokeMutation.variables?.userId ?? null) : null}
      resettingUserId={resetMutation.isPending ? (resetMutation.variables?.userId ?? null) : null}
      actionError={actionError}
      onGrant={(userId) => grantMutation.mutate({ userId })}
      onRevoke={(userId) => revokeMutation.mutate({ userId })}
      onResetFactor={(userId) => resetMutation.mutate({ userId })}
    />
  );
}

/** Connected Owner Audit Log screen (`/admin/audit`). */
export function AuditScreen() {
  const trpc = useTRPC();
  const searchParams = useSearchParams();
  const urlId = searchParams.get("id") ?? "";
  const today = utcToday();
  const [range, setRange] = useState(() => defaultDateRange(today, 30));
  const [actorId, setActorId] = useState("");
  const [action, setAction] = useState<AdminAction | "all">("all");
  const [targetId, setTargetId] = useState("");
  const [result, setResult] = useState<AuditResult | "all">("all");
  const [idFilter, setIdFilter] = useState(urlId);
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [rows, setRows] = useState<AuditRow[]>([]);

  useEffect(() => {
    setIdFilter(urlId);
    setCursor(undefined);
    setRows([]);
  }, [urlId]);

  const valid = validateDateRange(range.from, range.to) === null;
  const input = buildAuditListInput({
    from: range.from,
    to: range.to,
    actorId,
    action,
    targetId,
    result,
    idFilter,
    cursor,
  });

  const query = useQuery(
    trpc.admin.audit.list.queryOptions(input, { enabled: valid, retry: false }),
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

  const resetPaging = () => {
    setCursor(undefined);
    setRows([]);
  };

  return (
    <AuditView
      from={range.from}
      to={range.to}
      today={today}
      onRangeChange={(next) => {
        setRange(next);
        resetPaging();
      }}
      actorId={actorId}
      onActorIdChange={(v) => {
        setActorId(v);
        resetPaging();
      }}
      action={action}
      onActionChange={(v) => {
        setAction(v);
        resetPaging();
      }}
      targetId={targetId}
      onTargetIdChange={(v) => {
        setTargetId(v);
        resetPaging();
      }}
      result={result}
      onResultChange={(v) => {
        setResult(v);
        resetPaging();
      }}
      idFilter={idFilter}
      onIdFilterChange={(v) => {
        setIdFilter(v);
        resetPaging();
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

/** Connected Owner Payments screen (`/admin/payments`). */
export function PaymentsScreen() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [rows, setRows] = useState<OrderIssue[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);

  const query = useQuery(
    trpc.admin.payments.issues.queryOptions(cursor ? { cursor } : undefined, { retry: false }),
  );

  useEffect(() => {
    if (!query.data) return;
    if (!cursor) {
      setRows(query.data.items);
    } else {
      setRows((prev) => {
        const seen = new Set(prev.map((r) => r.orderId));
        return [...prev, ...query.data.items.filter((r) => !seen.has(r.orderId))];
      });
    }
  }, [query.data, cursor]);

  const reconcileMutation = useMutation(
    trpc.admin.payments.reconcile.mutationOptions({
      onSuccess: (res, vars) => {
        setActionError(null);
        showAuditToast({
          title: `Checked order ${vars.orderId.slice(0, 8)}`,
          description: `Status: ${res.before} → ${res.after}`,
        });
        setCursor(undefined);
        void queryClient.invalidateQueries({ queryKey: trpc.admin.payments.issues.queryKey() });
      },
      onError: (err) => setActionError(extractErrorInfo(err).message),
    }),
  );

  return (
    <PaymentsView
      rows={rows}
      loading={query.isLoading && rows.length === 0}
      loadingMore={query.isFetching && cursor !== undefined}
      hasMore={Boolean(query.data?.nextCursor)}
      onLoadMore={() => {
        if (query.data?.nextCursor) setCursor(query.data.nextCursor);
      }}
      error={query.error ? extractErrorInfo(query.error) : null}
      onRetry={() => void query.refetch()}
      reconcilingId={
        reconcileMutation.isPending ? (reconcileMutation.variables?.orderId ?? null) : null
      }
      actionError={actionError}
      onCheckAgain={(orderId) => reconcileMutation.mutate({ orderId })}
    />
  );
}

/** Connected Owner Feature Flags screen (`/admin/flags`). */
export function FlagsScreen() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const query = useQuery(trpc.admin.flags.list.queryOptions(undefined, { retry: false }));
  const [toggleError, setToggleError] = useState<string | null>(null);
  const setMutation = useMutation(
    trpc.admin.flags.set.mutationOptions({
      onSuccess: (row) => {
        setToggleError(null);
        showAuditToast({ title: `${row.name} is ${row.value ? "on" : "off"}` });
        void queryClient.invalidateQueries({ queryKey: trpc.admin.flags.list.queryKey() });
      },
      onError: (err) => setToggleError(extractErrorInfo(err).message),
    }),
  );

  return (
    <FlagsView
      rows={query.data ?? []}
      loading={query.isLoading}
      error={query.error ? extractErrorInfo(query.error) : null}
      onRetry={() => void query.refetch()}
      onToggle={(name, value) => setMutation.mutate({ name, value })}
      savingName={setMutation.isPending ? (setMutation.variables?.name ?? null) : null}
      toggleError={toggleError}
    />
  );
}
