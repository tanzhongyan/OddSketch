"use client";

import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { useBillboard } from "../hooks/use-billboard";
import { BillboardGrid, BillboardGridSkeleton } from "./billboard-grid";
import { RequestNotice } from "./request-notice";

/** The /board screen body: the drawings pinned on the wall. The open Requests sit beside it. */
export function BillboardView() {
  const { data, isLoading, error, refetch } = useBillboard();

  if (isLoading) return <BillboardGridSkeleton />;
  if (error || !data) {
    return (
      <RequestNotice
        title="The board did not load"
        message="Check your connection, then try again."
        onRetry={() => void refetch()}
      />
    );
  }
  return (
    <StickerCard role="region" aria-labelledby="pinned-wall" className="gap-3 py-4">
      <h2 id="pinned-wall" className="m-0 font-heading text-3xl">
        Pinned on the wall
      </h2>
      <p className="m-0 text-sm text-muted-foreground">
        The winning drawings of closed Requests. Hover or focus one to watch it being drawn.
      </p>
      <BillboardGrid ads={data.pinned} />
    </StickerCard>
  );
}
