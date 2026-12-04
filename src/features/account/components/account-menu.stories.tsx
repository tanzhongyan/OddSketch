import type { Meta, StoryObj } from "@storybook/react";
import { createFixturePorts } from "~/features/shop";
import { AccountButtonSkeleton, AccountMenu } from "./account-menu";

const meta: Meta<typeof AccountMenu> = {
  title: "Account/AccountMenu",
  component: AccountMenu,
  args: { ports: createFixturePorts() },
  decorators: [
    (Story) => (
      <div className="flex justify-end p-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof AccountMenu>;

export const Linked: Story = {};

export const Guest: Story = { args: { ports: createFixturePorts({ scenario: "guest" }) } };

export const Loading: Story = { render: () => <AccountButtonSkeleton /> };
