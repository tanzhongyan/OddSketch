import type { Meta, StoryObj } from "@storybook/react";
import { RouteError } from "./route-error";

const meta: Meta<typeof RouteError> = {
  title: "Shell/RouteError",
  component: RouteError,
  args: { title: "The board did not load", tone: "draw", reset: () => {} },
};
export default meta;
type Story = StoryObj<typeof RouteError>;

export const Default: Story = {};
export const CustomMessage: Story = { args: { message: "The shovel broke. Try again." } };
