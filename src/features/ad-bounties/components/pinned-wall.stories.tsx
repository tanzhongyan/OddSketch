import type { Meta, StoryObj } from "@storybook/react";
import { fixturePinned } from "../testing/story-data";
import { PinnedWall } from "./pinned-wall";

const meta: Meta<typeof PinnedWall> = {
  title: "Doodle Requests/PinnedWall",
  component: PinnedWall,
  parameters: { layout: "padded" },
};
export default meta;
type Story = StoryObj<typeof PinnedWall>;

export const Populated: Story = {
  args: { pinned: [1, 2, 3, 4].map((rank) => fixturePinned(rank)) },
};

export const SinglePinned: Story = {
  args: { pinned: [fixturePinned(1)] },
};

export const Empty: Story = {
  args: { pinned: [] },
};
