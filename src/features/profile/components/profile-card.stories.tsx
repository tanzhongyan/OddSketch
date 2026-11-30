import type { Meta, StoryObj } from "@storybook/react";
import { FIXTURE_CATALOGUE, lookOf } from "~/features/shop";
import { ProfileCard } from "./profile-card";

const meta: Meta<typeof ProfileCard> = {
  title: "Profile/ProfileCard",
  component: ProfileCard,
  args: {
    profile: { handle: "Moody Teapot 4821", linked: true, provider: "google" },
    look: lookOf(FIXTURE_CATALOGUE, {}),
  },
  decorators: [
    (Story) => (
      <div className="max-w-[420px] p-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof ProfileCard>;

export const LinkedGoogle: Story = {};
export const LinkedDiscord: Story = {
  args: { profile: { handle: "Moody Teapot 4821", linked: true, provider: "discord" } },
};
export const Guest: Story = {
  args: { profile: { handle: "Sleepy Teacup 77", linked: false, provider: null } },
};
export const Dressed: Story = {
  args: {
    look: lookOf(FIXTURE_CATALOGUE, {
      tool: "pointy-pete",
      character: "toast-ghost",
      pen: "wobble-worm",
      frame: "sticker-sheet",
    }),
  },
};
