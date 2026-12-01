import type { Meta, StoryObj } from "@storybook/react";
import { Button } from "~/shared/components/ui/button";
import { FeedbackDialog } from "./feedback-dialog";
import { dockButtonClassName } from "./feedback-dock";

const meta: Meta<typeof FeedbackDialog> = {
  title: "Feedback/Dialog",
  component: FeedbackDialog,
  args: {
    trigger: <Button className={dockButtonClassName}>Feedback</Button>,
  },
};

export default meta;
type Story = StoryObj<typeof FeedbackDialog>;

export const Default: Story = {};
