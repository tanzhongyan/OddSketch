"use client";

import { useBillboard } from "../hooks/use-billboard";
import { errorCode } from "../lib/requests-port";
import { BillboardGridSkeleton } from "./billboard-grid";
import { RequestDetail } from "./request-detail";
import { RequestNotice } from "./request-notice";

/** The /board/[campaign] body. An unknown Request reads "This grave is empty". */
export function CampaignView({ campaignId }: { campaignId: string }) {
  const { data, isLoading, error, refetch } = useBillboard(campaignId);

  if (isLoading) return <BillboardGridSkeleton />;
  if (errorCode(error) === "NOT_FOUND") {
    return (
      <RequestNotice
        title="This grave is empty"
        message="That Request does not exist or is not open yet."
        back={{ href: "/board", label: "Back to the board" }}
      />
    );
  }
  const request = data?.requests.find((c) => c.id === campaignId);
  if (error || !data || !request) {
    return (
      <RequestNotice
        title="This Request did not load"
        message="Check your connection, then try again."
        onRetry={() => void refetch()}
        back={{ href: "/board", label: "Back to the board" }}
      />
    );
  }
  return <RequestDetail request={request} pinned={data.pinned} />;
}
