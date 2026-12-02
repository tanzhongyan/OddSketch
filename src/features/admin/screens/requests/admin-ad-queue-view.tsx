"use client";

import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { AdminAdQueue } from "./admin-ad-queue";
import { useAdminQueue } from "./use-admin-queue";

/** Connected Moderation Queue screen (`/admin/requests/queue`). */
export function AdminAdQueueView() {
  const queue = useAdminQueue();

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 font-heading text-4xl leading-tight">Moderation queue</h1>
          <p className="m-0 text-base text-muted-foreground">
            Pending drawings and drawings auto-hidden by 3+ reports, most reported first.
          </p>
        </div>
        <Link
          href="/admin/requests"
          className="inline-flex min-h-10 items-center rounded-lg border-2 border-border bg-card px-4 text-sm font-bold text-foreground shadow-[2px_3px_0_var(--color-shadow)] hover:bg-secondary"
        >
          Back to requests
        </Link>
      </header>

      {queue.actionError ? (
        <p
          role="alert"
          className="m-0 rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-sm font-bold text-destructive"
        >
          {queue.actionError.message}
        </p>
      ) : null}

      {queue.queryError ? (
        <StickerCard variant="dashed" role="alert" className="gap-3 py-5">
          <p className="m-0 font-bold text-destructive">{queue.queryError.message}</p>
          {queue.queryError.requestId ? (
            <p className="m-0 font-mono text-xs text-muted-foreground">
              Request ID: {queue.queryError.requestId}
            </p>
          ) : null}
          <div>
            <Button
              type="button"
              variant="outline"
              onClick={queue.refetch}
              className="min-h-10 border-2 border-border bg-card font-bold"
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              <span>Try again</span>
            </Button>
          </div>
        </StickerCard>
      ) : queue.isLoading ? (
        <output
          className="grid grid-cols-1 gap-4 lg:grid-cols-2"
          aria-busy="true"
          aria-label="Loading queue"
        >
          <Skeleton className="h-72 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </output>
      ) : (
        <AdminAdQueue
          reports={queue.reports}
          disabled={queue.isPending}
          hasMore={queue.hasMore}
          loadingMore={queue.loadingMore}
          onLoadMore={queue.loadMore}
          onApprove={queue.approve}
          onReject={queue.reject}
          onHide={queue.hide}
          onRestore={queue.restore}
        />
      )}
    </div>
  );
}
