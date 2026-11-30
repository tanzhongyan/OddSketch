import type { Meta, StoryObj } from "@storybook/react";
import { useEffect } from "react";
import { useRemoteCanvas } from "../hooks/use-remote-canvas";
import { createOpBatcher } from "../live/batcher";
import { DrawingRecorder } from "../recorder";
import { makeFakeDrawing } from "../testing/fake-drawing";
import type { CanvasOp } from "../types";
import { StaticCanvas } from "./static-canvas";

const meta: Meta<typeof StaticCanvas> = {
  title: "Canvas engine/StaticCanvas",
  component: StaticCanvas,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof StaticCanvas>;

const drawing = makeFakeDrawing(1);

export const WithDrawing: Story = { args: { strokes: drawing, className: "max-w-xl" } };

export const BlankPaper: Story = { args: { strokes: [], className: "max-w-xl" } };

function recordOps(): CanvasOp[] {
  const ops: CanvasOp[] = [];
  let clock = 0;
  const recorder = new DrawingRecorder(() => clock);
  const batcher = createOpBatcher({ send: (op) => ops.push(op) });
  for (const [color, size, x, y] of [
    [4, 2, 20, 20],
    [10, 5, 60, 40],
  ] as const) {
    recorder.begin(color, size, x, y);
    for (let i = 1; i <= 40; i++) {
      clock += 10;
      const result = recorder.extend(x + i * 4, y + Math.round(Math.sin(i / 4) * 20));
      if (result.ok && result.added) batcher.point(color, size, result.added);
    }
    recorder.end();
    batcher.end();
  }
  batcher.dispose();
  return ops;
}

function Remote() {
  const remote = useRemoteCanvas();
  const { apply } = remote;
  useEffect(() => {
    const ops = recordOps();
    const timers = ops.map((op, i) => setTimeout(() => apply(op), i * 250));
    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, [apply]);
  return <StaticCanvas strokes={remote.strokes} className="max-w-xl" />;
}

/** A recorded op sequence arrives over time, as it would from a room. */
export const FromRemoteOps: Story = { render: () => <Remote /> };
