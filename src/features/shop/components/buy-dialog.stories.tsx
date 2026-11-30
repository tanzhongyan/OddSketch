import type { Meta, StoryObj } from "@storybook/react";
import { FIXTURE_CATALOGUE } from "../fixtures";
import { BuyDialog } from "./buy-dialog";

const spoon = FIXTURE_CATALOGUE.find((item) => item.id === "big-spoon") ?? null;

const meta: Meta<typeof BuyDialog> = {
  title: "Shop/BuyDialog",
  component: BuyDialog,
  args: {
    item: spoon,
    balance: 520,
    pending: false,
    error: null,
    onConfirm: () => {},
    onClose: () => {},
  },
};
export default meta;
type Story = StoryObj<typeof BuyDialog>;

export const Open: Story = {};
export const Pending: Story = { args: { pending: true } };
export const WithError: Story = {
  args: { error: "Could not buy that. Try again in a moment." },
};
