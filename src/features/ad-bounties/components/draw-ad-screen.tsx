"use client";

import { useCallback, useEffect, useState } from "react";
import { useDrawingCanvas } from "~/features/canvas-engine";
import { useBillboard } from "../hooks/use-billboard";
import { useSubmitAd } from "../hooks/use-submit-ad";
import { errorCode, isLinkRequired } from "../lib/requests-port";
import { AD_ROUND_MS } from "../schemas/ad-bounties";
import { BillboardGridSkeleton } from "./billboard-grid";
import { DrawAdForm } from "./draw-ad-form";
import { RequestNotice } from "./request-notice";

/** Counts down from a start moment, ticking every 250 ms; `null` start means not started. */
function useRoundClock(startedAt: number | null, totalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startedAt === null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [startedAt]);
  return startedAt === null ? totalMs : Math.max(0, totalMs - (now - startedAt));
}

function describeError(error: unknown): string | null {
  if (!error) return null;
  if (errorCode(error) === "TOO_MANY_REQUESTS") return "Slow down a little, then try again.";
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}

/** The /board/[campaign]/draw body: starts a 30 s clock, stops ink at 0 and sends the drawing. */
export function DrawAdScreen({ campaignId }: { campaignId: string }) {
  const { data, isLoading, error: loadError, refetch } = useBillboard(campaignId);
  const submit = useSubmitAd();
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const msLeft = useRoundClock(startedAt, AD_ROUND_MS);
  const started = startedAt !== null;
  const timeUp = started && msLeft <= 0;

  const controller = useDrawingCanvas({
    disabled: !started || timeUp || submit.isPending || submit.isSuccess,
  });

  const send = useCallback(() => {
    if (controller.strokes.length === 0 || submit.isPending) return;
    submit.mutate({ campaignId, strokes: controller.snapshot() });
  }, [campaignId, controller, submit]);

  useEffect(() => {
    if (!started) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("button, a, input, textarea, select")) return;
      event.preventDefault();
      send();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [started, send]);

  if (isLoading) return <BillboardGridSkeleton />;
  if (errorCode(loadError) === "NOT_FOUND") {
    return (
      <RequestNotice
        title="This grave is empty"
        message="That Request does not exist or is not open yet."
        back={{ href: "/board", label: "Back to the board" }}
      />
    );
  }
  const campaign = data?.requests.find((c) => c.id === campaignId);
  if (loadError || !campaign) {
    return (
      <RequestNotice
        title="This Request did not load"
        message="Check your connection, then try again."
        onRetry={() => void refetch()}
        back={{ href: "/board", label: "Back to the board" }}
      />
    );
  }
  if (campaign.status !== "live") {
    return (
      <RequestNotice
        role="status"
        title="Drawing is closed"
        message={
          campaign.status === "voting"
            ? "This Request is in the voting round."
            : "This Request has been pinned."
        }
        back={{ href: `/board/${campaignId}`, label: "Back to the Request" }}
      />
    );
  }

  const linkNeeded = isLinkRequired(submit.error);
  return (
    <DrawAdForm
      campaignId={campaignId}
      description={campaign.description}
      referenceImage={campaign.referenceImage}
      requesterName={campaign.requesterName}
      requesterLink={campaign.requesterLink}
      controller={controller}
      msLeft={msLeft}
      started={started}
      onStart={() => setStartedAt(Date.now())}
      onSubmit={send}
      isSubmitting={submit.isPending}
      error={linkNeeded ? null : describeError(submit.error)}
      linkNeeded={linkNeeded}
      submitted={submit.data ?? null}
    />
  );
}
