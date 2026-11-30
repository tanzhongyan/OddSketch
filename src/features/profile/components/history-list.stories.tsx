import type { Meta, StoryObj } from "@storybook/react";
import { HistoryList } from "./history-list";

const meta: Meta<typeof HistoryList> = { title: "Profile/HistoryList", component: HistoryList };
export default meta;
type Story = StoryObj<typeof HistoryList>;

export const Rows: Story = {
  args: {
    rows: [
      { date: "2026-11-20", totalMetres: 245, layer: "clay-cellar", roundsPlayed: 7 },
      { date: "2026-11-19", totalMetres: 96, layer: "wormy-soil", roundsPlayed: 5 },
      { date: "2026-11-16", totalMetres: 4, layer: "sunny-lawn", roundsPlayed: 1 },
    ],
  },
};
export const Empty: Story = { args: { rows: [] } };
export const Loading: Story = { args: { rows: null } };
export const Failed: Story = { args: { rows: null, error: true } };
