import type { Meta, StoryObj } from "@storybook/react";
import { fixtureCampaign } from "../testing/story-data";
import { CampaignStrip } from "./campaign-strip";

const meta: Meta<typeof CampaignStrip> = {
  title: "Doodle Requests/CampaignStrip",
  component: CampaignStrip,
  parameters: { layout: "padded" },
};
export default meta;
type Story = StoryObj<typeof CampaignStrip>;

// The countdown reads the clock, so stories use dates far in the future.
const live = fixtureCampaign("live", { endsAt: new Date("2099-01-01T00:00:00Z") });
const voting = fixtureCampaign("voting", {
  brand: "Moonlit Bakery",
  brief: "A haunted loaf of bread, mid-escape.",
  votingEndsAt: new Date("2099-01-01T00:00:00Z"),
});

export const Ready: Story = { args: { campaigns: [live, voting] } };
export const Empty: Story = { args: { campaigns: [fixtureCampaign("pinned")] } };
