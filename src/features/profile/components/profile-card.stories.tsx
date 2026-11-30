import type { Meta, StoryObj } from "@storybook/react";
import { FIXTURE_CATALOGUE } from "~/features/shop";
import { ProfileCard } from "./profile-card";

const find = (id: string) => FIXTURE_CATALOGUE.find((item) => item.id === id) ?? null;

const meta: Meta<typeof ProfileCard> = {
  title: "Profile/ProfileCard",
  component: ProfileCard,
  args: {
    profile: { handle: "Moody Teapot 4821", linked: true, provider: "google" },
    character: find("blobby"),
    frame: find("doodle-box"),
    balance: 520,
    streak: 4,
  },
};
export default meta;
type Story = StoryObj<typeof ProfileCard>;

export const LinkedGoogle: Story = {};
export const LinkedDiscord: Story = {
  args: { profile: { handle: "Moody Teapot 4821", linked: true, provider: "discord" } },
};
export const Guest: Story = {
  args: { profile: { handle: "Sleepy Teacup 77", linked: false, provider: null }, streak: 0 },
};
export const Loading: Story = { args: { balance: null, streak: null } };
