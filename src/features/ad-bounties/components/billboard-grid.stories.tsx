import type { Meta, StoryObj } from "@storybook/react";
import { fixtureAd } from "../testing/story-data";
import { BillboardGrid, BillboardGridSkeleton } from "./billboard-grid";

const meta: Meta<typeof BillboardGrid> = {
  title: "Doodle Requests/BillboardGrid",
  component: BillboardGrid,
  parameters: { layout: "padded" },
};
export default meta;
type Story = StoryObj<typeof BillboardGrid>;

export const Ready: Story = {
  args: { ads: [1, 2, 3, 4, 5].map((rank) => fixtureAd(rank, { id: `ad-${rank}` })) },
};
export const Empty: Story = { args: { ads: [], drawHref: "/board" } };
export const Loading: Story = { render: () => <BillboardGridSkeleton /> };
