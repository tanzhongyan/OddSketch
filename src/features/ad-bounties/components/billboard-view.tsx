"use client";

import { useBillboard } from "../hooks/use-billboard";
import { BillboardGrid, BillboardGridSkeleton } from "./billboard-grid";
import { CampaignStrip } from "./campaign-strip";
import { RequestNotice } from "./request-notice";

/** The /board screen body: open Requests on top, pinned drawings below. */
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
    <div className="flex flex-col gap-6">
      <section aria-labelledby="open-requests" className="flex flex-col gap-2">
        <h2 id="open-requests" className="m-0 font-heading text-2xl">
          Open Requests
        </h2>
        <CampaignStrip campaigns={data.campaigns} />
      </section>
      <section aria-labelledby="pinned-wall" className="flex flex-col gap-2">
        <h2 id="pinned-wall" className="m-0 font-heading text-2xl">
          Pinned on the wall
        </h2>
        <BillboardGrid ads={data.ads} />
      </section>
    </div>
  );
}
