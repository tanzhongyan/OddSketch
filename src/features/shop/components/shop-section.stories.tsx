import type { Meta, StoryObj } from "@storybook/react";
import { FIXTURE_CATALOGUE } from "../fixtures";
import { ShopSection } from "./shop-section";

const meta: Meta<typeof ShopSection> = {
  title: "Shop/ShopSection",
  component: ShopSection,
  args: {
    onBuy: () => {},
    onEquip: () => {},
    context: {
      inventory: [
        { cosmeticId: "wobble-spade", source: "starter", equipped: true, revoked: false },
        { cosmeticId: "blobby", source: "starter", equipped: true, revoked: false },
      ],
      equipped: { tool: "wobble-spade", character: "blobby" },
      balance: 520,
      isLinked: true,
    },
  },
};
export default meta;
type Story = StoryObj<typeof ShopSection>;

export const Tools: Story = {
  args: { kind: "tool", items: FIXTURE_CATALOGUE.filter((item) => item.kind === "tool") },
};
export const MixedStates: Story = {
  args: { kind: "character", items: FIXTURE_CATALOGUE.filter((item) => item.kind === "character") },
};
export const Narrow: Story = {
  ...Tools,
  parameters: { viewport: { defaultViewport: "mobile1" } },
  decorators: [
    (Story) => (
      <div className="max-w-[360px]">
        <Story />
      </div>
    ),
  ],
};
