import type { Meta, StoryObj } from "@storybook/react";
import { EditNameDialog } from "./edit-name-dialog";

const meta: Meta<typeof EditNameDialog> = {
  title: "Profile/EditNameDialog",
  component: EditNameDialog,
  args: {
    open: true,
    currentName: "Moody Teapot 4821",
    pending: false,
    serverError: null,
    onSave: () => {},
    onClose: () => {},
  },
};
export default meta;
type Story = StoryObj<typeof EditNameDialog>;

export const Open: Story = {};
export const Saving: Story = { args: { pending: true } };
export const RateLimited: Story = {
  args: { serverError: "You can change your name 3 times a day. Try again tomorrow." },
};
export const RateLimitedDark: Story = { ...RateLimited, globals: { theme: "dark" } };
