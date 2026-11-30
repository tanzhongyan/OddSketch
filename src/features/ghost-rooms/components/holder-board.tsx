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
      <DrawingCanvas
        controller={controller}
        className="min-w-0 min-[1180px]:aspect-auto min-[1180px]:h-[calc(100dvh-440px)] min-[1180px]:min-h-[300px] [&>div]:outline-4 [&>div]:outline-offset-2 [&>div]:outline-brand-purple [&>div]:outline-solid"
      />
      <div
        key={rejectedCount}
        className={cn(
          "min-h-15",
          rejectedCount > 0 && "animate-button-shake motion-reduce:animate-none",
        )}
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
        <p
          role="status"
          className="m-0 w-fit self-center rounded-[8px_12px_8px_12px] border-[2.5px] border-dashed border-border bg-secondary px-3 py-1 text-center text-sm font-bold text-destructive"
        >
          That one is off the prompt or already buried. Keep drawing.
        </p>
      ) : null}
      <ToolDock controller={controller} />
    </div>
  );
}
