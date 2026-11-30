"use client";

import { useEffect } from "react";
import { DrawingCanvas, ToolDock, useDrawingCanvas } from "~/features/canvas-engine";
import { RecognitionControls, useRecognizer } from "~/features/doodle-recognition";
import { cn } from "~/shared/lib/utils";
import type { TurnView } from "../realtime/room-state";
import type { RoomStore } from "../realtime/room-store";

export interface HolderBoardProps {
  store: Pick<RoomStore, "pushOp" | "setGuess" | "submit">;
  turn: Pick<TurnView, "classes">;
  tombstones: readonly string[];
  /** Counts rejected submits; the controls shake on each. */
  rejectedCount: number;
  className?: string;
}

/**
 * The Holder's drawing surface: canvas, tools, the live guess and the `Pass it` button. Mount it
 * with `key={turnId}` so each turn starts a fresh canvas and op sequence.
 */
export function HolderBoard({
  store,
  turn,
  tombstones,
  rejectedCount,
  className,
}: HolderBoardProps) {
  const controller = useDrawingCanvas({ onOp: store.pushOp });
  const { guess, status } = useRecognizer(controller.recognitionSource);
  const empty = controller.strokes.length === 0;
  const shown = empty ? null : guess;

  useEffect(() => {
    store.setGuess(shown);
  }, [store, shown]);

  const offPrompt =
    shown !== null && (!turn.classes.includes(shown.label) || tombstones.includes(shown.label));

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-col gap-3 min-[700px]:flex-row min-[700px]:items-start">
        <DrawingCanvas controller={controller} className="min-w-0 flex-1" />
        <div className="min-[700px]:hidden">
          <ToolDock controller={controller} orientation="row" />
        </div>
        <div className="hidden min-[700px]:block">
          <ToolDock controller={controller} orientation="column" />
        </div>
      </div>
      <div
        key={rejectedCount}
        className={cn(rejectedCount > 0 && "animate-button-shake motion-reduce:animate-none")}
      >
        <RecognitionControls
          guess={shown}
          canvasEmpty={empty}
          status={status}
          verb="Pass it"
          offPrompt={offPrompt}
          onSubmit={store.submit}
        />
      </div>
      {rejectedCount > 0 ? (
        <p role="status" className="m-0 text-center text-sm text-muted-foreground">
          That one is off the prompt or already buried. Keep drawing.
        </p>
      ) : null}
    </div>
  );
}
