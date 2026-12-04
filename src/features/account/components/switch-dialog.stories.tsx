import type { Meta, StoryObj } from "@storybook/react";
import { SwitchDialogView } from "./switch-dialog";

const noop = () => {};

const meta: Meta<typeof SwitchDialogView> = {
  title: "Account/SwitchDialog",
  component: SwitchDialogView,
  args: {
    open: true,
    stage: "choosing",
    provider: "email",
    player: { handle: "Rusty Waffle 1028", points: 100_040 },
    progress: { points: 40, digs: 1 },
    pending: false,
    error: null,
    onSwitch: noop,
    onStay: noop,
  },
};
export default meta;
type Story = StoryObj<typeof SwitchDialogView>;

export const Choosing: Story = {};
export const LoadingPlayer: Story = { args: { player: null } };
export const Switching: Story = { args: { pending: true } };
export const Unfinished: Story = { args: { stage: "unfinished", provider: "google" } };
export const GoogleConflict: Story = {
  args: { stage: "conflict", provider: "google", player: null },
};
export const GoogleFailed: Story = {
  args: {
    stage: "conflict",
    provider: "google",
    player: null,
    error: "Could not open Google. Try again.",
  },
};
