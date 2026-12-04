import { Crown, Ghost, Share2 } from "lucide-react";
import { useMemo } from "react";
import { RatingAsk } from "~/features/feedback";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { type SharePayload, useShareSheet } from "~/shared/components/share";
import { paintToPng } from "~/shared/lib/canvas-card";
import { cn } from "~/shared/lib/utils";
import { clampHandle } from "../lib/handle";
import { resultPayload } from "../lib/share";
import type { EndView } from "../realtime/room-state";
import { Podium } from "./podium";
import { buildResultCard, paintResultCard } from "./result-card";

export interface MatchEndProps {
  end: EndView;
  selfId: string | null;
  /** True for a Guest: nothing is saved, so the screen offers to link an account. */
  isGuest: boolean;
  onLink: () => void;
  onAgain: () => void;
  className?: string;
}

const reasonText: Record<EndView["reason"], string> = {
  last_standing: "Last one with hearts wins.",
  max_points: "Someone hit the points cap.",
  pool_exhausted: "The categories ran out of answers.",
  nobody_left: "Every ghost ran out of hearts.",
};

function ShareResultButton({ payload }: { payload: SharePayload }) {
  const { open, sheet } = useShareSheet(payload);
  return (
    <>
      <CrayonButton tone="secondary" onClick={open}>
        <Share2 aria-hidden="true" />
        Share result
      </CrayonButton>
      {sheet}
    </>
  );
}

/** The end of a match: the winner, the podium, points saved for linked players and a link prompt for guests. */
export function MatchEnd({ end, selfId, isGuest, onLink, onAgain, className }: MatchEndProps) {
  const winner = end.standings.find((s) => s.playerId === end.winnerId);
  const mine = selfId ? end.credited?.[selfId] : undefined;
  const sharePayload = useMemo(
    () =>
      resultPayload(end, selfId, () => {
        const card = buildResultCard(end, selfId);
        return card
          ? paintToPng((canvas) => paintResultCard(card, canvas), "oddsketch-ghost-rooms.png")
          : Promise.resolve(null);
      }),
    [end, selfId],
  );
  return (
    <div className={cn("mx-auto flex w-full max-w-xl flex-col items-center gap-4", className)}>
      <StickerCard className="w-full items-center gap-3 py-6 text-center">
        <span aria-hidden="true" className="relative flex flex-col items-center">
          <Crown className="-mb-2 size-12 fill-mode-daily text-border" strokeWidth={2.5} />
          <Ghost className="size-24 fill-card text-border" strokeWidth={2} />
        </span>
        <p className="m-0 -rotate-1 font-heading text-4xl leading-tight">
          {end.reason === "last_standing" ? "Last ghost standing!" : "Match over!"}
        </p>
        <h2 className="m-0 font-heading text-3xl text-balance">
          {winner ? `${clampHandle(winner.handle)} wins` : "Nobody left standing"}
        </h2>
        <p className="m-0 text-muted-foreground">{reasonText[end.reason]}</p>
        <Podium standings={end.standings} selfId={selfId} className="w-full text-left" />
        <p role="status" className="m-0 text-sm">
          {isGuest
            ? "Guests do not keep wins or points."
            : end.credited === null
              ? "Saving your points..."
              : mine === undefined
                ? "No points were saved for you this match."
                : `${mine} points saved.`}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <CrayonButton tone="daily" onClick={onAgain}>
            Back to the lobby
          </CrayonButton>
          {sharePayload ? <ShareResultButton payload={sharePayload} /> : null}
          {isGuest ? (
            <CrayonButton tone="primary" onClick={onLink}>
              Link an account
            </CrayonButton>
          ) : null}
        </div>
      </StickerCard>
      <RatingAsk activity="room" />
    </div>
  );
}
