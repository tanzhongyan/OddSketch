import type { Meta, StoryObj } from "@storybook/react";
import { HillScene } from "./hill-scene";
import { HomeModes } from "./home-modes";

const meta: Meta<typeof HomeModes> = {
  title: "Home/HomeModes",
  component: HomeModes,
  args: {
    siteName: "OddSketch",
    tagline: "Doodle fast. The rarer the answer, the deeper you dig.",
  },
  parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<typeof HomeModes>;

export const WithoutStreak: Story = {};
export const WithStreak: Story = { args: { streak: 4 } };
export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div className="flex max-w-[360px] flex-col">
        <Story />
      </div>
    ),
  ],
};

export const Scene: StoryObj<typeof HillScene> = {
  render: () => (
    <div className="h-[360px] bg-sky-scene">
      <HillScene />
    </div>
  ),
};
