import type { Meta, StoryObj } from "@storybook/react";
import { LinkCtaView } from "./link-cta";

const meta: Meta<typeof LinkCtaView> = {
  title: "Crayon/LinkCta",
  component: LinkCtaView,
  args: { pending: null, error: null, onLink: () => {} },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof LinkCtaView>;

export const Default: Story = {};
export const WithNote: Story = {
  args: { note: "Room wins are not stored for guests." },
};
export const Pending: Story = { args: { pending: "google" } };
export const Failed: Story = {
  args: { error: "Could not link that account. Try again in a moment." },
};
