import type { Meta, StoryObj } from "@storybook/react";
import { LabelTag } from "./label-tag";

const meta: Meta<typeof LabelTag> = {
  title: "Crayon/LabelTag",
  component: LabelTag,
};

export default meta;
type Story = StoryObj<typeof LabelTag>;

export const Left: Story = { args: { tilt: "left", children: "Round 3 of 7 · 84 m" } };

export const Right: Story = { args: { tilt: "right", children: "Wheels of Doom · 5/8" } };

export const Flat: Story = { args: { tilt: "none", children: "New dig in 07:42:10" } };

export const AllTilts: Story = {
  render: () => (
    <div className="flex flex-wrap gap-6">
      <LabelTag tilt="left">Tilted left</LabelTag>
      <LabelTag tilt="right">Tilted right</LabelTag>
      <LabelTag tilt="none">Flat</LabelTag>
    </div>
  ),
};
