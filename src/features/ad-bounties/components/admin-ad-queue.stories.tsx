import type { Meta, StoryObj } from "@storybook/react";
import { fixtureReported } from "../testing/story-data";
import { AdminAdQueue } from "./admin-ad-queue";

const noop = () => {};

const meta: Meta<typeof AdminAdQueue> = {
  title: "Doodle Requests/AdminAdQueue",
  component: AdminAdQueue,
  parameters: { layout: "padded" },
  args: { disabled: false, onApprove: noop, onReject: noop, onHide: noop },
};
export default meta;
type Story = StoryObj<typeof AdminAdQueue>;

export const Ready: Story = {
  args: {
    reports: [
      fixtureReported("hidden", 5, 1),
      fixtureReported("pending", 3, 2),
      fixtureReported("pending", 1, 3),
    ],
  },
};
export const Empty: Story = { args: { reports: [] } };
