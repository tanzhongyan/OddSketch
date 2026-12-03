import type { Meta, StoryObj } from "@storybook/react";
import { eightPlayers, fixturePlayers, LONG_HANDLE, makePlayer } from "../testing/room-fixtures";
import { PlayerRoster } from "./player-roster";

const meta: Meta<typeof PlayerRoster> = {
  title: "Ghost rooms/PlayerRoster",
  component: PlayerRoster,
  args: { players: fixturePlayers, holderId: "u1", selfId: "u2", maxHearts: 3 },
  decorators: [
    (Story) => (
      <div className="max-w-60">
        <Story />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof PlayerRoster>;

export const Three: Story = {};
export const Eight: Story = { args: { players: eightPlayers, holderId: "u4" } };
export const OneOut: Story = {
  args: {
    players: [
      ...fixturePlayers.slice(0, 2),
      makePlayer({ id: "u3", handle: "Cy", hearts: 0, out: true }),
    ],
  },
};
export const LongHandle: Story = {
  args: {
    players: [
      makePlayer({ id: "u1", handle: LONG_HANDLE }),
      makePlayer({ id: "u2", handle: "🎃🎃🎃🎃🎃🎃" }),
    ],
  },
};

/** Test fixture: the roster with a real character on each seat and one unknown id (Blobby). */
export const Characters: Story = {
  args: {
    players: [
      makePlayer({ id: "c1", handle: "Cloudy", character: "lil-cloud" }),
      makePlayer({ id: "c2", handle: "Worm", character: "sir-wiggles" }),
      makePlayer({ id: "c3", handle: "Cat", character: "mewsper" }),
      makePlayer({ id: "c4", handle: "Mystery", character: "not-a-character" }),
    ],
    holderId: null,
  },
};
