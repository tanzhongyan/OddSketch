"use client";

import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { useDuel } from "../hooks/use-duel";
import { useRequestsPort } from "../hooks/use-requests-port";
import { errorCode, isLinkRequired, isRequestNotOpen } from "../lib/requests-port";
import { BillboardGridSkeleton } from "./billboard-grid";
import { LinkPrompt } from "./link-required-notice";
import { RequestNotice } from "./request-notice";
import { VoteDuel } from "./vote-duel";

/** The /board/[campaign]/vote body: fetches pairs, casts votes and reports drawings. */
export function VoteDuelView({ campaignId }: { campaignId: string }) {
  const port = useRequestsPort();
  const { duel, isLoading, error, voted, isCasting, pick, skip, next, refetch } =
    useDuel(campaignId);
  const report = useMutation<{ ok: true }, Error, string>({
    mutationFn: (adId) => port.report({ adId }),
    onSuccess: () => {
      toast.success("Thanks, we will take a look.");
      next();
    },
    onError: (reportError) => {
      // A drawing that is already gone counts as handled.
      if (errorCode(reportError) === "NOT_FOUND") next();
      else toast.error(reportError.message);
    },
  });

  const back = { href: `/board/${campaignId}`, label: "Back to the Request" };
  if (isLoading) return <BillboardGridSkeleton />;
  if (isLinkRequired(error)) return <LinkPrompt note="Voting needs a linked account." />;
  if (errorCode(error) === "NOT_FOUND") {
    return (
      <RequestNotice
        title="This grave is empty"
        message="That Request does not exist or is not open yet."
        back={{ href: "/board", label: "Back to the board" }}
      />
    );
  }
  if ((isRequestNotOpen(error) || errorCode(error) === "FORBIDDEN") && error) {
    return (
      <RequestNotice
        role="status"
        title="Voting is not open yet"
        message="Voting opens once drawing closes, or this Request has already been pinned."
        back={back}
      />
    );
  }
  if (error || !duel) {
    return (
      <RequestNotice
        title="The pair did not load"
        message="Check your connection, then try again."
        onRetry={refetch}
        back={back}
      />
    );
  }
  return (
    <VoteDuel
      duel={duel}
      voted={voted}
      isCasting={isCasting || report.isPending}
      backHref={back.href}
      onPick={pick}
      onSkip={skip}
      onReport={(adId) => report.mutate(adId)}
    />
  );
}
