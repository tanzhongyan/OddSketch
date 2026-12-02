"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { RatingAsk, VOTE_SESSION_SIZE } from "~/features/feedback";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { useDuel } from "../hooks/use-duel";
import { useRequestsPort } from "../hooks/use-requests-port";
import { requestErrorCopy } from "../lib/error-copy";
import { errorCode, isLinkRequired, isRequestNotOpen } from "../lib/requests-port";
import { BillboardGridSkeleton } from "./billboard-grid";
import { LinkPrompt } from "./link-required-notice";
import { RequestNotice } from "./request-notice";
import { VoteDuel } from "./vote-duel";

/** The /board/[campaign]/vote body: fetches pairs, casts votes and reports drawings. */
export function VoteDuelView({ campaignId }: { campaignId: string }) {
  const port = useRequestsPort();
  const [continuedPastSession, setContinuedPastSession] = useState(false);
  const { duel, isLoading, error, voted, capReached, isCasting, pick, skip, next, refetch } =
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
      else toast.error(requestErrorCopy(reportError));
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
  if (capReached) {
    return (
      <RequestNotice
        role="status"
        title="That is all your votes"
        message={requestErrorCopy({ data: { appCode: "vote_cap_reached" } })}
        back={back}
      />
    );
  }
  if (voted >= VOTE_SESSION_SIZE && !continuedPastSession && !duel.done) {
    return (
      <div className="flex max-w-2xl flex-col gap-4">
        <StickerCard role="status" className="gap-3 p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="m-0 font-heading text-3xl">Nice session</h2>
            <p className="m-0 rounded-[10px_4px_10px_4px] border-2 border-border bg-secondary px-3 py-1 font-pixel text-lg font-bold text-foreground">
              {voted} judged
            </p>
          </div>
          <p className="m-0 text-base">
            You judged {voted} duels. Thanks for helping pick the winners.
          </p>
          <div className="flex flex-wrap gap-3">
            <CrayonButton tone="draw" onClick={() => setContinuedPastSession(true)}>
              Keep judging
            </CrayonButton>
            <CrayonLink look="button" tone="secondary" href={back.href} className="w-fit">
              Back to the Request
            </CrayonLink>
          </div>
        </StickerCard>
        <RatingAsk activity="vote" />
      </div>
    );
  }
  if (duel.done) {
    return (
      <div className="flex flex-col gap-4">
        <VoteDuel
          duel={duel}
          voted={voted}
          isCasting={isCasting || report.isPending}
          backHref={back.href}
          onPick={pick}
          onSkip={skip}
          onReport={(adId) => report.mutate(adId)}
        />
        {voted >= 1 ? <RatingAsk activity="vote" /> : null}
      </div>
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
