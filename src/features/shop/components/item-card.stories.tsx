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
    balance: 520,
    onBuy: () => {},
    onEquip: () => {},
    item: pick("big-spoon"),
    state: "buyable",
  },
  decorators: [
    (Story) => (
      <div className="max-w-56">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof ItemCard>;

export const Buyable: Story = {};
export const TooPoor: Story = { args: { state: "too-poor", balance: 20 } };
export const GuestBuy: Story = { args: { state: "guest-buy" } };
export const Owned: Story = { args: { state: "owned", item: pick("toast-ghost") } };
export const Equipped: Story = { args: { state: "equipped", item: pick("wobble-spade") } };
export const Revoked: Story = { args: { state: "revoked", item: pick("washi-tape") } };
export const SoldOut: Story = { args: { state: "sold-out", item: pick("twirly-drill") } };
export const Exclusive: Story = { args: { state: "exclusive", item: pick("goldie") } };
export const LowStock: Story = { args: { item: { ...pick("sandcastle-scoop"), stock: 1 } } };
