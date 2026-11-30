import type { Meta, StoryObj } from "@storybook/react";
import type { Scenario } from "~/features/shop";
import { ProfileScreen } from "./profile-screen";

const meta: Meta<{ scenario: Scenario }> = {
  title: "Profile/ProfileScreen",
  render: ({ scenario }) => <ProfileScreen key={scenario} scenario={scenario} />,
  args: { scenario: "ok" },
  parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<{ scenario: Scenario }>;

export const Linked: Story = {};
export const Guest: Story = { args: { scenario: "guest" } };
export const Empty: Story = { args: { scenario: "empty" } };
export const Failing: Story = { args: { scenario: "error" } };
