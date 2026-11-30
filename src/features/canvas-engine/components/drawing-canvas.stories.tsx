import type { Meta, StoryObj } from "@storybook/react";
import { useRef, useState } from "react";
import { Button } from "~/shared/components/ui/button";
import { LIMITS } from "../constants";
import { useDrawingCanvas } from "../hooks/use-drawing-canvas";
import type { CanvasOp } from "../types";
import { DrawingCanvas } from "./drawing-canvas";
import { ToolDock } from "./tool-dock";

const meta: Meta<typeof DrawingCanvas> = {
  title: "Canvas engine/DrawingCanvas",
  component: DrawingCanvas,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof DrawingCanvas>;

function Playground({ disabled = false }: { disabled?: boolean }) {
  const controller = useDrawingCanvas({ disabled });
  return (
    <div className="flex max-w-3xl flex-col gap-4 min-[700px]:flex-row">
      <DrawingCanvas controller={controller} />
      <ToolDock controller={controller} orientation="column" />
    </div>
  );
}

/** Draw with a mouse, with touch emulation, or with a pen. Keys 1 to 9 and 0 pick colours. */
export const Default: Story = { render: () => <Playground /> };

/** Input is ignored and the dock is off, as when it is not this player's turn. */
export const Disabled: Story = { render: () => <Playground disabled /> };

function DisabledMidStroke() {
  const [disabled, setDisabled] = useState(false);
  const controller = useDrawingCanvas({ disabled });
  return (
    <div className="flex max-w-xl flex-col gap-3">
      <p className="text-sm">Hold the pointer down, then press the button: the stroke ends.</p>
      <Button
        type="button"
        variant="outline"
        className="min-h-11 w-fit"
        onClick={() => setDisabled((d) => !d)}
      >
        {disabled ? "Enable drawing" : "Disable drawing"}
      </Button>
      <DrawingCanvas controller={controller} />
    </div>
  );
}

export const DisabledMidStrokeStory: Story = {
  name: "Disabled mid-stroke",
  render: () => <DisabledMidStroke />,
};

function dispatchDot(canvas: HTMLCanvasElement, clientX: number, clientY: number) {
  const init = { pointerId: 1, isPrimary: true, bubbles: true, clientX, clientY };
  canvas.dispatchEvent(new PointerEvent("pointerdown", init));
  canvas.dispatchEvent(new PointerEvent("pointerup", init));
}

function LimitReached() {
  const controller = useDrawingCanvas();
  const wrapper = useRef<HTMLDivElement>(null);
  const fill = () => {
    const canvas = wrapper.current?.querySelector("canvas");
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    for (let i = 0; i < LIMITS.maxStrokes + 1; i++) {
      dispatchDot(canvas, rect.left + 1 + (i % 100) * 2, rect.top + 1 + Math.floor(i / 100) * 6);
    }
  };
  return (
    <div ref={wrapper} className="flex max-w-3xl flex-col gap-3">
      <Button type="button" variant="outline" className="min-h-11 w-fit" onClick={fill}>
        Draw {LIMITS.maxStrokes + 1} dots
      </Button>
      <DrawingCanvas controller={controller} />
      <ToolDock controller={controller} />
    </div>
  );
}

/** At 200 strokes the dock shows "Drawing is full"; Undo makes room and clears the message. */
export const StrokeLimit: Story = { render: () => <LimitReached /> };

function LiveOps() {
  const [ops, setOps] = useState<CanvasOp[]>([]);
  const controller = useDrawingCanvas({ onOp: (op) => setOps((all) => [...all.slice(-9), op]) });
  return (
    <div className="flex max-w-3xl flex-col gap-3">
      <DrawingCanvas controller={controller} />
      <ToolDock controller={controller} />
      <pre className="overflow-auto text-xs">
        {ops.map((op) => `${op.seq} ${op.op}`).join("\n")}
      </pre>
    </div>
  );
}

/** The batcher sends numbered ops while drawing, as a room would. */
export const LiveOpsStory: Story = { name: "Live ops", render: () => <LiveOps /> };
