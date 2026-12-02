"use client";

import type { UserSectionName, UserSummary } from "@repo/shared/contract";
import { Ban, Coins, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useId, useState } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Badge } from "~/shared/components/ui/badge";
import { Button } from "~/shared/components/ui/button";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/shared/components/ui/tabs";
import { ConfirmDialog } from "../../components/confirm-dialog";
import { DataTable, type DataTableColumn } from "../../components/data-table";
import { isValidReason, ReasonField } from "../../components/reason-field";
import { type ErrorInfo, formatMoney, formatPoints, formatUtcTimestamp } from "../../lib/format";
import {
  adjustPointsConfirmCopy,
  newIdempotencyKey,
  userActionRestriction,
  validatePointsDelta,
} from "./users-helpers";

export interface UserDetailViewProps {
  viewerUserId: string;
  summary: UserSummary | null;
  loading?: boolean;
  error?: ErrorInfo | null;
  onRetry?: () => void;
  sectionPages: UserSummary["sections"];
  loadingSection?: UserSectionName | null;
  sectionError?: ErrorInfo | null;
  onRetrySection?: () => void;
  onLoadMoreSection: (section: UserSectionName, cursor: string) => void;
  adjusting?: boolean;
  adjustError?: string | null;
  onAdjustPoints: (payload: {
    delta: number;
    reason: string;
    idempotencyKey: string;
  }) => Promise<boolean>;
  banning?: boolean;
  banError?: string | null;
  onBan: (reason: string) => void;
  onUnban: (reason: string) => void;
}

const SECTION_LABELS: Record<UserSectionName, string> = {
  ledger: "Points ledger",
  daily: "Daily runs",
  matches: "Room matches",
  entries: "Request entries",
  inventory: "Inventory",
  orders: "Orders",
  feedback: "Feedback",
  bans: "Bans",
};

/** Presentational Player Detail screen with points adjust (single idempotency key), ban/unban, and 8 paged sections. */
export function UserDetailView({
  viewerUserId,
  summary,
  loading = false,
  error = null,
  onRetry,
  sectionPages,
  loadingSection = null,
  sectionError = null,
  onRetrySection,
  onLoadMoreSection,
  adjusting = false,
  adjustError = null,
  onAdjustPoints,
  banning = false,
  banError = null,
  onBan,
  onUnban,
}: UserDetailViewProps) {
  const deltaId = useId();
  const [deltaRaw, setDeltaRaw] = useState("");
  const [adjustReason, setAdjustReason] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() => newIdempotencyKey());
  const [localAdjustError, setLocalAdjustError] = useState<string | null>(null);
  const [banDialogOpen, setBanDialogOpen] = useState(false);
  const [pendingAdjust, setPendingAdjust] = useState<{ delta: number; reason: string } | null>(
    null,
  );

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

  if (loading || !summary) {
    return (
      <output className="flex flex-col gap-4" aria-busy="true" aria-label="Loading player">
        <Skeleton className="h-12 w-72 rounded-lg" />
        <Skeleton className="h-44 rounded-xl" />
      </output>
    );
  }

  const { user, balance, voteCount, role } = summary;
  const restriction = userActionRestriction(user.id, role, viewerUserId);
  const actionsDisabled = restriction !== null;

  const handleAdjustSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (actionsDisabled) return;
    const parsed = validatePointsDelta(deltaRaw);
    if (!parsed.ok) {
      setLocalAdjustError(parsed.error);
      return;
    }
    if (!isValidReason(adjustReason)) {
      setLocalAdjustError("Enter a reason between 10 and 200 characters.");
      return;
    }
    setLocalAdjustError(null);
    setPendingAdjust({ delta: parsed.delta, reason: adjustReason.trim() });
  };

  const confirmAdjust = () => {
    if (!pendingAdjust) return;
    const { delta, reason } = pendingAdjust;
    setPendingAdjust(null);
    void onAdjustPoints({ delta, reason, idempotencyKey }).then((succeeded) => {
      if (succeeded) {
        setDeltaRaw("");
        setAdjustReason("");
        setIdempotencyKey(newIdempotencyKey());
      }
    });
  };

  const ledgerCols: DataTableColumn<UserSummary["sections"]["ledger"]["items"][number]>[] = [
    {
      key: "delta",
      header: "Delta",
      cell: (r) => (
        <span
          className={
            r.delta >= 0
              ? "font-mono font-bold text-success"
              : "font-mono font-bold text-destructive"
          }
        >
          {r.delta >= 0 ? `+${formatPoints(r.delta)}` : formatPoints(r.delta)}
        </span>
      ),
    },
    {
      key: "reason",
      header: "Reason",
      cell: (r) => <span className="font-mono text-xs">{r.reason}</span>,
    },
    {
      key: "refKey",
      header: "Reference",
      cell: (r) => <span className="font-mono text-xs">{r.refKey ?? "—"}</span>,
    },
    {
      key: "at",
      header: "Date (UTC)",
      cell: (r) => <span className="font-mono text-xs">{formatUtcTimestamp(r.createdAt)}</span>,
    },
  ];

  const dailyCols: DataTableColumn<UserSummary["sections"]["daily"]["items"][number]>[] = [
    {
      key: "date",
      header: "Date",
      cell: (r) => <span className="font-mono font-bold">{r.date}</span>,
    },
    {
      key: "rounds",
      header: "Rounds",
      align: "right",
      cell: (r) => <span className="font-mono">{r.roundsPlayed}</span>,
    },
    {
      key: "metres",
      header: "Metres",
      align: "right",
      cell: (r) => <span className="font-mono font-bold">{r.totalMetres}m</span>,
    },
  ];

  const matchCols: DataTableColumn<UserSummary["sections"]["matches"]["items"][number]>[] = [
    {
      key: "code",
      header: "Room",
      cell: (r) => <span className="font-mono font-bold">{r.roomCode}</span>,
    },
    {
      key: "place",
      header: "Place",
      align: "right",
      cell: (r) => (
        <span className="font-mono">
          #{r.placement} {r.won ? "(Won)" : ""}
        </span>
      ),
    },
    {
      key: "points",
      header: "Points",
      align: "right",
      cell: (r) => <span className="font-mono font-bold">{formatPoints(r.points)}</span>,
    },
    {
      key: "ended",
      header: "Ended (UTC)",
      cell: (r) => <span className="font-mono text-xs">{formatUtcTimestamp(r.endedAt)}</span>,
    },
  ];

  const entryCols: DataTableColumn<UserSummary["sections"]["entries"]["items"][number]>[] = [
    {
      key: "campaign",
      header: "Request",
      cell: (r) => (
        <Link
          href={`/admin/requests/${r.campaignId}`}
          className="font-mono text-xs font-bold text-brand-purple-ink underline"
        >
          {r.campaignId.slice(0, 8)}
        </Link>
      ),
    },
    {
      key: "state",
      header: "State",
      cell: (r) => (
        <Badge variant="secondary" className="border border-border font-bold">
          {r.state}
        </Badge>
      ),
    },
    {
      key: "place",
      header: "Pinned / Place",
      cell: (r) => <span>{r.pinned ? `Pinned${r.place ? ` (#${r.place})` : ""}` : "—"}</span>,
    },
    {
      key: "at",
      header: "Submitted (UTC)",
      cell: (r) => <span className="font-mono text-xs">{formatUtcTimestamp(r.createdAt)}</span>,
    },
  ];

  const inventoryCols: DataTableColumn<UserSummary["sections"]["inventory"]["items"][number]>[] = [
    {
      key: "cosmetic",
      header: "Cosmetic",
      cell: (r) => <span className="font-mono font-bold">{r.cosmeticId}</span>,
    },
    {
      key: "source",
      header: "Source",
      cell: (r) => <span className="capitalize">{r.source}</span>,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => (
        <span className="text-xs font-bold">
          {r.revokedAt ? "Revoked" : r.suspendedAt ? "Suspended" : "Active"}
        </span>
      ),
    },
    {
      key: "at",
      header: "Acquired (UTC)",
      cell: (r) => <span className="font-mono text-xs">{formatUtcTimestamp(r.createdAt)}</span>,
    },
  ];

  const orderCols: DataTableColumn<UserSummary["sections"]["orders"]["items"][number]>[] = [
    {
      key: "order",
      header: "Order",
      cell: (r) => <span className="font-mono text-xs font-bold">{r.orderId.slice(0, 8)}</span>,
    },
    {
      key: "tier",
      header: "Tier",
      cell: (r) => (
        <Badge variant="outline" className="border-border font-mono">
          {r.tier}
        </Badge>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => (
        <Badge variant="secondary" className="border border-border font-bold">
          {r.status}
        </Badge>
      ),
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      cell: (r) => (
        <span className="font-mono font-bold">{formatMoney(r.amountMinor, r.currency)}</span>
      ),
    },
    {
      key: "at",
      header: "Date (UTC)",
      cell: (r) => <span className="font-mono text-xs">{formatUtcTimestamp(r.createdAt)}</span>,
    },
  ];

  const feedbackCols: DataTableColumn<UserSummary["sections"]["feedback"]["items"][number]>[] = [
    {
      key: "kind",
      header: "Kind",
      cell: (r) => (
        <Badge variant="secondary" className="border border-border font-bold">
          {r.kind}
        </Badge>
      ),
    },
    { key: "body", header: "Message", cell: (r) => <span className="text-sm">{r.body}</span> },
    {
      key: "page",
      header: "Page",
      cell: (r) => <span className="font-mono text-xs">{r.page}</span>,
    },
    {
      key: "at",
      header: "Sent (UTC)",
      cell: (r) => <span className="font-mono text-xs">{formatUtcTimestamp(r.createdAt)}</span>,
    },
  ];

  const banCols: DataTableColumn<UserSummary["sections"]["bans"]["items"][number]>[] = [
    {
      key: "reason",
      header: "Ban reason",
      cell: (r) => <span className="font-bold">{r.reason}</span>,
    },
    {
      key: "bannedAt",
      header: "Banned (UTC)",
      cell: (r) => <span className="font-mono text-xs">{formatUtcTimestamp(r.bannedAt)}</span>,
    },
    {
      key: "lifted",
      header: "Lifted",
      cell: (r) =>
        r.liftedAt ? (
          <span className="text-xs">
            {formatUtcTimestamp(r.liftedAt)} ({r.liftReason ?? "No note"})
          </span>
        ) : (
          <Badge variant="destructive" className="border border-border font-bold">
            Active
          </Badge>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <Link
            href="/admin/users"
            className="w-fit text-sm font-bold text-brand-purple-ink underline underline-offset-2"
          >
            ← Users
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="m-0 font-heading text-4xl leading-tight">{user.handle}</h1>
            <Badge
              variant={user.linked ? "default" : "secondary"}
              className="border border-border font-bold"
            >
              {user.linked ? `Linked (${user.provider ?? "oauth"})` : "Guest"}
            </Badge>
            {role ? (
              <Badge variant="outline" className="border-border font-bold">
                {role === "super_admin" ? "Super admin" : "Staff"}
              </Badge>
            ) : null}
            {user.banned ? (
              <Badge variant="destructive" className="border border-border font-bold">
                Banned
              </Badge>
            ) : null}
          </div>
          <p className="m-0 font-mono text-xs text-muted-foreground">
            {user.id} · Created {formatUtcTimestamp(user.createdAt)}
          </p>
        </div>

        <Button
          type="button"
          variant={user.banned ? "outline" : "destructive"}
          disabled={actionsDisabled || banning}
          onClick={() => setBanDialogOpen(true)}
          className="min-h-11 border-2 border-border px-4 font-bold"
        >
          {user.banned ? (
            <>
              <ShieldCheck aria-hidden="true" className="size-4" />
              <span>Unban player</span>
            </>
          ) : (
            <>
              <Ban aria-hidden="true" className="size-4" />
              <span>Ban player</span>
            </>
          )}
        </Button>
      </header>

      {restriction ? (
        <p
          role="status"
          className="m-0 flex items-center gap-2 rounded-lg border-2 border-dashed border-border bg-secondary px-4 py-3 text-sm font-bold text-foreground"
        >
          <ShieldAlert aria-hidden="true" className="size-4 shrink-0 text-pumpkin-ink" />
          <span>{restriction}</span>
        </p>
      ) : null}

      {banError ? (
        <p
          role="alert"
          className="m-0 rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-sm font-bold text-destructive"
        >
          {banError}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_1fr]">
        <div className="flex flex-col gap-4">
          <StickerCard className="gap-3 py-5">
            <div>
              <p className="m-0 text-xs font-bold text-muted-foreground uppercase">
                Points balance
              </p>
              <p className="m-0 font-pixel text-4xl font-bold">{formatPoints(balance)} pts</p>
            </div>
            <div className="border-t border-border/30 pt-3">
              <p className="m-0 text-xs font-bold text-muted-foreground uppercase">
                Request votes cast
              </p>
              <p className="m-0 font-mono text-xl font-bold">{formatPoints(voteCount)}</p>
            </div>
          </StickerCard>

          <StickerCard className="gap-4 py-5">
            <div className="flex items-center gap-2">
              <Coins aria-hidden="true" className="size-5 text-brand-purple-ink" />
              <h2 className="m-0 font-heading text-2xl">Adjust points</h2>
            </div>

            <form onSubmit={handleAdjustSubmit} className="flex flex-col gap-3" noValidate>
              <div className="flex flex-col gap-1">
                <Label htmlFor={deltaId} className="text-xs font-bold uppercase">
                  Amount (±5,000, non-zero)
                </Label>
                <Input
                  id={deltaId}
                  type="number"
                  value={deltaRaw}
                  disabled={actionsDisabled || adjusting}
                  placeholder="e.g. 50 or -100"
                  onChange={(e) => {
                    setDeltaRaw(e.target.value);
                    setLocalAdjustError(null);
                  }}
                  className="h-10 border-2 border-border bg-card font-mono font-bold"
                />
              </div>

              <ReasonField
                value={adjustReason}
                onChange={(val) => {
                  setAdjustReason(val);
                  setLocalAdjustError(null);
                }}
                disabled={actionsDisabled || adjusting}
              />

              <p className="m-0 font-mono text-[11px] text-muted-foreground">
                Idempotency key: {idempotencyKey.slice(0, 8)}
              </p>

              {localAdjustError || adjustError ? (
                <p role="alert" className="m-0 text-xs font-bold text-destructive">
                  {localAdjustError ?? adjustError}
                </p>
              ) : null}

              <CrayonButton
                type="submit"
                disabled={
                  actionsDisabled || adjusting || !deltaRaw.trim() || !isValidReason(adjustReason)
                }
                className="w-full"
              >
                {adjusting ? "Applying..." : "Apply adjustment"}
              </CrayonButton>
            </form>
          </StickerCard>
        </div>

        <section aria-label="Player history sections" className="min-w-0">
          {sectionError ? (
            <StickerCard variant="dashed" role="alert" className="mb-4 gap-2 py-4">
              <p className="m-0 text-sm font-bold text-destructive">{sectionError.message}</p>
              {sectionError.requestId ? (
                <p className="m-0 font-mono text-xs text-muted-foreground">
                  Request ID: {sectionError.requestId}
                </p>
              ) : null}
              {onRetrySection ? (
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onRetrySection}
                    className="min-h-9 border-2 border-border bg-card font-bold"
                  >
                    <RefreshCw aria-hidden="true" className="size-3.5" />
                    <span>Retry loading section</span>
                  </Button>
                </div>
              ) : null}
            </StickerCard>
          ) : null}
          <Tabs defaultValue="ledger" className="flex flex-col gap-4">
            <TabsList className="flex h-auto! w-full flex-wrap justify-start gap-1.5 rounded-xl border-2 border-border bg-secondary p-1.5">
              {(Object.keys(SECTION_LABELS) as UserSectionName[]).map((key) => (
                <TabsTrigger
                  key={key}
                  value={key}
                  className="h-auto flex-none rounded-lg px-3 py-2 text-xs font-bold text-foreground data-active:border-border data-active:bg-card data-active:text-foreground"
                >
                  {SECTION_LABELS[key]} ({sectionPages[key].items.length})
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value="ledger">
              <DataTable
                columns={ledgerCols}
                rows={sectionPages.ledger.items}
                rowKey={(r) => String(r.id)}
                emptyTitle="No points history"
                emptyDescription="Ledger entries appear here as the player earns or spends points."
                hasMore={Boolean(sectionPages.ledger.nextCursor)}
                loadingMore={loadingSection === "ledger"}
                onLoadMore={() => {
                  if (sectionPages.ledger.nextCursor) {
                    onLoadMoreSection("ledger", sectionPages.ledger.nextCursor);
                  }
                }}
              />
            </TabsContent>

            <TabsContent value="daily">
              <DataTable
                columns={dailyCols}
                rows={sectionPages.daily.items}
                rowKey={(r) => r.date}
                emptyTitle="No Daily runs"
                emptyDescription="Stored Daily Dig dates appear here."
                hasMore={Boolean(sectionPages.daily.nextCursor)}
                loadingMore={loadingSection === "daily"}
                onLoadMore={() => {
                  if (sectionPages.daily.nextCursor) {
                    onLoadMoreSection("daily", sectionPages.daily.nextCursor);
                  }
                }}
              />
            </TabsContent>

            <TabsContent value="matches">
              <DataTable
                columns={matchCols}
                rows={sectionPages.matches.items}
                rowKey={(r) => r.matchId}
                emptyTitle="No room matches"
                emptyDescription="Finished Ghost Room match results appear here."
                hasMore={Boolean(sectionPages.matches.nextCursor)}
                loadingMore={loadingSection === "matches"}
                onLoadMore={() => {
                  if (sectionPages.matches.nextCursor) {
                    onLoadMoreSection("matches", sectionPages.matches.nextCursor);
                  }
                }}
              />
            </TabsContent>

            <TabsContent value="entries">
              <DataTable
                columns={entryCols}
                rows={sectionPages.entries.items}
                rowKey={(r) => r.adId}
                emptyTitle="No Request entries"
                emptyDescription="Doodle Request submissions appear here."
                hasMore={Boolean(sectionPages.entries.nextCursor)}
                loadingMore={loadingSection === "entries"}
                onLoadMore={() => {
                  if (sectionPages.entries.nextCursor) {
                    onLoadMoreSection("entries", sectionPages.entries.nextCursor);
                  }
                }}
              />
            </TabsContent>

            <TabsContent value="inventory">
              <DataTable
                columns={inventoryCols}
                rows={sectionPages.inventory.items}
                rowKey={(r) => `${r.cosmeticId}-${r.createdAt}`}
                emptyTitle="No cosmetics owned"
                emptyDescription="Owned cosmetics appear here."
                hasMore={Boolean(sectionPages.inventory.nextCursor)}
                loadingMore={loadingSection === "inventory"}
                onLoadMore={() => {
                  if (sectionPages.inventory.nextCursor) {
                    onLoadMoreSection("inventory", sectionPages.inventory.nextCursor);
                  }
                }}
              />
            </TabsContent>

            <TabsContent value="orders">
              <DataTable
                columns={orderCols}
                rows={sectionPages.orders.items}
                rowKey={(r) => r.orderId}
                emptyTitle="No sponsor orders"
                emptyDescription="Sponsor purchases appear here."
                hasMore={Boolean(sectionPages.orders.nextCursor)}
                loadingMore={loadingSection === "orders"}
                onLoadMore={() => {
                  if (sectionPages.orders.nextCursor) {
                    onLoadMoreSection("orders", sectionPages.orders.nextCursor);
                  }
                }}
              />
            </TabsContent>

            <TabsContent value="feedback">
              <DataTable
                columns={feedbackCols}
                rows={sectionPages.feedback.items}
                rowKey={(r) => String(r.id)}
                emptyTitle="No feedback sent"
                emptyDescription="Feedback submitted by this player appears here."
                hasMore={Boolean(sectionPages.feedback.nextCursor)}
                loadingMore={loadingSection === "feedback"}
                onLoadMore={() => {
                  if (sectionPages.feedback.nextCursor) {
                    onLoadMoreSection("feedback", sectionPages.feedback.nextCursor);
                  }
                }}
              />
            </TabsContent>

            <TabsContent value="bans">
              <DataTable
                columns={banCols}
                rows={sectionPages.bans.items}
                rowKey={(r) => String(r.id)}
                emptyTitle="No ban history"
                emptyDescription="Any past or active bans on this account appear here."
                hasMore={Boolean(sectionPages.bans.nextCursor)}
                loadingMore={loadingSection === "bans"}
                onLoadMore={() => {
                  if (sectionPages.bans.nextCursor) {
                    onLoadMoreSection("bans", sectionPages.bans.nextCursor);
                  }
                }}
              />
            </TabsContent>
          </Tabs>
        </section>
      </div>

      <ConfirmDialog
        open={pendingAdjust !== null}
        onOpenChange={(open) => {
          if (!open) setPendingAdjust(null);
        }}
        {...adjustPointsConfirmCopy(user.handle, pendingAdjust?.delta ?? 0)}
        pending={adjusting}
        onConfirm={confirmAdjust}
      />

      <ConfirmDialog
        open={banDialogOpen}
        onOpenChange={setBanDialogOpen}
        title={user.banned ? "Unban player" : "Ban player"}
        targetName={`${user.handle} (${user.id})`}
        description={
          user.banned
            ? "Ends the ban in the app and lifts the Supabase auth block."
            : "Blocks every player mutation immediately and bans sign-in through Supabase."
        }
        confirmLabel={user.banned ? "Unban player" : "Ban player"}
        destructive={!user.banned}
        requireReason
        pending={banning}
        onConfirm={(reason) => {
          if (user.banned) onUnban(reason);
          else onBan(reason);
          setBanDialogOpen(false);
        }}
      />
    </div>
  );
}
