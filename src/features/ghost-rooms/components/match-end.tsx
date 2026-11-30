import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { cn } from "~/shared/lib/utils";
import { clampHandle } from "../lib/handle";
import type { EndView } from "../realtime/room-state";
import { Podium } from "./podium";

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
};

/** The end of a match: the winner, the podium, points saved for linked players and a link prompt for guests. */
export function MatchEnd({ end, selfId, isGuest, onLink, onAgain, className }: MatchEndProps) {
  const winner = end.standings.find((s) => s.playerId === end.winnerId);
  const mine = selfId ? end.credited?.[selfId] : undefined;
  return (
    <StickerCard className={cn("max-w-xl gap-3 py-5", className)}>
      <h2 className="m-0 font-heading text-3xl text-balance">
        {winner ? `${clampHandle(winner.handle)} wins` : "Nobody left standing"}
      </h2>
      <p className="m-0 text-muted-foreground">{reasonText[end.reason]}</p>
      <Podium standings={end.standings} selfId={selfId} />
      <p role="status" className="m-0 text-sm">
        {isGuest
          ? "Guests do not keep wins or points."
          : end.credited === null
            ? "Saving your points..."
            : mine === undefined
              ? "No points were saved for you this match."
              : `${mine} points saved.`}
      </p>
      <div className="flex flex-wrap gap-3">
        <CrayonButton tone="multiplayer" onClick={onAgain}>
          Back to the lobby
        </CrayonButton>
        {isGuest ? (
          <CrayonButton tone="primary" onClick={onLink}>
            Link an account
          </CrayonButton>
        ) : null}
      </div>
    </StickerCard>
  );
}
