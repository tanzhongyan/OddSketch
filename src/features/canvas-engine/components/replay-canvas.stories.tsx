import type { Meta, StoryObj } from "@storybook/react";
import { makeFakeDrawing } from "../testing/fake-drawing";
import { ReplayCanvas } from "./replay-canvas";

const meta: Meta<typeof ReplayCanvas> = {
  title: "Canvas engine/ReplayCanvas",
  component: ReplayCanvas,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof ReplayCanvas>;

const strokes = makeFakeDrawing(1);

/** Plays in 2 to 3 seconds and ends on the final drawing; Replay plays it again. */
export const Playing: Story = { args: { strokes, className: "max-w-xl" } };

/** Shows the final drawing at once until Replay is pressed. */
export const Paused: Story = { args: { strokes, playing: false, className: "max-w-xl" } };

/** An empty drawing finishes at once and shows blank paper. */
export const Empty: Story = { args: { strokes: [], className: "max-w-xl" } };

/** With the browser's reduced-motion emulation on, the final frame shows at once. */
export const ReducedMotion: Story = {
  args: { strokes, className: "max-w-xl" },
  parameters: {
    docs: { description: { story: "Emulate prefers-reduced-motion: reduce in devtools." } },
  },
};

export const WithoutControl: Story = {
  args: { strokes, showControl: false, className: "max-w-xl" },
};
