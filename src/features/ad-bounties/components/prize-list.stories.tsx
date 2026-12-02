import type { Meta, StoryObj } from "@storybook/react";
import { fixtureRequest } from "../testing/story-data";
import { PrizeList } from "./prize-list";

const meta: Meta<typeof PrizeList> = {
  title: "Doodle Requests/PrizeList",
  component: PrizeList,
  parameters: { layout: "padded" },
};
export default meta;
type Story = StoryObj<typeof PrizeList>;

export const FullPrizes: Story = {
  args: { prizes: fixtureRequest("live").prizes },
};

export const CosmeticOnly: Story = {
  args: {
    prizes: {
      entryPoints: 0,
      places: [
        { place: 1, cosmeticId: "spoke-pick", points: null },
        { place: 2, cosmeticId: "spoke-pick", points: null },
      ],
    },
  },
};
