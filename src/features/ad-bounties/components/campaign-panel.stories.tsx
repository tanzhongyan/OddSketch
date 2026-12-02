import type { Meta, StoryObj } from "@storybook/react";
import { fixturePinned, fixtureRequest } from "../testing/story-data";
import { CampaignPanel } from "./campaign-panel";

const future = "2099-01-01T00:00:00.000Z";

const meta: Meta<typeof CampaignPanel> = {
  title: "Doodle Requests/CampaignPanel",
  component: CampaignPanel,
  parameters: { layout: "padded" },
  args: { pinned: [] },
};
export default meta;
type Story = StoryObj<typeof CampaignPanel>;

export const Live: Story = {
  args: { campaign: fixtureRequest("live", { drawEndsAt: future }) },
};
export const Voting: Story = {
  args: { campaign: fixtureRequest("voting", { voteEndsAt: future }) },
};
export const Pinned: Story = {
  args: {
    campaign: fixtureRequest("pinned"),
    pinned: [1, 2, 3, 4].map((rank) => fixturePinned(rank)),
  },
};
export const PinnedEmpty: Story = { args: { campaign: fixtureRequest("pinned") } };
export const LongDescription: Story = {
  args: {
    campaign: fixtureRequest("live", {
      drawEndsAt: future,
      description:
        "Draw the friendliest ghost you can imagine, sitting in a tiny boat on a lake of cocoa, waving at a very surprised pumpkin on the shore.",
    }),
  },
};
