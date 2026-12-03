"use client";

import { type ReactNode, useEffect } from "react";
import { DrawingCanvas, ToolDock, useDrawingCanvas } from "~/features/canvas-engine";
import { RecognitionControls, useRecognizer } from "~/features/doodle-recognition";
import { cn } from "~/shared/lib/utils";
import { useOwnedPens } from "../hooks/use-owned-pens";
import type { TurnView } from "../realtime/room-state";
import type { RoomStore } from "../realtime/room-store";

export interface HolderBoardProps {
  store: Pick<RoomStore, "pushOp" | "setGuess" | "submit">;
  turn: Pick<TurnView, "classes">;
  tombstones: readonly string[];
  /** Counts rejected submits; the controls shake on each. */
  rejectedCount: number;
  /** Power-up button for the Holder of an undecided turn. */
  powerUpSlot?: ReactNode;
  /** Active PeekPanel or DepthHintList shown to the Holder only. */
  powerUpPanel?: ReactNode;
  /** Rejection notice when a Purchase_Proof is refused by the Room_DO. */
  powerUpAlert?: string | null;
  className?: string;
  /** The Holder's equipped pen; its effect is drawn over the strokes. */
  pen?: string;
}

/**
 * The Holder's drawing surface: canvas, tools, the live guess, the `Pass it` button and the
 * Holder-only power-up controls. Mount it with `key={turnId}` so each turn starts fresh.
 */
export function HolderBoard({
  store,
  turn,
  tombstones,
  rejectedCount,
  powerUpSlot,
  powerUpPanel,
  powerUpAlert,
  className,
  pen,
}: HolderBoardProps) {
  const controller = useDrawingCanvas({ onOp: store.pushOp });
  const owned = useOwnedPens();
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
        {powerUpPanel ? (
          <div className="shrink-0 min-[700px]:order-2 min-[700px]:w-64">{powerUpPanel}</div>
        ) : null}
        <DrawingCanvas
          controller={controller}
          pen={pen}
          className="min-w-0 min-[700px]:order-1 min-[700px]:flex-1 min-[1180px]:aspect-auto min-[1180px]:h-[calc(100dvh-440px)] min-[1180px]:min-h-[300px] [&>div]:outline-4 [&>div]:outline-offset-2 [&>div]:outline-brand-purple [&>div]:outline-solid"
        />
      </div>
      <div
        key={rejectedCount}
        className={cn(
          "flex min-h-15 flex-wrap items-center justify-center gap-x-3.5 gap-y-2.5",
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
        {powerUpSlot}
      </div>
      {powerUpAlert ? (
        <p
          role="alert"
          className="m-0 w-fit self-center rounded-[8px_12px_8px_12px] border-[2.5px] border-dashed border-border bg-secondary px-3 py-1 text-center text-sm font-bold text-destructive"
        >
          {powerUpAlert}
        </p>
      ) : null}
      {rejectedCount > 0 ? (
        <p
          role="status"
          className="m-0 w-fit self-center rounded-[8px_12px_8px_12px] border-[2.5px] border-dashed border-border bg-secondary px-3 py-1 text-center text-sm font-bold text-destructive"
        >
          That one is off the prompt or already buried. Keep drawing.
        </p>
      ) : null}
      <ToolDock
        controller={controller}
        pens={owned.pens}
        selectedPen={owned.selectedPen}
        onPickPen={owned.pickPen}
      />
    </div>
  );
}
