import type { Meta, StoryObj } from "@storybook/react";
import { lobbyCards } from "../testing/room-fixtures";
import { RoomCard } from "./room-card";

const [open, full] = lobbyCards;
if (!open || !full) throw new Error("fixtures");

const meta: Meta<typeof RoomCard> = {
  title: "Ghost rooms/RoomCard",
  component: RoomCard,
  args: { card: open },
  decorators: [
    (Story) => (
      <ul className="m-0 max-w-xs list-none p-0">
        <Story />
      </ul>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof RoomCard>;

export const Open: Story = {};
export const Full: Story = { args: { card: full } };
export const MidMatch: Story = { args: { card: { ...open, phase: "playing", playerCount: 5 } } };
export const LongNameAndHandle: Story = {
  args: {
    card: {
      ...open,
      name: "Whispering Cellar",
      hostHandle: "Sir Reginald Fluffernutter the Third of Marshmallow Hollow",
    },
  },
};
