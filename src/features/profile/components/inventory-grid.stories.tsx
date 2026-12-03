import type { Meta, StoryObj } from "@storybook/react";
import { STARTER_SET } from "~/features/cosmetics";
import { FIXTURE_CATALOGUE, type InventoryItem } from "~/features/shop";
import { slotsOf } from "../view-model";
import { InventoryGrid } from "./inventory-grid";

const starters: InventoryItem[] = Object.values(STARTER_SET).map((id) => ({
  cosmeticId: id,
  source: "starter",
  equipped: true,
  revoked: false,
  suspended: false,
}));

const full: InventoryItem[] = [
  ...starters,
  {
    cosmeticId: "toast-ghost",
    source: "shop",
    equipped: false,
    revoked: false,
    suspended: false,
  },
  {
    cosmeticId: "hourglass-pencil",
    source: "shop",
    equipped: false,
    revoked: false,
    suspended: false,
  },
  {
    cosmeticId: "washi-tape",
    source: "shop",
    equipped: false,
    revoked: false,
    suspended: false,
  },
];

const withRefunded: InventoryItem[] = [
  ...full,
  {
    cosmeticId: "sticker-sheet",
    source: "shop",
    equipped: false,
    revoked: true,
    suspended: false,
  },
  {
    cosmeticId: "gold-sticker-pack",
    source: "sponsor",
    equipped: false,
    revoked: false,
    suspended: true,
  },
];

const meta: Meta<typeof InventoryGrid> = {
  title: "Profile/InventoryGrid",
  component: InventoryGrid,
  args: {
    slots: slotsOf(FIXTURE_CATALOGUE, starters, STARTER_SET),
    onOpen: () => {},
  },
};
export default meta;
type Story = StoryObj<typeof InventoryGrid>;

export const StarterOnly: Story = {};
export const Full: Story = {
  args: { slots: slotsOf(FIXTURE_CATALOGUE, full, STARTER_SET) },
};
export const WithRefunded: Story = {
  args: { slots: slotsOf(FIXTURE_CATALOGUE, withRefunded, STARTER_SET) },
};
