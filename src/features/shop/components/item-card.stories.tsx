import type { Meta, StoryObj } from "@storybook/react";
import { FIXTURE_CATALOGUE } from "../fixtures";
import type { Cosmetic } from "../ports";
import { ItemCard } from "./item-card";

const pick = (id: string): Cosmetic => {
  const found = FIXTURE_CATALOGUE.find((item) => item.id === id);
  if (!found) throw new Error(`Missing fixture ${id}`);
  return found;
};

const meta: Meta<typeof ItemCard> = {
  title: "Shop/ItemCard",
  component: ItemCard,
  args: {
    onSelect: () => {},
    selected: false,
    item: pick("big-spoon"),
    state: "redeemable",
  },
  decorators: [
    (Story) => (
      <div className="max-w-56 p-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof ItemCard>;

export const Redeemable: Story = {};
export const Selected: Story = { args: { selected: true } };
export const Owned: Story = { args: { state: "owned", item: pick("toast-ghost") } };
export const Equipped: Story = {
  args: { state: "equipped", item: pick("wobble-spade"), starter: true },
};
export const Revoked: Story = { args: { state: "revoked", item: pick("washi-tape") } };
export const SoldOut: Story = { args: { state: "sold-out", item: pick("twirly-drill") } };
export const Halloween: Story = { args: { item: pick("candy-corn-pick") } };
export const RequestReward: Story = { args: { state: "exclusive", item: pick("espresso-auger") } };
export const SponsorGift: Story = { args: { state: "exclusive", item: pick("goldie") } };
export const LowStock: Story = { args: { item: { ...pick("sandcastle-scoop"), stock: 1 } } };
