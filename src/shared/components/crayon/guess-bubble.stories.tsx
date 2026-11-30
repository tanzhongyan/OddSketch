import type { Meta, StoryObj } from "@storybook/react";
import { GuessBubble } from "./guess-bubble";

const meta: Meta<typeof GuessBubble> = {
  title: "Crayon/GuessBubble",
  component: GuessBubble,
  decorators: [(Story) => <div className="pt-3">{Story()}</div>],
};

export default meta;
type Story = StoryObj<typeof GuessBubble>;

export const Guessing: Story = { args: { guess: { label: "pizza", confidence: 0.62 } } };

export const TwoWordLabel: Story = { args: { guess: { label: "hot_dog", confidence: 0.41 } } };

/** Below the confirm confidence: dashed, muted, "Ghost thinks". */
export const LowConfidence: Story = { args: { guess: { label: "pizza", confidence: 0.05 } } };

export const NoGuess: Story = { args: { guess: null } };
