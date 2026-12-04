import type { Meta, StoryObj } from "@storybook/react";
import { FIXTURE_CATALOGUE, lookOf } from "~/features/shop";
import { ProfileCard } from "./profile-card";

const meta: Meta<typeof ProfileCard> = {
  title: "Profile/ProfileCard",
  component: ProfileCard,
  args: {
    profile: { handle: "Moody Teapot 4821", tag: null, linked: true, provider: "google" },
    look: lookOf(FIXTURE_CATALOGUE, {}),
    onEditName: () => {},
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
export const Guest: Story = {
  args: { profile: { handle: "Sleepy Teacup 77", tag: null, linked: false, provider: null } },
};
/** Another player has the same name, so the id suffix tells them apart. */
export const SharedName: Story = {
  args: { profile: { handle: "Pixel Pal", tag: "4f2a", linked: true, provider: "google" } },
};
export const SharedNameDark: Story = { ...SharedName, globals: { theme: "dark" } };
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
