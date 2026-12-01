import type { Meta, StoryObj } from "@storybook/react";
import { LinkPrompt, LinkRequiredNotice } from "./link-required-notice";

const meta: Meta<typeof LinkRequiredNotice> = {
  title: "Doodle Requests/LinkRequiredNotice",
  component: LinkRequiredNotice,
  args: { message: "Link your account to do this" },
};
export default meta;
type Story = StoryObj<typeof LinkRequiredNotice>;

export const Ready: Story = {};
export const SignInPrompt: Story = {
  render: () => <LinkPrompt note="Voting needs a linked account." />,
};
