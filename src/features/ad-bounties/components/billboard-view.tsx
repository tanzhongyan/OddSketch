"use client";

import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { useBillboard } from "../hooks/use-billboard";
import type { DoodleRequest } from "../types";
import { PinnedWall } from "./pinned-wall";
import { RequestCard } from "./request-card";
import { RequestNotice } from "./request-notice";

function phaseDeadlineMs(request: DoodleRequest): number {
  return Date.parse(request.status === "live" ? request.drawEndsAt : request.voteEndsAt);
}

function BoardSkeleton() {
  return (
    <div role="status" aria-label="Loading Doodle Requests" className="flex flex-col gap-8">
      <div className="grid grid-cols-1 gap-5 min-[700px]:grid-cols-2 min-[1180px]:grid-cols-3">
        <Skeleton className="h-[420px] rounded-2xl" />
        <Skeleton className="h-[420px] rounded-2xl" />
        <Skeleton className="h-[420px] rounded-2xl" />
      </div>
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}

/**
 * The `/board` screen body: open Requests first (soonest closing first) in 1, 2 or 3 columns,
 * followed by the cork-board pinned wall full width.
 */
export function BillboardView({ supportHref = null }: { supportHref?: string | null }) {
  const { data, isLoading, error, refetch } = useBillboard();

  if (isLoading) return <BoardSkeleton />;
  if (error || !data) {
    return (
      <RequestNotice
        title="The board did not load"
        message="Check your connection, then try again."
        onRetry={() => void refetch()}
      />
    );
  }

  const open = data.requests
    .filter((r) => r.status === "live" || r.status === "voting")
    .sort((a, b) => phaseDeadlineMs(a) - phaseDeadlineMs(b));

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="open-requests" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="open-requests" className="m-0 font-heading text-4xl leading-tight">
            Open Requests
          </h2>
          <p className="m-0 max-w-[60ch] text-base text-muted-foreground">
            Pick a Request, draw it in 30 seconds or vote on what others drew. Winners earn points
            and cosmetics, never cash.
          </p>
        </div>

        {open.length === 0 ? (
          <StickerCard variant="dashed" role="status" className="max-w-lg gap-2 py-5">
            <h3 className="m-0 font-heading text-2xl">No Request is open right now</h3>
            <p className="m-0">
              New Requests land often. While you wait, browse the winning drawings pinned below.
            </p>
            <CrayonLink href="#pinned-wall">See the pinned wall</CrayonLink>
          </StickerCard>
        ) : (
          <ul className="m-0 grid list-none grid-cols-1 gap-5 p-0 min-[700px]:grid-cols-2 min-[1180px]:grid-cols-3">
            {open.map((request) => (
              <li key={request.id} className="min-w-0">
                <RequestCard request={request} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <PinnedWall pinned={data.pinned} supportHref={supportHref} />
    </div>
  );
}
