import type { Meta, StoryObj } from "@storybook/react";
import { AccountButtonSkeleton, AccountMenu } from "./account-menu";

const meta: Meta<typeof AccountMenu> = {
  title: "Account/AccountMenu",
  component: AccountMenu,
  args: { fixtures: true },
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

/** The fixtures start linked; open the story with `?scenario=guest` in the page for the guest. */
export const Fixtures: Story = {};

export const Loading: Story = { render: () => <AccountButtonSkeleton /> };
