import type { Meta, StoryObj } from "@storybook/react";
import { HowVotingWorks } from "./how-voting-works";

const meta: Meta<typeof HowVotingWorks> = {
  title: "Doodle Requests/HowVotingWorks",
  component: HowVotingWorks,
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <div className="max-w-2xl">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof HowVotingWorks>;

export const FirstVisitOpen: Story = {
  args: { defaultOpen: true },
};

export const ReturnVisitCollapsed: Story = {
  args: { defaultOpen: false },
};
