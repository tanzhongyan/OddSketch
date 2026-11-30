import type { Meta, StoryObj } from "@storybook/react";
import { ModeCard } from "./mode-card";

const meta: Meta<typeof ModeCard> = {
  title: "Crayon/ModeCard",
  component: ModeCard,
  decorators: [
    (Story) => (
      <div className="max-w-xs">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof ModeCard>;

export const Daily: Story = {
  args: {
    mode: "daily",
    title: "Daily Dig",
    line: "Seven doodles a day. The rarer the answer, the deeper you dig.",
    href: "/daily",
    action: "Dig today",
  },
};
export const Multiplayer: Story = {
  args: {
    mode: "multiplayer",
    title: "Ghost Rooms",
    line: "Draw fast with friends before the fuse burns out.",
    href: "/rooms",
    action: "Find a room",
  },
};
export const Draw: Story = {
  args: {
    mode: "draw",
    title: "Draw",
    line: "Answer a Request, then vote for your favourites.",
    href: "/board",
    action: "See Requests",
  },
};
