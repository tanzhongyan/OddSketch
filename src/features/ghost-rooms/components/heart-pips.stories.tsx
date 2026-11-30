import type { Meta, StoryObj } from "@storybook/react";
import { HeartPips } from "./heart-pips";

const meta: Meta<typeof HeartPips> = {
  title: "Ghost rooms/HeartPips",
  component: HeartPips,
  args: { hearts: 2, max: 3 },
};
export default meta;
type Story = StoryObj<typeof HeartPips>;

export const Partial: Story = {};
export const Full: Story = { args: { hearts: 5, max: 5 } };
export const Empty: Story = { args: { hearts: 0, max: 3 } };
