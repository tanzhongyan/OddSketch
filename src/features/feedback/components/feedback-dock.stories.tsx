import type { Meta, StoryObj } from "@storybook/react";
import { FeedbackDock } from "./feedback-dock";

const meta: Meta<typeof FeedbackDock> = {
  title: "Feedback/Dock",
  component: FeedbackDock,
};

export default meta;
type Story = StoryObj<typeof FeedbackDock>;

export const Default: Story = {};
