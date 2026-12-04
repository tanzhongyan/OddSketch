import { themeById, themeLabels } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { ThingsThatCount } from "./things-that-count";

const barn = themeById("ani-barn");

const meta: Meta<typeof ThingsThatCount> = {
  title: "Daily dig/ThingsThatCount",
  component: ThingsThatCount,
  args: {
    classes: barn ? themeLabels(barn) : [],
    guessLabel: null,
    collapsible: false,
    className: "max-w-sm",
  },
};

export default meta;
type Story = StoryObj<typeof ThingsThatCount>;

export const Default: Story = {};
export const GuessListed: Story = { args: { guessLabel: "tractor" } };
export const GuessOffPrompt: Story = { args: { guessLabel: "cat" } };
export const PhoneToggle: Story = { args: { collapsible: true } };
export const PhoneToggleOpen: Story = { args: { collapsible: true, defaultOpen: true } };
