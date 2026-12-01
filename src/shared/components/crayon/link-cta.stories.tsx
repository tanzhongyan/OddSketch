import type { Meta, StoryObj } from "@storybook/react";
import { LinkCtaView } from "./link-cta";

const meta: Meta<typeof LinkCtaView> = {
  title: "Crayon/LinkCta",
  component: LinkCtaView,
  args: {
    pending: null,
    error: null,
    conflict: null,
    onLink: () => {},
    onSwitch: () => {},
    onStay: () => {},
  },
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
  args: { note: "Buying needs a linked account." },
};
export const Pending: Story = { args: { pending: "google" } };
export const Failed: Story = {
  args: { error: "Could not open Google. Try again." },
};
export const Conflict: Story = { args: { conflict: "google" } };
export const Compact: Story = { args: { density: "compact" } };
