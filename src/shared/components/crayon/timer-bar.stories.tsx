import type { Meta, StoryObj } from "@storybook/react";
import { TimerBar } from "./timer-bar";

const meta: Meta<typeof TimerBar> = {
  title: "Crayon/TimerBar",
  component: TimerBar,
  args: { totalSeconds: 20 },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof TimerBar>;

export const Full: Story = { args: { secondsLeft: 20 } };
export const Half: Story = { args: { secondsLeft: 10 } };
export const Low: Story = { args: { secondsLeft: 3 } };
export const Empty: Story = { args: { secondsLeft: 0 } };
