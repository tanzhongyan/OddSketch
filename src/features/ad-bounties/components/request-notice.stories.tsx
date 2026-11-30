import type { Meta, StoryObj } from "@storybook/react";
import { RequestNotice } from "./request-notice";

const meta: Meta<typeof RequestNotice> = {
  title: "Doodle Requests/RequestNotice",
  component: RequestNotice,
  args: { title: "Nothing here yet", message: "Check back soon." },
};
export default meta;
type Story = StoryObj<typeof RequestNotice>;

export const Plain: Story = {};
export const WithRetry: Story = {
  args: { title: "The board did not load", message: "Check your connection.", onRetry: () => {} },
};
export const WithBack: Story = {
  args: {
    title: "This grave is empty",
    message: "That Request does not exist.",
    back: { href: "/board", label: "Back to the board" },
  },
};
export const Status: Story = {
  args: { role: "status", title: "Voting is not open", message: "Come back when it starts." },
};
