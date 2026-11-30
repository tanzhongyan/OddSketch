import type { Meta, StoryObj } from "@storybook/react";
import { StatsGrid } from "./stats-grid";

const meta: Meta<typeof StatsGrid> = { title: "Profile/StatsGrid", component: StatsGrid };
export default meta;
type Story = StoryObj<typeof StatsGrid>;

export const Normal: Story = {
  args: { stats: { daysPlayed: 12, bestDepth: 245, wins: 3, matches: 9 } },
};
export const Zeros: Story = {
  args: { stats: { daysPlayed: 0, bestDepth: 0, wins: 0, matches: 0 } },
};
