import type { Meta, StoryObj } from "@storybook/react";
import { DrawingCanvas, ToolDock, useDrawingCanvas } from "~/features/canvas-engine";
import { useRecognizer } from "../hooks/use-recognizer";
import { RecognitionControls } from "./recognition-controls";

const meta: Meta<typeof RecognitionControls> = {
  title: "Doodle recognition/RecognitionControls",
  component: RecognitionControls,
  args: { verb: "Bury it", canvasEmpty: false, status: "ready", onSubmit: () => {} },
};

export default meta;
type Story = StoryObj<typeof RecognitionControls>;

export const Guessing: Story = { args: { guess: { label: "pizza", confidence: 0.62 } } };

/** Any guess can be submitted, however unsure. */
export const LowConfidence: Story = { args: { guess: { label: "pizza", confidence: 0.06 } } };

/** Strokes drawn, first guess not back yet. */
export const FirstGuessPending: Story = { args: { guess: null } };

export const EmptyCanvas: Story = { args: { canvasEmpty: true, guess: null } };

export const InRoom: Story = {
  args: { verb: "Pass it", offPrompt: true, guess: { label: "triangle", confidence: 0.55 } },
};

export const LoadingModel: Story = { args: { status: "loading", guess: null } };

export const ModelFailed: Story = { args: { status: "error", guess: null } };

function LiveDemo() {
  const controller = useDrawingCanvas();
  const { guess, status } = useRecognizer(controller.recognitionSource);
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div className="flex flex-col gap-4 ">
        <DrawingCanvas controller={controller} />
        <ToolDock controller={controller} />
      </div>
      <RecognitionControls
        guess={guess}
        canvasEmpty={controller.strokes.length === 0}
        status={status}
        verb="Bury it"
        onSubmit={() => {}}
      />
    </div>
  );
}

/** Draw anything: the fake recognizer walks through a scripted guess, no model is loaded. */
export const Live: Story = { render: () => <LiveDemo /> };
