import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { guessText } from "~/shared/components/crayon/submit-state";
import { cn } from "~/shared/lib/utils";
import { clampHandle } from "../lib/handle";
import type { ResultView } from "../realtime/room-state";

const TURN_BASE_POINTS = 100;

export interface TurnResultProps {
  result: ResultView;
  className?: string;
}

/** The three-second banner after a turn: points and the answer, or a burnt fuse and the heart lost. */
export function TurnResult({ result, className }: TurnResultProps) {
  const name = clampHandle(result.holderHandle);
  const confirmed = result.outcome === "confirmed";
  const bonus = Math.max(0, result.gained - TURN_BASE_POINTS);
  return (
    <StickerCard
      role="status"
      variant={confirmed ? "sticker" : "panel"}
      className={cn("gap-1 py-3 text-center", className)}
    >
      {confirmed ? (
        <>
          <h3 className="m-0 font-heading text-2xl">
            {name} passed it: {result.label ? guessText(result.label) : "an answer"}
          </h3>
          <p className="m-0">
            +{result.gained} points ({TURN_BASE_POINTS} base{bonus > 0 ? `, +${bonus} rarity` : ""})
          </p>
        </>
      ) : (
        <>
          <h3 className="m-0 font-heading text-2xl">{name} burnt it</h3>
          <p className="m-0">
            Lost a heart.{" "}
            {result.heartsAfter === 0 ? "No hearts left." : `${result.heartsAfter} left.`}
          </p>
        </>
      )}
      {result.out.length > 0 && !confirmed ? (
        <p className="m-0 text-sm text-muted-foreground">{name} is out and watches from here.</p>
      ) : null}
    </StickerCard>
  );
}
