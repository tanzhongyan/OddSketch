"use client";

import type { StaffRow, UserRow } from "@repo/shared/contract";
import { uuidSchema } from "@repo/shared/contract";
import { KeyRound, RefreshCw, Search, Shield, UserMinus, UserPlus } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useId, useState } from "react";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Badge } from "~/shared/components/ui/badge";
import { Button } from "~/shared/components/ui/button";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import { ConfirmDialog } from "../../components/confirm-dialog";
import { DataTable, type DataTableColumn } from "../../components/data-table";
import { type ErrorInfo, formatUtcTimestamp } from "../../lib/format";

export interface StaffViewProps {
  superAdmins: readonly string[];
  staff: readonly StaffRow[];
  loading?: boolean;
  error?: ErrorInfo | null;
  onRetry?: () => void;
  lookupQuery: string;
  onLookupQueryChange: (q: string) => void;
  onLookupSubmit: () => void;
  lookupResults: readonly UserRow[];
  lookupLoading?: boolean;
  grantingUserId?: string | null;
  revokingUserId?: string | null;
  resettingUserId?: string | null;
  actionError?: string | null;
  onGrant: (userId: string) => void;
  onRevoke: (userId: string) => void;
  onResetFactor: (userId: string) => void;
}

/** Super-admin Staff management screen (`/admin/staff`). */
export function StaffView({
  superAdmins,
  staff,
  loading = false,
  error = null,
  onRetry,
  lookupQuery,
  onLookupQueryChange,
  onLookupSubmit,
  lookupResults,
  lookupLoading = false,
  grantingUserId = null,
  revokingUserId = null,
  resettingUserId = null,
  actionError = null,
  onGrant,
  onRevoke,
  onResetFactor,
}: StaffViewProps) {
  const searchId = useId();
  const [revokeTarget, setRevokeTarget] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<string | null>(null);

  const directUuid = uuidSchema.safeParse(lookupQuery.trim()).success ? lookupQuery.trim() : null;

  const handleLookup = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onLookupSubmit();
  };

  const staffColumns: DataTableColumn<StaffRow>[] = [
    {
      key: "userId",
      header: "Staff user",
      cell: (row) => (
        <Link
          href={`/admin/users/${row.userId}`}
          className="font-mono text-xs font-bold text-brand-purple-ink underline underline-offset-2"
        >
          {row.userId}
        </Link>
      ),
    },
    {
      key: "grantedBy",
      header: "Granted by",
      cell: (row) => <span className="font-mono text-xs">{row.grantedBy}</span>,
    },
    {
      key: "grantedAt",
      header: "Granted (UTC)",
      cell: (row) => <span className="font-mono text-xs">{formatUtcTimestamp(row.grantedAt)}</span>,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      cell: (row) => (
        <div className="flex flex-wrap justify-start gap-2 md:justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={resettingUserId === row.userId}
            onClick={() => setResetTarget(row.userId)}
            className="min-h-9 border-2 border-border bg-card font-bold"
          >
            <KeyRound aria-hidden="true" className="size-3.5" />
            <span>Reset factor</span>
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={revokingUserId === row.userId}
            onClick={() => setRevokeTarget(row.userId)}
            className="min-h-9 border-2 border-border font-bold"
          >
            <UserMinus aria-hidden="true" className="size-3.5" />
            <span>Revoke</span>
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="m-0 font-heading text-4xl leading-tight">Staff &amp; access</h1>
        <p className="m-0 text-base text-muted-foreground">
          Super-admins are defined in environment configuration. Grant, revoke, or reset TOTP
          factors for staff below.
        </p>
      </header>

      {actionError ? (
        <p
          role="alert"
          className="m-0 rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-sm font-bold text-destructive"
        >
          {actionError}
        </p>
      ) : null}

      <section aria-labelledby="super-admins-heading" className="flex flex-col gap-3">
        <h2 id="super-admins-heading" className="m-0 font-heading text-3xl">
          Super-admins ({superAdmins.length})
        </h2>
        <StickerCard className="gap-2.5 py-4">
          {superAdmins.length === 0 ? (
            <p className="m-0 text-sm text-muted-foreground">No super-admins configured.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {superAdmins.map((id) => (
                <li
                  key={id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/50 bg-secondary/50 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <Shield aria-hidden="true" className="size-4 text-brand-purple-ink" />
                    <span className="font-mono text-xs font-bold">{id}</span>
                  </div>
                  <Badge variant="secondary" className="border border-border font-bold">
                    Set in env
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </StickerCard>
      </section>

      <section aria-labelledby="grant-staff-heading" className="flex flex-col gap-3">
        <h2 id="grant-staff-heading" className="m-0 font-heading text-3xl">
          Grant staff access
        </h2>
        <StickerCard className="gap-4 py-5">
          <form onSubmit={handleLookup} className="flex flex-wrap items-end gap-3">
            <div className="flex min-w-64 flex-1 flex-col gap-1">
              <Label
                htmlFor={searchId}
                className="text-xs font-bold text-muted-foreground uppercase"
              >
                Find linked player by handle or exact UUID
              </Label>
              <Input
                id={searchId}
                type="search"
                value={lookupQuery}
                placeholder="Handle prefix or UUID..."
                onChange={(e) => onLookupQueryChange(e.target.value)}
                className="h-10 border-2 border-border bg-card"
              />
            </div>
            <Button
              type="submit"
              variant="outline"
              disabled={lookupLoading}
              className="min-h-10 border-2 border-border bg-card px-4 font-bold"
            >
              <Search aria-hidden="true" className="size-4" />
              <span>{lookupLoading ? "Searching..." : "Find player"}</span>
            </Button>
            {directUuid ? (
              <Button
                type="button"
                disabled={grantingUserId === directUuid}
                onClick={() => onGrant(directUuid)}
                className="min-h-10 border-2 border-border px-4 font-bold"
              >
                <UserPlus aria-hidden="true" className="size-4" />
                <span>Grant UUID directly</span>
              </Button>
            ) : null}
          </form>

          {lookupResults.length > 0 ? (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {lookupResults.map((player) => (
                <li
                  key={player.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/50 bg-secondary/40 px-3 py-2"
                >
                  <div className="flex flex-col">
                    <span className="text-sm font-bold">{player.handle}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {player.id} ·{" "}
                      {player.linked ? `Linked (${player.provider ?? "oauth"})` : "Guest"}
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!player.linked || grantingUserId === player.id}
                    onClick={() => onGrant(player.id)}
                    className="min-h-9 border-2 border-border font-bold"
                  >
                    <UserPlus aria-hidden="true" className="size-3.5" />
                    <span>{player.linked ? "Grant staff" : "Guest cannot be staff"}</span>
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </StickerCard>
      </section>

      <section aria-labelledby="staff-allowlist-heading" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="staff-allowlist-heading" className="m-0 font-heading text-3xl">
            Staff allowlist ({staff.length})
          </h2>
          {onRetry ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRetry}
              className="min-h-9 border-2 border-border bg-card font-bold"
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              <span>Refresh</span>
            </Button>
          ) : null}
        </div>
        <DataTable
          caption="Staff allowlist entries"
          columns={staffColumns}
          rows={staff}
          rowKey={(r) => r.userId}
          loading={loading}
          error={error}
          onRetry={onRetry}
          emptyTitle="No staff granted"
          emptyDescription="Search for a linked player above to grant staff console access."
        />
      </section>

      <ConfirmDialog
        open={revokeTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        title="Revoke staff access"
        targetName={revokeTarget ?? ""}
        description="Removes this user from the staff allowlist immediately. Their next console call will receive 404."
        confirmLabel="Revoke staff"
        pending={Boolean(revokingUserId)}
        onConfirm={() => {
          if (!revokeTarget) return;
          const id = revokeTarget;
          setRevokeTarget(null);
          onRevoke(id);
        }}
      />

      <ConfirmDialog
        open={resetTarget !== null}
        onOpenChange={(open) => {
          if (!open) setResetTarget(null);
        }}
        title="Reset staff TOTP factor"
        targetName={resetTarget ?? ""}
        description="Deletes this staff member's verified TOTP factors in Supabase so they must enrol a fresh authenticator."
        confirmLabel="Reset factor"
        pending={Boolean(resettingUserId)}
        onConfirm={() => {
          if (!resetTarget) return;
          const id = resetTarget;
          setResetTarget(null);
          onResetFactor(id);
        }}
      />
    </div>
  );
}
