import type { Meta, StoryObj } from "@storybook/react";
import { fixtureDuelAd } from "../testing/story-data";
import { DuelCard } from "./duel-card";

const meta: Meta<typeof DuelCard> = {
  title: "Doodle Requests/DuelCard",
  component: DuelCard,
  args: {
    ad: fixtureDuelAd(1),
    label: "Left",
    disabled: false,
    onPick: () => {},
    onReport: () => {},
  },
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof DuelCard>;

export const Ready: Story = {};
export const Disabled: Story = { args: { disabled: true } };
