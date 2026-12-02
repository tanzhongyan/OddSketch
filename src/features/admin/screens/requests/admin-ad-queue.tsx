"use client";

import type { QueueItem } from "@repo/shared/contract";
import { useCallback, useEffect, useRef, useState } from "react";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import { ConfirmDialog } from "../../components/confirm-dialog";
import { AdminAdCard } from "./admin-ad-card";
import { rejectConfirmCopy } from "./request-helpers";

export interface AdminAdQueueProps {
  reports: readonly QueueItem[];
  disabled: boolean;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  onApprove(adId: string): void;
  onReject(adId: string): void;
  onHide(adId: string): void;
  onRestore(adId: string): void;
}

/**
 * Moderation queue in server order (most reported first, then oldest first).
 * Supports keyboard shortcuts A/R/H/S with visible legend and moves focus to the next item
 * whenever an entry leaves the queue.
 */
export function AdminAdQueue({
  reports,
  disabled,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  onApprove,
  onReject,
  onHide,
  onRestore,
}: AdminAdQueueProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [pendingHideAd, setPendingHideAd] = useState<QueueItem | null>(null);
  const [pendingRejectAd, setPendingRejectAd] = useState<QueueItem | null>(null);
  const cardRefs = useRef<Map<string, HTMLElement>>(new Map());
  const emptyRef = useRef<HTMLDivElement | null>(null);
  const prevIdsRef = useRef<string[]>(reports.map((r) => r.adId));

  const clampedIndex = reports.length === 0 ? 0 : Math.min(activeIndex, reports.length - 1);
  const activeAd = reports[clampedIndex] ?? null;

  // When an entry leaves the queue, move focus to the next remaining item (or empty notice).
  useEffect(() => {
    const prevIds = prevIdsRef.current;
    const nextIds = reports.map((r) => r.adId);
    const removed = prevIds.some((id) => !nextIds.includes(id));
    prevIdsRef.current = nextIds;

    if (!removed) return;
    if (nextIds.length === 0) {
      emptyRef.current?.focus();
      return;
    }
    const nextIdx = Math.min(activeIndex, nextIds.length - 1);
    setActiveIndex(nextIdx);
    const targetId = nextIds[nextIdx];
    if (targetId) {
      cardRefs.current.get(targetId)?.focus();
    }
  }, [reports, activeIndex]);

  const requestHide = useCallback((item: QueueItem) => {
    setPendingHideAd(item);
  }, []);

  // Drop the reject dialog when the drawing is no longer pending (decided elsewhere, queue refreshed).
  useEffect(() => {
    if (!pendingRejectAd) return;
    const stillPending = reports.some(
      (r) => r.adId === pendingRejectAd.adId && r.state === "pending",
    );
    if (!stillPending) setPendingRejectAd(null);
  }, [reports, pendingRejectAd]);

  const requestReject = useCallback((item: QueueItem) => {
    setPendingRejectAd(item);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (disabled || pendingHideAd || pendingRejectAd || !activeAd) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key === "a" && activeAd.state === "pending") {
        event.preventDefault();
        onApprove(activeAd.adId);
      } else if (key === "r" && activeAd.state === "pending") {
        event.preventDefault();
        requestReject(activeAd);
      } else if (key === "s" && activeAd.state === "hidden") {
        event.preventDefault();
        onRestore(activeAd.adId);
      } else if (key === "h") {
        event.preventDefault();
        requestHide(activeAd);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeAd,
    disabled,
    pendingHideAd,
    pendingRejectAd,
    onApprove,
    onRestore,
    requestHide,
    requestReject,
  ]);

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label="Keyboard shortcuts"
        className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-border bg-secondary px-4 py-2.5 text-sm"
      >
        <span className="font-bold text-foreground">Shortcuts:</span>
        <span className="inline-flex items-center gap-1">
          <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-xs font-bold">
            A
          </kbd>{" "}
          Approve
        </span>
        <span className="inline-flex items-center gap-1">
          <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-xs font-bold">
            R
          </kbd>{" "}
          Reject
        </span>
        <span className="inline-flex items-center gap-1">
          <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-xs font-bold">
            H
          </kbd>{" "}
          Hide
        </span>
        <span className="inline-flex items-center gap-1">
          <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-xs font-bold">
            S
          </kbd>{" "}
          Restore
        </span>
      </section>

      {reports.length === 0 ? (
        <div ref={emptyRef} tabIndex={-1} className="outline-none">
          <StickerCard variant="dashed" role="status" className="max-w-md gap-1 py-6">
            <h2 className="m-0 font-heading text-2xl">Queue is clear</h2>
            <p className="m-0 text-muted-foreground">
              Pending drawings and report-hidden drawings appear here.
            </p>
          </StickerCard>
        </div>
      ) : (
        <>
          <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 lg:grid-cols-2">
            {reports.map((ad, index) => (
              <li key={ad.adId} className="min-w-0">
                <AdminAdCard
                  ref={(node) => {
                    if (node) cardRefs.current.set(ad.adId, node);
                    else cardRefs.current.delete(ad.adId);
                  }}
                  ad={ad}
                  active={index === clampedIndex}
                  disabled={disabled}
                  onFocusCard={() => setActiveIndex(index)}
                  onApprove={() => onApprove(ad.adId)}
                  onReject={() => requestReject(ad)}
                  onRestore={() => onRestore(ad.adId)}
                  onHide={() => requestHide(ad)}
                />
              </li>
            ))}
          </ul>

          {hasMore && onLoadMore ? (
            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                disabled={loadingMore}
                onClick={onLoadMore}
                className="min-h-11 border-2 border-border bg-card px-5 font-bold"
              >
                {loadingMore ? "Loading more..." : "Load more"}
              </Button>
            </div>
          ) : null}
        </>
      )}

      <ConfirmDialog
        open={pendingHideAd !== null}
        onOpenChange={(open) => {
          if (!open) setPendingHideAd(null);
        }}
        title="Hide drawing"
        targetName={pendingHideAd ? `Drawing ${pendingHideAd.adId.slice(0, 8)}` : ""}
        description="Removes this drawing from voting and the billboard. You can restore it later from the queue if needed."
        confirmLabel="Hide drawing"
        pending={disabled}
        onConfirm={() => {
          if (!pendingHideAd) return;
          const id = pendingHideAd.adId;
          setPendingHideAd(null);
          onHide(id);
        }}
      />

      <ConfirmDialog
        open={pendingRejectAd !== null}
        onOpenChange={(open) => {
          if (!open) setPendingRejectAd(null);
        }}
        {...rejectConfirmCopy(pendingRejectAd?.adId ?? "")}
        pending={disabled}
        onConfirm={() => {
          if (!pendingRejectAd) return;
          const id = pendingRejectAd.adId;
          setPendingRejectAd(null);
          onReject(id);
        }}
      />
    </div>
  );
}
