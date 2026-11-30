import type { Meta, StoryObj } from "@storybook/react";
import { fixtureReported } from "../testing/story-data";
import { AdminAdCard } from "./admin-ad-card";

const noop = () => {};

const meta: Meta<typeof AdminAdCard> = {
  title: "Doodle Requests/AdminAdCard",
  component: AdminAdCard,
  args: {
    ad: fixtureReported("pending", 0),
    disabled: false,
    onApprove: noop,
    onReject: noop,
    onHide: noop,
  },
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof AdminAdCard>;

export const Pending: Story = {};
export const Approved: Story = { args: { ad: fixtureReported("approved", 1) } };
export const Hidden: Story = { args: { ad: fixtureReported("hidden", 5) } };
export const Busy: Story = { args: { disabled: true } };
