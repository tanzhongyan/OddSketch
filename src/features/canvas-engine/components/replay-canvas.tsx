"use client";

import { focusOutline } from "~/shared/components/crayon/focus";
import { Button } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";
import { useReplay } from "../hooks/use-replay";
import type { Stroke } from "../types";
import { StaticCanvas } from "./static-canvas";

/**
 * Plays a drawing back in 2 to 3 seconds and ends on the final drawing. With reduced motion,
 * or `playing` false, the final frame shows at once and the replay control plays it. Pass a
 * stable `strokes` reference: a new one restarts playback.
 */
export function ReplayCanvas({
  strokes,
  playing = true,
  onDone,
  showControl = true,
  className,
  pen,
}: {
  strokes: readonly Stroke[];
  playing?: boolean;
  onDone?: () => void;
  /** Shows the "Replay" button under the canvas, on by default. */
  showControl?: boolean;
  className?: string;
  /** The pen the drawing was made with; its effect plays with the strokes. */
  pen?: string;
}) {
  const { frame, replay } = useReplay(strokes, { playing, onDone });
  return (
    <div className="flex w-full flex-col items-center gap-2">
      <StaticCanvas strokes={frame} fill className={className} pen={pen} />
      {showControl ? (
        <Button
          type="button"
          variant="outline"
          onClick={replay}
          className={cn("h-auto min-h-11 min-w-11 px-4 text-base font-bold", focusOutline)}
        >
          Replay
        </Button>
      ) : null}
    </div>
  );
}
