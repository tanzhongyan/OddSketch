import type { Meta, StoryObj } from "@storybook/react";
import type { SignInState } from "~/features/auth";
import { AccountPanelView } from "./account-panel";

const noop = () => {};
const signIn: SignInState = {
  pending: null,
  error: null,
  conflict: null,
  onLink: noop,
  onSwitch: noop,
  onStay: noop,
};

const meta: Meta<typeof AccountPanelView> = {
  title: "Account/AccountPanel",
  component: AccountPanelView,
  args: {
    view: { status: "guest", balance: 20 },
    signIn,
    signingOut: false,
    onSignOut: noop,
  },
  decorators: [
    (Story) => (
      <div className="w-80 rounded-[18px_24px_16px_22px/22px_16px_24px_18px] border-3 border-border bg-card p-4 shadow-[4px_5px_0_var(--color-shadow)]">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof AccountPanelView>;

export const Guest: Story = {};
export const GuestOpening: Story = { args: { signIn: { ...signIn, pending: "discord" } } };
export const GuestError: Story = {
  args: { signIn: { ...signIn, error: "Could not open Google. Try again." } },
};
export const Conflict: Story = { args: { signIn: { ...signIn, conflict: "google" } } };
export const Linked: Story = {
  args: {
    view: {
      status: "linked",
      handle: "Moody Teapot 4821",
      provider: "google",
      character: "/cosmetics/blobby.svg",
      balance: 1240,
    },
  },
};
export const LinkedNoArt: Story = {
  args: {
    view: {
      status: "linked",
      handle: "Wobbly Lantern 0042",
      provider: "discord",
      character: null,
      balance: null,
    },
  },
};
