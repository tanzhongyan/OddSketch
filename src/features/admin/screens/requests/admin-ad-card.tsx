"use client";

import type { QueueItem } from "@repo/shared/contract";
import Link from "next/link";
import { forwardRef } from "react";
import { StaticCanvas } from "~/features/canvas-engine";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Badge } from "~/shared/components/ui/badge";
import { Button } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";
import { formatUtcTimestamp } from "../../lib/format";

const stateLabel: Record<QueueItem["state"], string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  hidden: "Hidden",
};

export interface AdminAdCardProps {
  ad: QueueItem;
  active?: boolean;
  disabled: boolean;
  onFocusCard?: () => void;
  onApprove(): void;
  onReject(): void;
  onHide(): void;
  onRestore(): void;
}

/**
 * One drawing in the moderation queue at billboard size.
 * Pending items offer Approve / Reject; hidden items offer Restore; any item offers Hide.
 */
export const AdminAdCard = forwardRef<HTMLElement, AdminAdCardProps>(function AdminAdCard(
  { ad, active = false, disabled, onFocusCard, onApprove, onReject, onHide, onRestore },
  ref,
) {
  const pending = ad.state === "pending";
  const hidden = ad.state === "hidden";

  return (
    <article
      ref={ref}
      tabIndex={-1}
      aria-label={`Drawing ${ad.adId.slice(0, 8)}, ${stateLabel[ad.state]}, ${ad.reports} reports`}
      onFocus={onFocusCard}
      onPointerDown={onFocusCard}
      className="outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ring focus-visible:outline-dashed"
    >
      <StickerCard
        className={cn(
          "gap-3 py-4",
          active && "ring-3 ring-brand-purple ring-offset-2 ring-offset-background",
        )}
      >
        <div className="overflow-hidden rounded-lg border-2 border-border bg-card">
          <StaticCanvas strokes={ad.strokes} fill />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={pending ? "default" : hidden ? "destructive" : "secondary"}
              className="border border-border font-bold"
            >
              {stateLabel[ad.state]}
            </Badge>
            <span className="text-sm font-bold">
              {ad.reports === 1 ? "1 report" : `${ad.reports} reports`}
            </span>
          </div>
          <Link
            href={`/admin/requests/${ad.campaignId}`}
            className="text-xs font-bold text-brand-purple-ink underline underline-offset-2"
          >
            Request {ad.campaignId.slice(0, 8)}
          </Link>
        </div>

        <p className="m-0 text-xs text-muted-foreground">
          {ad.latestReportAt
            ? `Latest report: ${formatUtcTimestamp(ad.latestReportAt)}`
            : "Awaiting initial moderation"}
        </p>

        <div className="flex flex-wrap gap-2">
          {pending ? (
            <>
              <Button
                type="button"
                onClick={onApprove}
                disabled={disabled}
                className="min-h-11 border-2 border-border px-4 text-sm font-bold"
              >
                Approve (A)
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={onReject}
                disabled={disabled}
                className="min-h-11 border-2 border-border bg-card px-4 text-sm font-bold"
              >
                Reject (R)
              </Button>
            </>
          ) : null}
          {hidden ? (
            <Button
              type="button"
              variant="secondary"
              onClick={onRestore}
              disabled={disabled}
              className="min-h-11 border-2 border-border px-4 text-sm font-bold"
            >
              Restore (S)
            </Button>
          ) : null}
          <Button
            type="button"
            variant="destructive"
            onClick={onHide}
            disabled={disabled}
            className="min-h-11 border-2 border-border px-4 text-sm font-bold"
          >
            Hide (H)
          </Button>
        </div>
      </StickerCard>
    </article>
  );
});
