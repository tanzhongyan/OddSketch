import type { Meta, StoryObj } from "@storybook/react";
import { BOARD_COPY } from "../copy";
import { HowItWorks } from "./how-it-works";

const meta: Meta<typeof HowItWorks> = {
  title: "Doodle Requests/HowItWorks",
  component: HowItWorks,
  parameters: { layout: "padded" },
  args: { steps: BOARD_COPY.vote.steps },
};
export default meta;
type Story = StoryObj<typeof HowItWorks>;

export const Collapsed: Story = {};

export const Open: Story = {
  args: { defaultOpen: true },
};
