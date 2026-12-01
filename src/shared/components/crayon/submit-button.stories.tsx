import type { Meta, StoryObj } from "@storybook/react";
import { GuessBubble } from "./guess-bubble";
import { SubmitButton } from "./submit-button";

const meta: Meta<typeof SubmitButton> = {
  title: "Crayon/SubmitButton",
  component: SubmitButton,
  args: { verb: "Bury it", canvasEmpty: false, onSubmit: () => {} },
};

export default meta;
type Story = StoryObj<typeof SubmitButton>;

export const DrawSomething: Story = { args: { canvasEmpty: true, guess: null } };

/** Strokes on the canvas, first guess not back yet. */
export const Pending: Story = { args: { guess: null } };

/** Any confidence can be buried. */
export const LowConfidence: Story = { args: { guess: { label: "pizza", confidence: 0.06 } } };

export const BuryIt: Story = { args: { guess: { label: "pizza", confidence: 0.62 } } };

export const PassIt: Story = {
  args: { verb: "Pass it", guess: { label: "bicycle", confidence: 0.7 } },
};

export const OffPrompt: Story = {
  args: { offPrompt: true, guess: { label: "triangle", confidence: 0.55 } },
};

export const LongLabel: Story = {
  args: { verb: "Pass it", guess: { label: "the_great_wall_of_china", confidence: 0.33 } },
};

export const WithBubble: Story = {
  render: (args) => (
    <div className="flex min-h-15 flex-wrap items-center justify-center gap-x-3.5 gap-y-2.5 pt-3">
      <GuessBubble guess={args.guess} />
      <SubmitButton {...args} />
    </div>
  ),
  args: { guess: { label: "hot_dog", confidence: 0.48 } },
};
