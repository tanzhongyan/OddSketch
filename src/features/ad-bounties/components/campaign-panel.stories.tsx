import type { Meta, StoryObj } from "@storybook/react";
import { fixtureAd, fixtureCampaign } from "../testing/story-data";
import { CampaignPanel } from "./campaign-panel";

const future = new Date("2099-01-01T00:00:00Z");

const meta: Meta<typeof CampaignPanel> = {
  title: "Doodle Requests/CampaignPanel",
  component: CampaignPanel,
  parameters: { layout: "padded" },
  args: { pinned: [] },
};
export default meta;
type Story = StoryObj<typeof CampaignPanel>;

export const Live: Story = { args: { campaign: fixtureCampaign("live", { endsAt: future }) } };
export const Voting: Story = {
  args: { campaign: fixtureCampaign("voting", { votingEndsAt: future }) },
};
export const Pinned: Story = {
  args: {
    campaign: fixtureCampaign("pinned"),
    pinned: [1, 2, 3, 4].map((rank) => fixtureAd(rank)),
  },
};
export const PinnedEmpty: Story = { args: { campaign: fixtureCampaign("pinned") } };
export const LongDescription: Story = {
  args: {
    campaign: fixtureCampaign("live", {
      endsAt: future,
      brief:
        "Draw the friendliest ghost you can imagine, sitting in a tiny boat on a lake of cocoa, waving at a very surprised pumpkin on the shore.",
    }),
  },
};
