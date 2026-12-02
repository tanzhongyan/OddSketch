import type { Meta, StoryObj } from "@storybook/react";
import { FIXTURE_SPONSOR_TIERS } from "../fixtures";
import { TierCard } from "./tier-card";

const tier = (id: string) => {
  const found = FIXTURE_SPONSOR_TIERS.find((entry) => entry.tier === id);
  if (!found) throw new Error(`Missing tier ${id}`);
  return found;
};

const meta: Meta<typeof TierCard> = {
  title: "Sponsor/TierCard",
  component: TierCard,
  args: {
    tier: tier("sgd-5"),
    disabled: false,
    pending: false,
    onStart: () => {},
  },
  decorators: [
    (Story) => (
      <div className="max-w-72">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof TierCard>;

export const Sgd5: Story = {};
export const Sgd15Goldie: Story = { args: { tier: tier("sgd-15") } };
export const Sgd50GoldenSpoon: Story = { args: { tier: tier("sgd-50") } };
export const AgeUnconfirmed: Story = { args: { disabled: true } };
export const Owned: Story = { args: { tier: { ...tier("sgd-5"), owned: true } } };
export const Starting: Story = { args: { pending: true } };
