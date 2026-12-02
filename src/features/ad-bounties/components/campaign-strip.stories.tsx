import type { Meta, StoryObj } from "@storybook/react";
import { fixtureRequest } from "../testing/story-data";
import { CampaignStrip } from "./campaign-strip";

const meta: Meta<typeof CampaignStrip> = {
  title: "Doodle Requests/CampaignStrip",
  component: CampaignStrip,
  parameters: { layout: "padded" },
};
export default meta;
type Story = StoryObj<typeof CampaignStrip>;

// The countdown reads the clock, so stories use dates far in the future.
const live = fixtureRequest("live", { drawEndsAt: "2099-01-01T00:00:00.000Z" });
const voting = fixtureRequest("voting", {
  requesterName: "Bonebreak Bikes",
  description: "A haunted loaf of bread, mid-escape.",
  voteEndsAt: "2099-01-01T00:00:00.000Z",
});

export const Ready: Story = { args: { campaigns: [live, voting] } };
export const Empty: Story = { args: { campaigns: [fixtureRequest("pinned")] } };
