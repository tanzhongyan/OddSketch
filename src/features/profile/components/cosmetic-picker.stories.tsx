import type { Meta, StoryObj } from "@storybook/react";
import { STARTER_SET } from "~/features/cosmetics";
import { FIXTURE_CATALOGUE, type InventoryItem } from "~/features/shop";
import { pickerOf } from "../view-model";
import { CosmeticPicker } from "./cosmetic-picker";

const today = "2026-12-01";
const starters: InventoryItem[] = Object.values(STARTER_SET).map((cosmeticId) => ({
  cosmeticId,
  source: "starter",
  equipped: true,
  revoked: false,
  suspended: false,
}));
const withSpoon: InventoryItem[] = [
  ...starters,
  {
    cosmeticId: "toast-ghost",
    source: "shop",
    equipped: false,
    revoked: false,
    suspended: false,
  },
];

const meta: Meta<typeof CosmeticPicker> = {
  title: "Profile/CosmeticPicker",
  component: CosmeticPicker,
  args: {
    kind: "tool",
    open: true,
    onOpenChange: () => {},
    tiles: pickerOf("tool", FIXTURE_CATALOGUE, starters, STARTER_SET, today),
    pendingId: null,
    onEquip: () => {},
    returnFocusTo: { current: null },
  },
};
export default meta;
type Story = StoryObj<typeof CosmeticPicker>;

export const Tools: Story = {};
export const WithOwnedItem: Story = {
  args: {
    kind: "character",
    tiles: pickerOf("character", FIXTURE_CATALOGUE, withSpoon, STARTER_SET, today),
  },
};
export const WithOwnedItemDark: Story = { ...WithOwnedItem, globals: { theme: "dark" } };
export const OwnedOnly: Story = {
  args: {
    tiles: { ...pickerOf("tool", FIXTURE_CATALOGUE, starters, STARTER_SET, today), locked: [] },
  },
};
export const Equipping: Story = {
  args: { pendingId: STARTER_SET.tool },
};
