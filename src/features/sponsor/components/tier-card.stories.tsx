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
    tier: tier("usd-2"),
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

export const Usd2: Story = {};
export const Usd4Goldie: Story = { args: { tier: tier("usd-4") } };
export const Usd10GoldenSpoon: Story = { args: { tier: tier("usd-10") } };
export const AgeUnconfirmed: Story = { args: { disabled: true } };
export const Owned: Story = {
  args: {
    tier: {
      ...tier("usd-2"),
      items: tier("usd-2").items.map((entry) => ({ ...entry, owned: true })),
    },
  },
};
export const Starting: Story = { args: { pending: true } };
