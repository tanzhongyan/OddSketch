import type { Meta, StoryObj } from "@storybook/react";
import { createRoomSound } from "../lib/room-sound";
import { PumpkinBurst } from "./pumpkin-burst";

const meta: Meta<typeof PumpkinBurst> = {
  title: "Ghost rooms/PumpkinBurst",
  component: PumpkinBurst,
  args: { seq: 3, sound: createRoomSound(), reducedMotion: false },
  decorators: [
    (Story) => (
      <div className="relative flex size-44 items-center justify-center">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof PumpkinBurst>;

export const Burst: Story = {};
export const ReducedMotion: Story = { args: { reducedMotion: true } };
