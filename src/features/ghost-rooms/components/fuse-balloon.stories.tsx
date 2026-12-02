import type { Meta, StoryObj } from "@storybook/react";
import { FuseBalloon } from "./fuse-balloon";

const meta: Meta<typeof FuseBalloon> = {
  title: "Ghost rooms/FuseBalloon",
  component: FuseBalloon,
  args: { share: 0.1, fuseMs: 15000, outcome: "running", reducedMotion: false },
  decorators: [
    (Story) => (
      <div className="flex h-56 items-center justify-center">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof FuseBalloon>;

export const BalloonCalm: Story = {};
export const BalloonWobble: Story = { args: { share: 0.5 } };
export const BalloonSweating: Story = { args: { share: 0.75 } };
export const BalloonPanicked: Story = { args: { share: 0.95 } };
export const Pop: Story = { args: { share: 1, outcome: "popped" } };
export const PassHop: Story = { args: { share: 0.6, outcome: "passed" } };
export const ReducedMotion: Story = { args: { share: 0.5, reducedMotion: true } };
export const ReducedMotionPopped: Story = {
  args: { share: 1, outcome: "popped", reducedMotion: true },
};
export const Refilled: Story = {
  args: { share: 0, seq: 2, outcome: "running" },
};
