import type { Meta, StoryObj } from "@storybook/react";
import { CrayonLink } from "./crayon-link";

const meta: Meta<typeof CrayonLink> = {
  title: "Crayon/CrayonLink",
  component: CrayonLink,
  args: { href: "/board", children: "Back to the board" },
};
export default meta;
type Story = StoryObj<typeof CrayonLink>;

export const Text: Story = {};
export const Button: Story = { args: { look: "button", tone: "draw", children: "Draw it" } };
export const ButtonLarge: Story = {
  args: { look: "button", tone: "daily", size: "lg", children: "Dig" },
};
