import type { Meta, StoryObj } from "@storybook/react";
import { FIXTURE_CATALOGUE } from "~/features/shop";
import { InventoryGrid } from "./inventory-grid";

const starters = ["wobble-spade", "blobby", "plain-crayon", "doodle-box"].map((cosmeticId) => ({
  cosmeticId,
  source: "starter" as const,
  equipped: true,
  revoked: false,
}));

const meta: Meta<typeof InventoryGrid> = {
  title: "Profile/InventoryGrid",
  component: InventoryGrid,
  args: { catalogue: FIXTURE_CATALOGUE, inventory: starters, onEquip: () => {} },
};
export default meta;
type Story = StoryObj<typeof InventoryGrid>;

export const StarterOnly: Story = {};
export const Full: Story = {
  args: {
    inventory: [
      ...starters,
      { cosmeticId: "toast-ghost", source: "shop", equipped: false, revoked: false },
      { cosmeticId: "big-spoon", source: "shop", equipped: false, revoked: false },
      { cosmeticId: "washi-tape", source: "shop", equipped: false, revoked: true },
      { cosmeticId: "goldie", source: "sponsor", equipped: false, revoked: false },
    ],
  },
};
